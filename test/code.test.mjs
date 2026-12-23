// Start: node --test test/code.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { alsText, alsBytes } from '../basis43.js';
import { erstelle, lies } from '../code.js';
import { Kapsel } from '../kapsel.js';

const datei = (pfad) => readFileSync(new URL(pfad, import.meta.url), 'utf8');
const kapsel = new Kapsel(readFileSync(new URL('../vorwissen.txt', import.meta.url)));
const SEITE = 'https://luki424.github.io/textkapsel/';
const teil = (link) => link.slice(link.indexOf('#'));

test('Basis 43: jede Bytefolge kommt exakt zurück', () => {
  let z = 7;
  const zufall = () => { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; return z >>> 24; };
  const faelle = [[], [0], [0, 0, 0], [255], [0, 1], ...Array.from({ length: 300 }, (_, n) => Array.from({ length: n }, zufall))];
  for (const f of faelle) assert.deepEqual([...alsBytes(alsText(Uint8Array.from(f)))], f);
});

test('Basis 43: nur erlaubte Zeichen, am Ende nie ein Satzzeichen', () => {
  for (let n = 0; n < 256; n++) assert.match(alsText(Uint8Array.of(n, 255 - n, n)), /^[0-9A-Z$*+\-./:]*[0-9A-Z]$/);
});

test('Basis 43: höchstens 2 % Verlust im QR-Code', () => {
  const zeichen = alsText(new Uint8Array(1000).fill(255)).length;
  assert.ok(zeichen * 5.5 <= 8000 * 1.02, `${zeichen} Zeichen`);
});

test('Basis 43: Unsinn wird abgelehnt', () => {
  for (const t of ['', 'abc', 'A B', 'A%B', '0', 'ÄÖ']) assert.throws(() => alsBytes(t), /beschädigt/, t);
});

test('Text wird zum Link und wieder zum Text', () => {
  for (const text of [datei('heizung.txt'), datei('stromausfall.txt'), 'Kurz.', '🔋 Größe']) {
    const { link } = erstelle(kapsel, text, SEITE);
    assert.ok(link.startsWith(`${SEITE}#1`));
    assert.equal(new URL(link).href, link);
    assert.equal(lies(kapsel, teil(link)), text);
  }
});

test('Der Code für die Heizungsanleitung bleibt handlich', () => {
  const e = erstelle(kapsel, datei('heizung.txt'), SEITE);
  assert.ok(e.kaestchen <= 89, `${e.kaestchen} Kästchen`);
  assert.equal(e.bytes, kapsel.packe(datei('heizung.txt')).length);
  assert.equal(e.breite, (e.kaestchen + 8) * 0.5); // mm, mit Rand
});

test('Das SVG ist eigenständig und hat einen weißen Rand', () => {
  const { svg, kaestchen, breite } = erstelle(kapsel, 'Kurz.', SEITE);
  const felder = kaestchen + 8;
  assert.ok(svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" width="${breite}mm" height="${breite}mm" viewBox="0 0 ${felder} ${felder}"`));
  assert.match(svg, /<path fill="#fff" d="M0 0h/);
  assert.match(svg, /<\/svg>\n$/);
});

test('Zu viel Text: Die Meldung sagt, wie viel weg muss', () => {
  let z = 1;
  const wirr = Array.from({ length: 6000 }, () => { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; return String.fromCharCode(33 + (z >>> 24) % 90); }).join('');
  assert.throws(() => erstelle(kapsel, wirr, SEITE), /passt nicht in einen QR-Code\. Kürze ihn um etwa \d+ %/);
});

test('Links mit umgeschriebenen Zeichen bleiben lesbar', () => {
  const { link } = erstelle(kapsel, datei('heizung.txt'), SEITE);
  const umgeschrieben = teil(link).replace(/[$*+:/]/g, (z) => '%' + z.charCodeAt(0).toString(16).toUpperCase());
  assert.notEqual(umgeschrieben, teil(link));
  assert.equal(lies(kapsel, umgeschrieben), datei('heizung.txt'));
});

test('Beschädigte und fremde Links bekommen klare Meldungen', () => {
  const heil = teil(erstelle(kapsel, 'Kühlschrank zu lassen.', SEITE).link);
  assert.throws(() => lies(kapsel, heil.slice(0, -3)), /beschädigt/);
  assert.throws(() => lies(kapsel, '#1'), /beschädigt/);
  assert.throws(() => lies(kapsel, '#1%E0%A4%A'), /beschädigt/);
  assert.throws(() => lies(kapsel, '#2ABC'), /neuere Fassung/);
});
