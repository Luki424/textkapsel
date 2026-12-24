// Start: node --test test/tafel.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pruefeOrt, pruefeTafel, kapselText, codeBreite, naechstePruefung } from '../tafel.js';
import { alsText as rechne } from '../rechnen.js';
import { finde } from '../bausteine.js';
import { erstelle, lies } from '../code.js';
import { Kapsel } from '../kapsel.js';

const ortscode = createRequire(import.meta.url)('../bausteine/ortscode.js');
const datei = (pfad) => readFileSync(new URL(pfad, import.meta.url), 'utf8');
const kapsel = new Kapsel(readFileSync(new URL('../vorwissen.txt', import.meta.url)));
const SEITE = 'https://luki424.github.io/textkapsel/';
const HEUTE = '2026-12-24';

const VOLL = {
  name: 'Vereinsheim am Eichberg',
  ortscode: 'NH3-T2B-SYX',
  anfahrt: 'Von der Landstraße am Holzkreuz in den Feldweg abbiegen\nNach 400 m rechts, Schranke ist nie abgeschlossen\nJemand wartet am Tor und winkt ein',
  funde: [{ was: 'Defibrillator', wo: 'im Flur links neben der Küche' }, { was: 'Strom aus', wo: 'roter Schalter hinter der Eingangstür' }],
  langtext: 'Heizung\nDer Druck soll zwischen 1 und 2 bar liegen.',
  geprueft: '2026-12-20',
};
const pruefe = (anders = {}) => pruefeTafel({ ...VOLL, ...anders }, ortscode, HEUTE);
const felder = (anders) => pruefe(anders).fehler.map((f) => f.feld);

// --- Pflichtfelder ---

test('eine vollständige Tafel hat keine Fehler', () => {
  assert.deepEqual(pruefe().fehler, []);
});

test('jedes Pflichtfeld wird einzeln gemeldet, auch wenn nur Leerzeichen darin stehen', () => {
  for (const feld of ['name', 'ortscode', 'anfahrt', 'geprueft']) {
    for (const leer of ['', '  \n ']) assert.deepEqual(felder({ [feld]: leer }), [feld]);
  }
});

test('eine leere Tafel nennt alle Pflichtfelder in der Reihenfolge des Formulars', () => {
  assert.deepEqual(felder({ name: '', ortscode: '', anfahrt: '', funde: [], langtext: '', geprueft: '' }), ['name', 'ortscode', 'anfahrt', 'geprueft']);
});

test('„Was findest du hier“ und Langtext dürfen fehlen, leere Zeilen zählen nicht', () => {
  const { fehler, angaben } = pruefe({ funde: [{ was: '', wo: ' ' }, { was: '', wo: '' }], langtext: '' });
  assert.deepEqual(fehler, []);
  assert.deepEqual(angaben.funde, []);
});

test('eine halb ausgefüllte Zeile wird gemeldet, mit ihrer Nummer im Formular', () => {
  const nurWas = pruefe({ funde: [{ was: '', wo: '' }, { was: 'Defibrillator', wo: '' }] }).fehler;
  assert.deepEqual(nurWas.map(({ feld, zeile }) => ({ feld, zeile })), [{ feld: 'wo', zeile: 1 }]);
  assert.match(nurWas[0].satz, /Defibrillator/);
  const nurWo = pruefe({ funde: [{ was: '', wo: 'im Flur' }] }).fehler;
  assert.deepEqual(nurWo.map(({ feld, zeile }) => ({ feld, zeile })), [{ feld: 'was', zeile: 0 }]);
  assert.match(nurWo[0].satz, /im Flur/);
});

test('Nächste Prüfung: zwölf Monate später, auf Papier und im Code dasselbe Datum', () => {
  for (const [geprueft, soll, zeile] of [['2026-12-20', '20.12.2027', '20.12.2026'], ['2026-05-01', '1.5.2027', '01.05.2026'], ['2024-02-29', '28.2.2025', '29.02.2024']]) {
    assert.equal(naechstePruefung(geprueft), soll);
    const text = kapselText(pruefe({ geprueft }).angaben);
    assert.ok(text.split('\n').includes(`Nächste Prüfung = ${zeile} + 12 Monate`), text);
  }
});

test('Beim Scannen meldet die Tafel selbst, wenn sie zu alt ist, und ändert sonst nichts', () => {
  const langtext = 'Arzt = 05321 / 4711\nTorcode = 0815\nÖffnungszeiten = 9 - 17 Uhr\nSchlüsselkasten = 4711';
  const text = kapselText(pruefe({ langtext }).angaben);
  const zeige = (tag) => rechne(text, new Map(), Date.parse(tag));
  const erwarte = (satz) => text.replace('Nächste Prüfung = 20.12.2026 + 12 Monate', `Nächste Prüfung: ${satz}`);
  assert.equal(zeige('2026-12-24'), erwarte('am 20.12.2027, in 361 Tagen'));
  assert.equal(zeige('2028-01-01'), erwarte('seit 12 Tagen überfällig (20.12.2027)'));
});

test('Geprüft am: heute gilt, morgen und vertippte Jahre nicht', () => {
  assert.deepEqual(felder({ geprueft: HEUTE }), []);
  for (const falsch of ['2026-12-25', '0026-12-20', '2026-13-01', 'gestern']) assert.deepEqual(felder({ geprueft: falsch }), ['geprueft'], falsch);
});

// --- Ortscode ---

test('ein richtiger Ortscode liefert Koordinaten, egal wie er getippt ist', () => {
  for (const text of ['NH3-T2B-SYX', ' nh3t2bsyx ', 'Ort NH3-T2B-SYX', 'Ortscode: nh3 t2b syx']) {
    const ort = pruefeOrt(text, ortscode);
    assert.equal(ort.stand, 'gut', text);
    assert.equal(ort.code, 'NH3-T2B-SYX');
    assert.equal(ort.nord, '52,51637 Nord');
    assert.equal(ort.ost, '13,37768 Ost');
  }
});

test('ein reparierter Ortscode ist nur ein Vorschlag und sperrt die Tafel', () => {
  const ort = pruefeOrt('NH3-T2B-SXY', ortscode);
  assert.equal(ort.stand, 'bestaetigen');
  assert.equal(ort.code, 'NH3-T2B-SYX');
  const { fehler, angaben } = pruefe({ ortscode: 'NH3-T2B-SXY' });
  assert.deepEqual(fehler.map((f) => f.feld), ['ortscode']);
  assert.match(fehler[0].satz, /bestätig/);
  assert.equal(angaben.ort, null);
});

test('nach dem Bestätigen steht der richtige Code im Feld und die Tafel ist frei', () => {
  const { code } = pruefeOrt('NH3-T2B-SXY', ortscode);
  assert.deepEqual(felder({ ortscode: code }), []);
});

test('ein unlesbarer Ortscode sperrt die Tafel und nennt den Grund', () => {
  for (const text of ['NH3', 'NH3-XXB-S7X', 'Vereinsheim']) {
    const ort = pruefeOrt(text, ortscode);
    assert.equal(ort.stand, 'fehler', text);
    assert.ok(ort.satz.length > 20);
    assert.equal(pruefe({ ortscode: text }).angaben.ort, null);
    assert.deepEqual(felder({ ortscode: text }), ['ortscode']);
  }
});

// --- Anfahrt ---

test('Anfahrt: ein Schritt je Zeile, Leerzeilen fallen weg', () => {
  assert.deepEqual(pruefe({ anfahrt: ' Links abbiegen \r\n\r\n  Am Tor   warten\n' }).angaben.anfahrt, ['Links abbiegen', 'Am Tor warten']);
});

test('Anfahrt: eigene Nummern werden nur entfernt, wenn sie durchgezählt sind', () => {
  assert.deepEqual(pruefe({ anfahrt: '1. Links\n2) Rechts\n3. Tor' }).angaben.anfahrt, ['Links', 'Rechts', 'Tor']);
  for (const anfahrt of ['1. Stock links klingeln', '1. Stock links klingeln\nDann warten', '3. Haus rechts\n4. Tür']) {
    assert.deepEqual(pruefe({ anfahrt }).angaben.anfahrt, anfahrt.split('\n'));
  }
});

// --- Inhalt der Kapsel ---

test('die Kapsel enthält alle Angaben und den Langtext', () => {
  assert.equal(kapselText(pruefe().angaben), `Notfalltafel Vereinsheim am Eichberg

Notruf 112. Diesen Ort nennen:
Vereinsheim am Eichberg
52,51637 Nord
13,37768 Ost
Ort NH3-T2B-SYX

So finden uns die Retter
1. Von der Landstraße am Holzkreuz in den Feldweg abbiegen
2. Nach 400 m rechts, Schranke ist nie abgeschlossen
3. Jemand wartet am Tor und winkt ein

Das findest du hier
Defibrillator: im Flur links neben der Küche
Strom aus: roter Schalter hinter der Eingangstür

Geprüft am 20.12.2026. Kein amtlicher Rettungspunkt.
Nächste Prüfung = 20.12.2026 + 12 Monate

Heizung
Der Druck soll zwischen 1 und 2 bar liegen.`);
});

test('ohne Fundstellen und Langtext bleiben keine leeren Überschriften stehen', () => {
  const text = kapselText(pruefe({ funde: [], langtext: ' \n ' }).angaben);
  assert.doesNotMatch(text, /Das findest du hier/);
  assert.doesNotMatch(text, /\n\n\n|\s$/);
  assert.match(text, /Kein amtlicher Rettungspunkt\.\nNächste Prüfung = 20\.12\.2026 \+ 12 Monate$/);
});

test('der Langtext bleibt Zeile für Zeile erhalten', () => {
  const langtext = 'Erste Zeile\n\n   eingerückt\t<b>&amp;</b> 🔋\n\n\nLetzte Zeile';
  assert.ok(kapselText(pruefe({ langtext: `\n\n${langtext}\n\n` }).angaben).endsWith(`\n\n${langtext}`));
});

test('die Leseseite erkennt den Ort in der Kapsel und findet keinen Fehler', () => {
  const funde = finde(kapselText(pruefe().angaben), { ortscode });
  assert.deepEqual(funde.map((f) => [f.titel, f.stand]), [['Ort NH3-T2B-SYX', 'gut']]);
  assert.match(funde[0].saetze.join(), /52,51637° Nord, 13,37768° Ost/);
});

test('Text zu Link und zurück ergibt genau die Kapsel', () => {
  const text = kapselText(pruefe({ langtext: `${datei('heizung.txt')}\n${datei('stromausfall.txt')}` }).angaben);
  const { link } = erstelle(kapsel, text, SEITE);
  assert.equal(lies(kapsel, link.slice(link.indexOf('#'))), text);
});

// --- Größe des QR-Codes ---

test('der Code ist 60 mm breit und jedes Kästchen mindestens 0,5 mm', () => {
  for (let kaestchen = 21; kaestchen <= 177; kaestchen += 4) {
    const { mm, zuViel } = codeBreite(kaestchen, 3000);
    if (zuViel) { assert.ok((kaestchen + 8) * 0.5 > 65, `${kaestchen}`); continue; }
    assert.ok(mm >= 60 && mm <= 65, `${kaestchen}: ${mm} mm`);
    assert.ok(mm / (kaestchen + 8) >= 0.5, `${kaestchen}: ${mm / (kaestchen + 8)} mm je Kästchen`);
  }
  assert.equal(codeBreite(85, 1800).mm, 60);
  assert.ok(codeBreite(177, 9000).zuViel > 0);
});

test('zu langer Langtext: Kürzen um die genannte Menge reicht', () => {
  let langtext = ['heizung', 'stromausfall', 'fremd/bgb-573', 'fremd/sternthaler'].map((n) => datei(`${n}.txt`)).join('\n');
  const messe = () => {
    const text = kapselText(pruefe({ langtext }).angaben);
    return codeBreite(erstelle(kapsel, text, SEITE).kaestchen, Array.from(text).length);
  };
  const { zuViel } = messe();
  assert.ok(zuViel > 0, 'der Beispieltext ist für diesen Test zu kurz');
  langtext = Array.from(langtext).slice(0, -zuViel).join('');
  assert.equal(messe().zuViel, 0);
});

// --- Sicherheit ---

test('die Tafel sendet und speichert nichts und setzt nie HTML ein', () => {
  for (const name of ['../tafel.js', '../tafelseite.js']) {
    assert.doesNotMatch(datei(name), /\b(fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval)\b/, name);
  }
});

test('die Sicherheitsregeln der Seite sind nicht gelockert', () => {
  assert.ok(datei('../index.html').includes(`content="default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'"`));
  assert.ok(!/ style=|<style|<script>/.test(datei('../index.html'))); // die Regeln würden das ohnehin sperren
});

test('auf dem Blatt stehen immer die Hinweise und die 112', () => {
  const blatt = datei('../index.html').match(/<article id="blatt"[\s\S]*?<\/article>/)?.[0] ?? '';
  for (const satz of ['112', 'Geprüft am', 'Kein amtlicher Rettungspunkt', 'Koordinaten bitte vor dem Aushängen auf der Karte prüfen']) assert.ok(blatt.includes(satz), satz);
});
