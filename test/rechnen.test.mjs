// Start: node --test test/rechnen.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { lies, zahl, schoen, alsFrist, alsText, alsWert, heute, VORLAGEN } from '../rechnen.js';
import { finde } from '../bausteine.js';

const HEUTE = Date.UTC(2026, 11, 24);
const datei = (pfad) => readFileSync(new URL(pfad, import.meta.url), 'utf8');
const x = (formel, vorher = 'A = 1?') => lies(`${vorher}\nX = ${formel}`, new Map(), HEUTE).find((f) => f.name === 'X');
const frist = (s) => lies(`F = ${s}`, new Map(), HEUTE)[0];
const tag = (f) => new Date(f.datum).toISOString().slice(0, 10);

test('20.000 zufällige Rechnungen stimmen', () => {
  let s = 99;
  const z = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  const bau = (t) => {
    if (t <= 0 || z() < 0.25) { const n = Math.floor(z() * 9000) / [1, 10, 100][Math.floor(z() * 3)]; return [String(n).replace('.', ','), n]; }
    const o = '+-*/'[Math.floor(z() * 4)];
    const [a, wa] = bau(t - 1);
    const [b, wb] = bau(t - 1);
    return [`(${a} ${o} ${b})`, { '+': wa + wb, '-': wa - wb, '*': wa * wb, '/': wa / wb }[o]];
  };
  for (let i = 0; i < 20000; i++) {
    const [formel, soll] = bau(4);
    const { wert } = x(formel);
    if (Number.isFinite(soll)) assert.ok(Math.abs(wert - soll) <= Math.abs(soll) * 1e-12, formel);
    else assert.ok(Number.isNaN(wert), formel);
  }
});

test('Punkt vor Strich, Klammern, Vorzeichen, Runden', () => {
  for (const [formel, soll] of [['2 + 3 * 4', 14], ['(2 + 3) * 4', 20], ['10 - 2 - 3', 5], ['24 / 4 / 2', 3], ['12 : 4 × 2', 6], ['-3 + 5', 2], ['2 * -3', -6], ['1.000 + 1,5', 1001.5],
    ['aufrunden(51,2)', 52], ['aufrunden(0,1 * 3 * 10)', 3], ['abrunden(2,9)', 2], ['runden(2,5) Stück', 3], ['aufrunden(7 / 2) * 2', 8]]) assert.equal(x(formel).wert, soll, formel);
  assert.equal(x('5 kg').einheit, 'kg');
  assert.equal(x('5 Säcke zu 25 kg').einheit, 'Säcke zu 25 kg');
});

test('ändert sich eine Eingabe, ändert sich alles, was daran hängt', () => {
  const t = 'Benzin = 5? Liter\nÖl = Benzin * 1000 / 50 ml\nKosten Öl = Öl * 0,02 €';
  const w = (e) => lies(t, new Map(e), HEUTE).map((f) => alsWert(f));
  assert.deepEqual(w([]), ['5 Liter', '100 ml', '2 €']);
  assert.deepEqual(w([['benzin', 3]]), ['3 Liter', '60 ml', '1,2 €']);
});

test('bei leerem Feld oder Teilen durch null steht nirgends ein alter Wert', () => {
  const t = 'A = 5?\nB = 100 / A Stück\nC = B + 1';
  for (const a of [NaN, 0]) assert.deepEqual(lies(t, new Map([['a', a]]), HEUTE).slice(1).map(alsWert), ['–', '–']);
});

test('längere Namen gehen vor, Teile von Wörtern zählen nicht', () => {
  assert.equal(x('Länge außen * 2', 'Länge = 2?\nLänge außen = 7?').wert, 14);
  assert.equal(x('Ölmenge * 2', 'Öl = 3?').art, 'fehler');
});

test('Fristen: Monatsenden, Schaltjahr, Jahre, rückwärts, feste Daten', () => {
  for (const [s, soll] of [['31.01.2027 + 1 Monat', '2027-02-28'], ['31.01.2028 + 1 Monat', '2028-02-29'], ['29.02.2028 + 1 Jahr', '2029-02-28'], ['24.12.2026 + 3 Wochen', '2027-01-14'], ['15.12.2026 + 10 Tage', '2026-12-25'], ['31.03.2027 - 1 Monat', '2027-02-28'], ['bis 31.03.2028', '2028-03-31'], ['15.11.2026 + 14 Monate', '2028-01-15']]) assert.equal(tag(frist(s)), soll, s);
  assert.equal(alsFrist(frist('15.05.2026 + 6 Monate')), 'seit 39 Tagen überfällig (15.11.2026)');
  assert.equal(alsFrist(frist('bis 24.12.2026')), 'heute fällig (24.12.2026)');
  assert.equal(alsFrist(frist('bis 25.12.2026')), 'am 25.12.2026, in 1 Tag');
  assert.equal(frist('bis 31.02.2027'), undefined, 'allein ist es keine Rechenkapsel');
  assert.match(lies('A = 1?\nF = bis 31.02.2027', new Map(), HEUTE)[1].grund, /31\.02\.2027/);
});

test('der Tag wechselt um Mitternacht nach der Uhr des Geräts', () => {
  assert.equal(heute(new Date(2026, 11, 24, 0, 0, 1)), HEUTE);
  assert.equal(heute(new Date(2026, 11, 24, 23, 59, 59)), HEUTE);
});

test('Fehler werden erklärt', () => {
  for (const [formel, muster] of [['Bezin * 2', /„Bezin“/], ['1.5 * 2', /1,5 statt 1\.5/], ['(1 + 2', /Klammer/], ['A * 2 A', /Rechenzeichen/], ['alert(1)', /„alert“/], ['1 +', /nicht ausrechnen/]]) assert.match(x(formel).grund, muster, formel);
  assert.match(lies('A = 1?\nA = 2 * 3', new Map(), HEUTE)[1].grund, /schon weiter oben/);
});

test('gewöhnliche Texte bleiben gewöhnlich', () => {
  const texte = ['heizung.txt', 'stromausfall.txt', ...readdirSync(new URL('fremd/', import.meta.url)).filter((n) => n.endsWith('.txt')).map((n) => `fremd/${n}`)];
  for (const n of texte) assert.deepEqual(lies(datei(n)), [], n);
  for (const t of ['WLAN = Gastnetz', 'Länge = 5 m', 'E = m * c', 'https://example.org/?a=1&b=2', 'Fertig = ja?', 'Zuletzt geprüft = 15.05.2026', '']) assert.deepEqual(lies(t), [], t);
  assert.deepEqual(lies('A = 1?\nWLAN = Gastnetz\nZuletzt geprüft = 15.05.2026').map((f) => f.name), ['A']);
});

test('Telefonnummern und Türcodes bleiben, wie sie sind, auch neben Eingaben und Fristen', () => {
  const zeilen = ['Arzt = 05321 / 4711', 'Torcode = 0815', 'Rettungswache = 0531-4711', 'PLZ = 01067 Dresden'];
  for (const vorher of ['A = 5?', 'F = 20.12.2026 + 12 Monate']) for (const z of zeilen) {
    assert.equal(alsText(`${vorher}\n${z}`, new Map(), HEUTE).split('\n')[1], z);
    assert.equal(lies(`${vorher}\n${z}`, new Map(), HEUTE).length, 1, 'auch keine Fehlermeldung beim Schreiben');
  }
  assert.equal(x('0,5 * 4').wert, 2);
  assert.match(lies('A = 1?\nF = 01.05.2026 + 6 Quartale', new Map(), HEUTE)[1].grund, /./, 'eine vertippte Frist wird weiter gemeldet');
});

test('ohne Eingabe zählen nur Fristen, alles andere bleibt Text', () => {
  const t = 'Wartung = 20.12.2026 + 12 Monate\nSchlüsselkasten = 4711\nÖffnungszeiten = 9 - 17 Uhr\nBaujahr = 1998 / 99';
  assert.equal(alsText(t, new Map(), HEUTE), t.replace(/^.*/, 'Wartung: am 20.12.2027, in 361 Tagen'));
  assert.deepEqual(lies('F = bis 01.01.2027\nG = bis 31.02.2027\nX = Y * 2', new Map(), HEUTE).map((f) => f.name), ['F', 'G'], 'ein falsches Datum wird weiter gemeldet');
});

test('eine Zahl ohne Rechnung steht genau so da, wie sie geschrieben wurde', () => {
  for (const s of ['4711', '149,99 €', '2,50 €', '1.000 kg', '-3 °C']) assert.equal(alsWert(x(s)), s);
  assert.equal(alsWert(x('A * 4711')), '4.711');
});

test('bösartige Texte führen nichts aus und bremsen nicht', () => {
  const start = performance.now();
  for (const f of ['constructor', '__proto__', 'toString()', 'globalThis.x=1', '('.repeat(190), '-'.repeat(190), 'aufrunden('.repeat(18)]) assert.ok(!x(f) || x(f).art === 'fehler', f);
  lies('A = 1?\n' + 'B = A * A\n'.repeat(6000));
  lies('a '.repeat(30000) + '=');
  lies('= '.repeat(30000));
  lies(Array.from({ length: 5000 }, (_, i) => `N${i} = ${i ? `N${i - 1} * 2` : '1?'}`).join('\n'));
  assert.ok(performance.now() - start < 3000, `${performance.now() - start} ms`);
  for (const d of ['rechnen.js', 'rechenanzeige.js']) assert.doesNotMatch(datei(`../${d}`), /\b(eval|Function|innerHTML|insertAdjacentHTML|fetch|localStorage|document\.write)\b/, d);
});

test('Zahlen lesen und schreiben', () => {
  for (const [s, soll] of [['3,5', 3.5], ['3.5', 3.5], ['1.000', 1000], ['1.234.567,8', 1234567.8], [' 7 ', 7], ['-2', -2]]) assert.equal(zahl(s), soll, s);
  for (const s of ['', '3,', 'abc', '1e9', '1,2,3', 'Infinity']) assert.ok(Number.isNaN(zahl(s)), s);
  assert.deepEqual([1280, 21.25, 2.857, 0.0125, 0].map(schoen), ['1.280', '21,3', '2,86', '0,0125', '0']);
});

test('Vorlesen und Kopieren bekommen Ergebnisse statt Formeln', () => {
  assert.equal(alsText('Säge\nBenzin = 5? Liter\nÖl = Benzin * 20 ml\nEnde', new Map([['benzin', 3]]), HEUTE), 'Säge\nBenzin: 3 Liter\nÖl: 60 ml\nEnde');
});

test('alle Vorlagen rechnen ohne Fehler und lösen keine Fehlalarme aus', () => {
  const hole = createRequire(import.meta.url);
  const W = Object.fromEntries(['ortscode', 'ibanretter', 'befundcode', 'physikveto'].map((n) => [n, hole(`../bausteine/${n}.js`)]));
  for (const [name, roh] of VORLAGEN) {
    const text = roh.replaceAll('{heute}', '24.12.2026');
    const felder = lies(text, new Map(), HEUTE);
    assert.ok(felder.length >= 2 && felder.every((f) => f.art !== 'fehler' && !Number.isNaN(f.wert)), name);
    assert.deepEqual(finde(text, W), [], name);
  }
});
