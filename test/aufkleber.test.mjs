// Start: node --test test/aufkleber.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pruefe, istEigenes, codewerk, reihenfolge, blattsaetze, dateiname, TITEL_HOECHSTENS } from '../aufkleber.js';
import { gliedere } from '../absaetze.js';
import { nachricht, alsSms } from '../sms.js';
import { erstelle } from '../code.js';
import { Kapsel } from '../kapsel.js';
import { GERAET, ORT, alsText } from '../vorlagen.js';

const SEITE = 'https://luki424.github.io/textkapsel/';
const klein = new Kapsel(readFileSync(new URL('../blitz/starttext.txt', import.meta.url)));
const gut = { titel: 'Heizung entlüften', text: '1. Thermostat aufdrehen.', empfang: false };
const felder = (eingaben) => pruefe(eingaben).map(({ feld, leer }) => (leer ? `${feld} leer` : feld));

// --- Schreiben ---

test('mit Überschrift und Text geht es weiter', () => {
  assert.deepEqual(pruefe(gut), []);
  for (const [name, titel, text] of [...GERAET, ...ORT]) {
    if (text) assert.deepEqual([pruefe({ titel, text, empfang: true }), pruefe({ titel, text, empfang: false })], [[], []], name);
  }
});

test('was fehlt, wird am richtigen Feld gemeldet, auch bei lauter Leerzeichen', () => {
  assert.deepEqual(felder({ ...gut, titel: ' ' }), ['titel leer']);
  assert.deepEqual(felder({ ...gut, text: ' \n ' }), ['text leer']);
  assert.deepEqual(felder({ titel: '', text: '', empfang: true }), ['titel leer', 'text leer']);
});

test('eine zu lange Überschrift wird gemeldet und nie gekürzt', () => {
  assert.equal(TITEL_HOECHSTENS, 60);
  assert.deepEqual(pruefe({ ...gut, titel: ` ${'ä'.repeat(60)} ` }), []);
  const [fehler] = pruefe({ ...gut, titel: 'ä'.repeat(63) });
  assert.equal(fehler.feld, 'titel');
  assert.match(fehler.satz, /um 3 Zeichen zu lang/);
});

test('zu lang für die SMS oder eine Rechnung ohne Empfang: der Satz steht am Textfeld', () => {
  const lang = 'Ein Satz mit etwas Inhalt. '.repeat(200);
  assert.deepEqual(felder({ ...gut, text: lang }), ['text']);
  assert.match(pruefe({ ...gut, text: lang })[0].satz, /zu lang/);
  assert.match(pruefe({ ...gut, text: 'Wartung = 15.05.2026 + 6 Monate' })[0].satz, /rechnet/);
  assert.deepEqual(pruefe({ ...gut, text: 'Wartung = 15.05.2026 + 6 Monate', empfang: true }), []);
});

test('nur Eigenes braucht eine Rückfrage, bevor eine Vorlage es ersetzt', () => {
  const [, titel, text] = GERAET[1];
  assert.equal(istEigenes({ titel, text }, GERAET[1]), false);
  assert.equal(istEigenes({ titel: '', text: ' \n' }, GERAET[1]), false); // leer geht nichts verloren
  assert.equal(istEigenes({ titel, text: `${text}!` }, GERAET[1]), true);
  assert.equal(istEigenes({ titel: 'Meine Säge', text }, GERAET[1]), true);
});

// --- Code erzeugen ---

/** Nachgebauter Hintergrundprozess: Antworten kommen erst, wenn der Test sie schickt. */
function hintergrund() {
  const auftraege = [];
  return { auftraege, beauftrage: (auftrag, fertig) => auftraege.push({ auftrag, fertig }) };
}

test('jeder Text bekommt den Code, der zu ihm und zum Ort passt', async () => {
  const { auftraege, beauftrage } = hintergrund();
  const werk = codewerk(beauftrage, SEITE);
  const sms = await werk.erzeuge(gut.text, false);
  assert.equal(sms.art, 'sms');
  assert.equal(sms.link, undefined);
  assert.equal(auftraege.length, 0); // die SMS braucht keinen Hintergrundprozess
  werk.erzeuge(gut.text, true);
  assert.deepEqual(auftraege[0].auftrag, { text: gut.text, seite: SEITE, blitz: true });
  werk.erzeuge('Wartung = 15.05.2026 + 6 Monate', true);
  assert.deepEqual(auftraege[1].auftrag, { text: 'Wartung = 15.05.2026 + 6 Monate', seite: SEITE });
});

test('ein Code zählt nur, solange der Text derselbe ist', async () => {
  const { auftraege, beauftrage } = hintergrund();
  const werk = codewerk(beauftrage, SEITE);
  const code = (text) => ({ ergebnis: erstelle(klein, text, `${SEITE}l/`, '2') });

  const alt = werk.erzeuge('Alter Text', true);
  werk.verwirf(); // jemand tippt weiter
  auftraege[0].fertig(code('Alter Text'));
  assert.equal(await alt, null);

  const erster = werk.erzeuge('Erster', true);
  const zweiter = werk.erzeuge('Zweiter', true);
  auftraege[2].fertig(code('Zweiter'));
  auftraege[1].fertig(code('Erster')); // kommt zu spät
  assert.equal(await erster, null);
  assert.equal((await zweiter).text, 'Zweiter');
});

test('zu lange Texte und andere Fehler werden zu einem Satz', async () => {
  const antwort = async (antworten, text = 'x'.repeat(8000)) => {
    const { auftraege, beauftrage } = hintergrund();
    const fertig = codewerk(beauftrage, SEITE).erzeuge(text, true);
    auftraege[0].fertig(antworten);
    return fertig;
  };
  assert.match((await antwort({ fehler: 'Der Text passt nicht in einen QR-Code. Kürze ihn um etwa 20 %.' })).fehler, /8\.000 Zeichen.*etwa 5\.000/);
  assert.match((await antwort({ ergebnis: { kaestchen: 161, svg: '' } })).fehler, /um etwa 1\.\d+ Zeichen/); // Code möglich, aber zu fein für jeden Aufkleber
  assert.equal((await antwort({ fehler: 'Die Seite wurde nicht vollständig geladen.' })).fehler, 'Die Seite wurde nicht vollständig geladen.');
  assert.match((await codewerk(() => {}, SEITE).erzeuge('x'.repeat(5000), false)).fehler, /ohne Empfang/);
});

// --- Blatt ---

test('passt nicht alles auf das Blatt, fällt zuerst die mittlere Größe weg', () => {
  assert.deepEqual(reihenfolge({ gross: 80, mittel: 50, klein: 33 }), [['gross', 'mittel', 'klein'], ['gross', 'klein'], ['gross', 'mittel'], ['mittel', 'klein'], ['gross'], ['mittel'], ['klein']]);
  assert.deepEqual(reihenfolge({ gross: 80, mittel: 50 }), [['gross', 'mittel'], ['gross'], ['mittel']]);
  assert.deepEqual(reihenfolge({ gross: 80 }), [['gross']]);
});

test('die Seite sagt, was auf dem Blatt ist und warum etwas fehlt', () => {
  const alle = { gross: 80, mittel: 50, klein: 33 };
  assert.deepEqual(blattsaetze(alle, ['gross', 'mittel', 'klein'], 'blitz'), ['Auf dem Blatt sind drei Größen. Schneide eine aus und scanne sie einmal zur Probe.']);
  assert.deepEqual(blattsaetze(alle, ['gross', 'mittel', 'klein'], 'sms'), ['Auf dem Blatt sind drei Größen. Schneide eine aus und scanne sie einmal zur Probe, am besten im Flugmodus.']);
  assert.deepEqual(blattsaetze({ gross: 80, mittel: 50 }, ['gross', 'mittel'], 'blitz'), ['Auf dem Blatt sind zwei Größen. Schneide eine aus und scanne sie einmal zur Probe.', 'Für den kleinen Aufkleber ist der Text zu lang.']);
  assert.deepEqual(blattsaetze({ gross: 80 }, ['gross'], 'blitz'), ['Auf dem Blatt ist ein Aufkleber. Schneide ihn aus und scanne ihn einmal zur Probe.', 'Für den mittleren und den kleinen Aufkleber ist der Text zu lang.']);
  assert.deepEqual(blattsaetze(alle, ['gross', 'klein'], 'blitz').slice(1), ['Für den mittleren Aufkleber ist die Überschrift zu lang.']);
  assert.deepEqual(blattsaetze({ gross: 80, mittel: 50 }, ['gross'], 'blitz').slice(1), ['Für den kleinen Aufkleber ist der Text zu lang.', 'Für den mittleren Aufkleber ist die Überschrift zu lang.']);
});

test('Dateiname aus der ersten Zeile', () => {
  assert.equal(dateiname('Heizkörper entlüften\nText'), 'textkapsel-heizkoerper-entlueften.svg');
  assert.equal(dateiname('  ../ß?*  '), 'textkapsel-ss.svg');
  assert.equal(dateiname('🔋'), 'textkapsel.svg');
});

// --- SMS-Ansicht und Leseseite ---

test('die Ansicht zeigt genau die Nachricht, die im Code steckt', () => {
  const text = alsText('Titel', ' 1. Größe: 5; 6 \r\nZwei');
  assert.equal(alsSms(text), `SMSTO:0000:${nachricht(text)}`);
  assert.ok(nachricht(text).endsWith('\n\nNur lesen, nicht senden.'));
});

test('Absätze ohne Überschrift, für Text zwischen Rechenzeilen', () => {
  const neu = (art, ...inhalt) => ({ art, inhalt, className: '' });
  const arten = (...a) => gliedere(...a).map((e) => (e.art === 'p' ? e.className.trim() || 'p' : e.art));
  assert.deepEqual(arten('Titel\n1. Eins', neu), ['h1', 'punkt']);
  assert.deepEqual(arten('Kein Titel\n1. Eins', neu, false), ['p', 'punkt']);
  assert.deepEqual(arten('\n\nNach der Rechnung', neu, false), ['p']);
});

// Firefox beachtet page: nur am body. Weiter innen kommen der Seitenrand und leere Seiten dazu, gemessen in Firefox 162.
test('das Druckblatt nennt seine Seite am body, sonst druckt Firefox leere Seiten', () => {
  for (const [datei, ansicht, seite] of [['aufkleber.css', 'drucken', 'bogen'], ['tafel.css', 'tafel', 'tafel']]) {
    const css = readFileSync(new URL(`../${datei}`, import.meta.url), 'utf8');
    assert.ok(css.includes(`@page ${seite} { size: A4 portrait; margin: 0; }`), datei);
    const regeln = [...css.matchAll(/^ *([^{}\n]+?) *\{([^{}]*[ ;]page: [^{}]*)\}/gm)].map(([, wer, was]) => [wer, /[ ;]page: *([\w-]+)/.exec(was)[1]]);
    assert.deepEqual(regeln, [[`body[data-ansicht=${ansicht}]`, seite]], datei);
  }
});
