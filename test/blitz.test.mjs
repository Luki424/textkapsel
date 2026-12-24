// Start: node --test test/blitz.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { gzipSync } from 'node:zlib';
import { baue } from '../blitz-anlegen.mjs';
import { erstelle } from '../code.js';
import { Kapsel } from '../kapsel.js';
import { GERAET, ORT, alsText } from '../vorlagen.js';

const lies = (pfad) => readFileSync(new URL(`../${pfad}`, import.meta.url));
const SEITE = 'https://luki424.github.io/textkapsel/l/';
const seite = lies('l/index.html').toString();
const starttext = lies('blitz/starttext.txt');
const kapsel = new Kapsel(starttext);
const skripte = [...seite.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]); // das letzte zeigt den Text
const raute = (text) => { const { link } = erstelle(kapsel, text, SEITE, '2'); return link.slice(link.indexOf('#')); };

/** Führt das Skript aus l/index.html mit nachgebautem Browser aus. oeffne(raute) wirkt wie ein gescannter Code. */
function starte(hash, sprecher) {
  const element = (art) => ({
    art, hidden: false, textContent: '', kinder: [], className: '', hoert: {},
    append(...k) { this.kinder.push(...k); },
    replaceChildren(...k) { this.kinder = k; },
    addEventListener(was, tue) { this.hoert[was] = tue; },
  });
  const alle = new Map();
  const hoert = {};
  const location = { hash, replace(ziel) { this.ziel = ziel; } };
  runInNewContext(skripte.at(-1), {
    TextEncoder, TextDecoder, location, navigator: {},
    SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
    document: { getElementById: (id) => alle.get(id) ?? alle.set(id, element(id)).get(id), createElement: element },
    window: { speechSynthesis: sprecher },
    addEventListener: (was, tue) => { hoert[was] = tue; },
  });
  const wort = (e) => (typeof e === 'string' ? e : e.kinder.map(wort).join(' '));
  return {
    $: (id) => alle.get(id), location,
    oeffne(neu) { location.hash = neu; hoert.hashchange(); },
    zeilen: () => alle.get('text').kinder.map(wort),
    arten: () => alle.get('text').kinder.map((e) => (e.art === 'h1' ? 'h1' : e.className.trim())),
  };
}

test('der Starttext ist unverändert, sonst werden gedruckte Codes unlesbar', () => {
  assert.equal(createHash('sha256').update(starttext).digest('hex'), 'fdc674766878e6ab1b1a26cbd36448131c4008221fe6e2123c45818724374bfa');
});

test('l/ passt zu den Quellen (sonst: node blitz-anlegen.mjs)', () => {
  for (const [name, inhalt] of Object.entries(baue())) assert.ok(lies(name).equals(Buffer.from(inhalt)), `${name} ist veraltet. Führe node blitz-anlegen.mjs aus.`);
});

// Diese Werte nach dem ersten gedruckten Aufkleber nie mehr ändern.
const PRUEFWERTE = JSON.parse(lies('blitz/pruefwerte.json'));

test('gedruckte Codes bleiben lesbar', () => {
  const b = starte('');
  for (const { text, raute: soll } of PRUEFWERTE) {
    assert.equal(raute(text), soll);
    b.oeffne(soll);
    assert.deepEqual(b.zeilen(), text.trim().split('\n').filter((z) => z.trim()));
  }
});

test('die gebaute Seite zeigt jeden Text genau so, wie er geschrieben wurde', () => {
  const b = starte('');
  let z = 5;
  const zufall = (n) => { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; return (z >>> 8) % n; };
  const ZEICHEN = Array.from('aäbcdeéfghiß nopq rstuüv wxyzÖ0123456789.,:;-–€°„“<>&"\'\\/🔋');
  const wirr = Array.from({ length: 200 }, () => Array.from({ length: 1 + zufall(400) }, () => ZEICHEN[zufall(ZEICHEN.length)]).join(''));
  for (const text of wirr) {
    b.oeffne(raute(text));
    assert.equal(b.zeilen().join(' ').replace(/\s+/g, ' '), text.trim().replace(/\s+/g, ' '));
  }
});

test('Überschrift, Punkte und Absätze', () => {
  const b = starte(raute('Titel\n1. Eins\n2) Zwei\n\n- Drei\nEinfach'));
  assert.deepEqual(b.arten(), ['h1', 'punkt', 'punkt', 'punkt absatz', '']);
  b.oeffne(raute(`${'Ein ganzer Satz als Anfang. '.repeat(4)}\nZweite Zeile`));
  assert.deepEqual(b.arten(), ['', '']);
});

test('HTML im Text bleibt Text', () => {
  const b = starte(raute('<img src=x onerror=alert(1)>\n<b>fett</b>'));
  assert.deepEqual(b.zeilen(), ['<img src=x onerror=alert(1)>', '<b>fett</b>']);
  assert.ok(!/innerHTML|insertAdjacentHTML|document\.write|\beval\b/.test(seite));
});

test('beschädigte, alte und fehlende Codes', () => {
  const b = starte(raute('Hallo'));
  assert.equal(b.$('vorteil').hidden, false);
  b.oeffne(raute('Hallo Welt, wie geht es dir?').slice(0, -3));
  assert.match(b.$('fehler').textContent, /nicht vollständig/);
  assert.deepEqual([b.zeilen().length, b.$('vorteil').hidden, b.$('vorlesen').hidden], [0, true, true]);
  b.oeffne('#3ABC');
  assert.match(b.$('fehler').textContent, /neuere Fassung/);
  b.oeffne('#1ABC');
  assert.equal(b.location.ziel, '../#1ABC');
  assert.match(starte('').$('fehler').textContent, /Scanne einen Aufkleber/);
});

test('Vorlesen: beste Stimme auf dem Gerät, nie eine aus dem Internet', () => {
  const stimme = (name, localService) => ({ name, voiceURI: name, lang: 'de-DE', localService });
  const gesagt = [];
  const sprecher = { stimmen: [stimme('Netz', false), stimme('Eddy', true), stimme('Anna', true)], getVoices() { return this.stimmen; }, speak: (a) => gesagt.push(a), cancel() {} };
  const b = starte(raute('Titel\n1. Erster Satz.'), sprecher);
  b.$('vorlesen').hoert.click();
  assert.deepEqual(gesagt.map((a) => [a.text, a.voice.name]), [['Titel', 'Anna'], ['1. Erster Satz.', 'Anna']]);
  assert.equal(b.$('vorlesen').textContent, 'Stopp');
  assert.equal(starte(raute('Titel'), { ...sprecher, stimmen: [stimme('Netz', false)] }).$('vorlesen').hidden, true);
  assert.equal(starte(raute('Titel')).$('vorlesen').hidden, true); // gar keine Sprachausgabe
});

test('die Seite ist klein und lädt nichts nach', () => {
  const groesse = gzipSync(seite, { level: 9 }).length;
  assert.ok(groesse <= 9500, `${groesse} Bytes`);
  assert.deepEqual([...seite.matchAll(/(?:src|href)="([^"]*)"/g)].map((m) => m[1]), ['data:,', '../']);
});

test('nur genau diese Skripte und dieser Stil dürfen laufen', () => {
  const summen = (inhalte) => inhalte.map((i) => `'sha256-${createHash('sha256').update(i).digest('base64')}'`).join(' ');
  assert.ok(seite.includes(`script-src ${summen(skripte)};`), 'script');
  assert.ok(seite.includes(`style-src ${summen([/<style>([\s\S]*)<\/style>/.exec(seite)[1]])}`), 'style');
});

test('das Speichern beginnt, bevor die Seite fertig geladen ist', () => {
  assert.equal(skripte.length, 2);
  assert.ok(seite.indexOf(skripte[0]) < 1000, 'muss mit den ersten Bytes ankommen');
  const angemeldet = [];
  runInNewContext(skripte[0], { navigator: { serviceWorker: { register: async (pfad) => { angemeldet.push(pfad); } } } });
  assert.deepEqual(angemeldet, ['dienst.js']);
  runInNewContext(skripte[0], { navigator: {} }); // Blockierungsmodus: kein Dienst, kein Fehler
  assert.ok(!skripte[1].includes('.register('), 'nur einmal anmelden');
});

test('typische Anleitungen bleiben kleine Codes', () => {
  for (const [name, titel, text] of [...GERAET, ...ORT]) {
    const { kaestchen } = erstelle(kapsel, alsText(titel, text), SEITE, '2');
    assert.ok(kaestchen <= 57, `${name}: ${kaestchen} Kästchen passen nicht auf den kleinen Aufkleber`);
  }
});

// --- l/dienst.js ---

function dienst(netz, lager = new Map()) {
  const hoert = {};
  const welt = {
    URL, Response, Uint8Array, crypto,
    registration: { scope: SEITE },
    addEventListener: (was, tue) => { hoert[was] = tue; },
    skipWaiting: async () => {},
    fetch: async (adresse, { cache } = {}) => { const inhalt = netz(new URL(adresse.url ?? adresse, SEITE).href, cache); if (inhalt === undefined) throw new TypeError('Failed to fetch'); return new Response(inhalt); },
    caches: {
      open: async (name) => {
        if (!lager.has(name)) lager.set(name, new Map());
        const fach = lager.get(name);
        return { put: async (a, r) => { fach.set(a, r); }, match: async (a) => fach.get(a)?.clone() };
      },
      keys: async () => [...lager.keys()],
      delete: async (name) => lager.delete(name),
    },
  };
  runInNewContext(lies('l/dienst.js').toString(), welt);
  const melde = async (was, mehr = {}) => { let warte; hoert[was]({ ...mehr, waitUntil: (p) => { warte = p; }, respondWith: (p) => { warte = p; } }); return warte; };
  return { melde, lager, hole: (pfad, method = 'GET') => melde('fetch', { request: { url: new URL(pfad, SEITE).href, method } }) };
}

test('nach dem ersten Scan öffnet sich jeder weitere Code ohne Netz', async () => {
  let netz = true;
  const d = dienst(() => (netz ? seite : undefined));
  await d.melde('install');
  netz = false;
  for (const pfad of ['#2ABC', '#2XYZ', '?x=1#2ABC']) assert.equal(await (await d.hole(pfad)).text(), seite);
  assert.equal(await d.hole('../seite.js'), undefined); // geht ihn nichts an
  assert.equal(await d.hole('', 'POST'), undefined);
});

test('die eben geladene Seite wird nicht noch einmal aus dem Netz geholt', async () => {
  const geholt = [];
  await dienst((adresse, cache) => { geholt.push(cache); return seite; }).melde('install');
  assert.deepEqual(geholt, ['force-cache']); // so nimmt der Browser, was er gerade geladen hat
});

test('liegt im Zwischenspeicher noch eine alte Fassung, kommt die neue aus dem Netz', async () => {
  let netz = true;
  const d = dienst((adresse, cache) => (cache === 'force-cache' ? '<p>alte Fassung</p>' : netz ? seite : undefined));
  await d.melde('install');
  netz = false;
  assert.equal(await (await d.hole('#2ABC')).text(), seite);
});

test('eine halb geladene oder andere Fassung wird nicht abgelegt', async () => {
  await assert.rejects(dienst(() => seite.slice(0, -10)).melde('install'));
});

test('beide Dienste lassen das Fach des anderen in Ruhe', async () => {
  const d = dienst(() => seite, new Map([['blitzkapsel-alt', new Map()], ['textkapsel-abc', new Map()]]));
  await d.melde('install');
  await d.melde('activate');
  const faecher = [...d.lager.keys()];
  assert.ok(faecher.includes('textkapsel-abc') && !faecher.includes('blitzkapsel-alt') && faecher.length === 2, faecher.join());
  assert.ok(!faecher.find((n) => n.startsWith('blitzkapsel-')).startsWith('textkapsel-')); // sonst löscht ihn dienst.js
});
