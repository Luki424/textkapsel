// Start: node --test schritt2/pruefung.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pruefe } from './pruefung.js';

const lade = async (pfad) => new Uint8Array(readFileSync(new URL(`../${pfad}`, import.meta.url)));
const mitWerten = (aendere) => async (pfad) => {
  const bytes = await lade(pfad);
  if (!pfad.endsWith('pruefwerte.json')) return bytes;
  const werte = JSON.parse(new TextDecoder().decode(bytes));
  aendere(werte);
  return new TextEncoder().encode(JSON.stringify(werte));
};

test('Node liefert genau die eingecheckten Bytes', async () => {
  const e = await pruefe(lade);
  assert.deepEqual(e.fehler, []);
  assert.equal(e.anzahl, 23);
  assert.ok(e.lernzeit > 0);
});

test('Ein einziges falsches Bit in den Prüfwerten fällt auf', async () => {
  const e = await pruefe(mitWerten((w) => {
    const k = w.kapseln[0];
    const roh = atob(k.daten);
    k.daten = btoa(String.fromCharCode(roh.charCodeAt(0) ^ 1) + roh.slice(1));
  }));
  assert.deepEqual(e.fehler, ['test/heizung.txt: anders gepackt', 'test/heizung.txt: nicht lesbar']);
});

test('Ein abweichender Lernstand fällt auf', async () => {
  const e = await pruefe(mitWerten((w) => { w.lernstand ^= 1; }));
  assert.deepEqual(e.fehler, ['Lernstand weicht ab']);
});
