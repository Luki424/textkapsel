// Start: node --test test/kapsel.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { Kapsel } from '../kapsel.js';

const lies = (pfad) => readFileSync(new URL(pfad, import.meta.url));
const vorwissen = lies('../vorwissen.txt');
const kapsel = new Kapsel(vorwissen);
const hinUndZurueck = (text) => kapsel.entpacke(kapsel.packe(text));

const echte = ['heizung.txt', 'stromausfall.txt', ...readdirSync(new URL('fremd/', import.meta.url))
  .filter((n) => n.endsWith('.txt')).map((n) => `fremd/${n}`)];

test('Das Vorwissen ist unverändert', () => {
  assert.equal(createHash('sha256').update(vorwissen).digest('hex'),
    '98dd877b2875ff1cdce304388dab02463611af2ae34d6266a785293c483070d0');
});

test('Leerer Text', () => assert.equal(hinUndZurueck(''), ''));

test('Umlaute, Emojis und Sonderzeichen', () => {
  for (const text of ['ä', 'Größe: 5 m² – „süß“ …', '🔋⚡👨‍👩‍👧‍👦🇩🇪', 'a\u0308 und ä bleiben verschieden', '\0\t\r\n', '漢字 кириллица עברית']) {
    assert.equal(hinUndZurueck(text), text);
  }
});

test('20 echte Texte', () => {
  assert.equal(echte.length, 20);
  for (const name of echte) {
    const text = lies(name).toString('utf8');
    assert.equal(hinUndZurueck(text), text, name);
  }
});

test('1.000 zufällige Texte', () => {
  let z = 20261223;
  const zufall = (n) => { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; return Math.floor((z / 2 ** 32) * n); };
  const woerter = vorwissen.toString('utf8').split(/\s+/);
  const arten = [
    () => String.fromCodePoint(32 + zufall(95)),
    () => woerter[zufall(woerter.length)] + ' ',
    () => 'aäoöuüß \n'[zufall(9)],
    () => { const c = zufall(0x110000); return c >= 0xd800 && c < 0xe000 ? '?' : String.fromCodePoint(c); },
    () => 'abc'.repeat(zufall(4)),
  ];
  for (let i = 0; i < 1000; i++) {
    const art = arten[i % arten.length];
    const text = Array.from({ length: zufall(60) }, art).join('');
    assert.equal(hinUndZurueck(text), text, `Text ${i}`);
  }
});

// Berechnete Größen aus messen.c, siehe Tabelle in CLAUDE.md. Erlaubt sind 5 % mehr.
for (const [name, gemessen] of [['heizung.txt', 562], ['stromausfall.txt', 527]]) {
  test(`${name}: höchstens 5 % über der Messung (${gemessen} Bytes)`, () => {
    const groesse = kapsel.packe(lies(name).toString('utf8')).length;
    assert.ok(groesse <= gemessen * 1.05, `${groesse} Bytes`);
  });
}

test('Packen hinterlässt keine Spuren', () => {
  const vorher = kapsel.packe('Batterie einlegen');
  kapsel.packe('Ein ganz anderer Text, der etwas länger ist.');
  assert.deepEqual(kapsel.packe('Batterie einlegen'), vorher);
  assert.deepEqual(new Kapsel(vorwissen).packe('Batterie einlegen'), vorher);
});

test('Jedes gekippte Bit wird bemerkt', () => {
  const heil = kapsel.packe('Bei Stromausfall: Kühlschrank geschlossen halten.');
  for (let bit = 0; bit < heil.length * 8; bit++) {
    const kaputt = heil.slice();
    kaputt[bit >> 3] ^= 1 << (bit & 7);
    assert.throws(() => kapsel.entpacke(kaputt), /beschädigt/, `Bit ${bit}`);
  }
});

test('Jede abgeschnittene Kapsel wird bemerkt', () => {
  const heil = kapsel.packe('Bei Stromausfall: Kühlschrank geschlossen halten.');
  for (let n = 0; n < heil.length; n++) {
    assert.throws(() => kapsel.entpacke(heil.slice(0, n)), /beschädigt/, `${n} Bytes`);
  }
});

test('Angehängte Bytes werden bemerkt', () => {
  const heil = kapsel.packe('Hallo');
  assert.throws(() => kapsel.entpacke(Uint8Array.of(...heil, 65)), /beschädigt/);
});

test('Nach einer beschädigten Kapsel geht die nächste wieder', () => {
  assert.throws(() => kapsel.entpacke(Uint8Array.of(1, 2, 3, 4, 5, 6, 7, 8)), /beschädigt/);
  assert.equal(hinUndZurueck('Alles gut.'), 'Alles gut.');
});

test('Zu lange Texte werden abgelehnt', () => {
  const grenze = 'a'.repeat(65534);
  assert.equal(hinUndZurueck(grenze), grenze);
  assert.throws(() => kapsel.packe(grenze + 'a'), /zu lang/);
});

test('Halbe Emojis werden abgelehnt statt still verändert', () => {
  assert.throws(() => kapsel.packe('kaputt: \ud83d'), /ungültiges Zeichen/);
});

test('Der Code benutzt keine Rechenfunktionen, die je Browser anders runden', () => {
  const code = lies('../kapsel.js').toString('utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, ''); // ohne Kommentare
  assert.doesNotMatch(code,
    /Math\.(exp|log|pow|sqrt|sin|cos|tan|tanh|cbrt|hypot|fround|random)|\*\*|Float(16|32|64)Array/);
});

test('Das Lernen meldet seinen Fortschritt von 0 bis 1', () => {
  const werte = [];
  new Kapsel(vorwissen, (anteil) => werte.push(anteil));
  assert.ok(werte.length >= 20 && werte.length <= 200, `${werte.length} Meldungen`);
  assert.ok(werte.every((w, i) => w > (werte[i - 1] ?? 0)), 'steigt immer');
  assert.equal(werte.at(-1), 1);
});
