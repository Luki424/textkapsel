// Start: node --test test/bausteine.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { DATEIEN, braucht, finde } from '../bausteine.js';

const hole = createRequire(import.meta.url);
const W = Object.fromEntries(['ortscode', 'ibanretter', 'befundcode', 'physikveto'].map((n) => [n, hole(`../bausteine/${n}.js`)]));
const pruefe = (text, heute = '2027-01-15') => finde(text, W, heute);
const lies = (pfad) => readFileSync(new URL(pfad, import.meta.url), 'utf8');
const kurz = (text) => pruefe(text).map((f) => `${f.art}:${f.stand}`).join(' ');

const TAFEL = `Notfalltafel Waldparkplatz

Ort NH3-T2B-SYX
Treffpunkt: NH3-T2B-SXY

Spenden an DE89 3704 0044 0523 0130 00.
Oder an DE89370400440532013000.

Powerbank 100.000 mAh, Gewicht 1000 g

Befund 5K6-8YC-6YN`;

test('alle Bausteine werden erkannt, in der Reihenfolge des Textes', () => {
  assert.equal(kurz(TAFEL), 'ort:gut ort:fehler iban:fehler iban:gut angebot:fehler befund:fehler');
});

test('jede Fundstelle zeigt genau auf ihren Text, auch mit Windows-Zeilenenden', () => {
  for (const text of [TAFEL, TAFEL.replaceAll('\n', '\r\n'), `${TAFEL}\n\n${TAFEL}`, 'DE89370400440532013000 DE89370400440532013000']) {
    const funde = pruefe(text);
    assert.ok(funde.length >= 2);
    for (const f of funde) assert.equal(text.slice(f.von, f.bis), f.roh);
    assert.equal(new Set(funde.map((f) => f.von)).size, funde.length, 'zwei Funde an derselben Stelle');
  }
});

test('nach dem Ersetzen ist der Tippfehler weg', () => {
  let text = TAFEL;
  for (let i = 0; i < 9; i++) {
    const f = pruefe(text).find((x) => x.ersatz.length);
    if (!f) break;
    text = text.slice(0, f.von) + f.ersatz[0].text + text.slice(f.bis);
  }
  assert.equal(kurz(text), 'ort:gut ort:gut iban:gut iban:gut angebot:fehler befund:hinweis');
});

test('kein Fehlalarm in den vorhandenen Texten', () => {
  const texte = ['heizung.txt', 'stromausfall.txt', ...readdirSync(new URL('fremd/', import.meta.url)).filter((n) => n.endsWith('.txt')).map((n) => `fremd/${n}`)];
  assert.ok(texte.length >= 20);
  for (const n of texte) assert.deepEqual(pruefe(lies(n)), [], n);
});

test('kein Fehlalarm bei Alltagstexten', () => {
  for (const text of [
    'Unser Stromverbrauch lag bei 3.500 kWh im Jahr. Bitte 5 kg Waschmittel kaufen.',
    'Heizöl 2.000 l entsprechen 20.000 kWh, der Kessel wiegt 120 kg.',
    'Die Solaranlage lieferte 9.800 kWh im Jahr, der Akku wiegt 95 kg.',
    'Batteriespeicher 10 kWh, 95 kg, Wechselrichter 8 kW',
    'Der Heizlüfter hat 2000 Watt und wiegt 2 kg.',
    'Akku-Bohrschrauber 18 V, 2 Akkus mit je 4 Ah, zusammen 1,3 kg.',
    'LED-Lampe 9 W, 806 Lumen, ersetzt 60 W.',
    'Treffen am Ort auf-und-ab, der Standort ist gut-und-schön.',
    'Standort: Halle 3, Tor 4-5-6',
    'Der Befund kommt per Post. Ort und Zeit folgen.',
    'Treffpunkt 24-12-2026, 14-16-18 Uhr. Ort 2026-12-24. Befund 24-12-2026.', // Datum, Uhrzeit, Telefon
    'Treffpunkt: 14-16-18 Uhr, Standort 0711-1234-567, Ort 123-456-789',
    'Seriennummer NH3-T2B-SXY', // ohne das Wort „Ort“ davor keine Vermutung
    'USt-IdNr. DE123456789, Anschrift: DE-10115 Berlin',
    'Gläubiger-ID DE98ZZZ09999999999',
    'Rufnummer 030 1234567, Artikel 4711-0815-12',
  ]) assert.deepEqual(pruefe(text), [], text);
});

test('nur Ziffern zählen nur als fehlerfreier Code, unleserliche Codes mit Buchstaben werden gemeldet', () => {
  assert.equal(kurz('Ort 000-028-992'), 'ort:gut');
  assert.equal(kurz('Ort NH3-XXB-S7X'), 'ort:fehler');
  assert.equal(kurz('Befund 5K6-XXC-6QN'), 'befund:fehler');
});

test('Angaben eines Absatzes werden nicht mit denen eines anderen vermischt', () => {
  assert.deepEqual(pruefe('Powerbank 20.000 mAh\n\nDie Schrauben wiegen 50 g.'), []);
  assert.equal(kurz('Powerbank 20.000 mAh\nGewicht 50 g'), 'angebot:fehler');
});

test('„möglich“ wird nie als geprüft gemeldet', () => {
  assert.deepEqual(pruefe('Powerbank 20.000 mAh, 74 Wh, Gewicht 346 g'), []);
});

test('die Überschrift behauptet kein Naturgesetz, wo nur handelsübliche Technik gemeint ist', () => {
  assert.doesNotMatch(pruefe('Powerbank 100.000 mAh, Gewicht 1000 g')[0].titel, /physikalisch/);
});

test('eine veraltete Bankliste wird genannt', () => {
  const satz = (heute) => pruefe('DE89370400440532013000', heute)[0].saetze.join(' ');
  assert.ok(!satz(W.ibanretter.bis).includes('veraltet'));
  assert.ok(satz('2099-01-01').includes('veraltet'));
});

test('geladen wird nur, was der Text braucht', () => {
  assert.deepEqual(braucht('Heizkörper entlüften, Druck 1 bis 2 bar'), []);
  assert.deepEqual(braucht('Ort NH3-T2B-SYX'), ['bausteine/patzercode.js', 'bausteine/ortscode.js']);
  assert.deepEqual(braucht(TAFEL), DATEIEN);
  assert.deepEqual(finde(TAFEL, {}), []);
});

test('die Bausteine senden und speichern nichts', () => {
  for (const datei of ['bausteine.js', ...DATEIEN]) {
    assert.doesNotMatch(lies(`../${datei}`), /\b(fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|innerHTML)\b/, datei);
  }
});

test('lange Texte bleiben schnell', () => {
  const start = performance.now();
  pruefe(`${TAFEL}\n\n`.repeat(200));
  pruefe('Ort '.repeat(15000));
  pruefe('9'.repeat(60000));
  pruefe('\n'.repeat(60000));
  pruefe(' '.repeat(60000) + 'x');
  assert.ok(performance.now() - start < 5000, `${performance.now() - start} ms`);
});
