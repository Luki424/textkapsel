// Start: node --test schritt0/test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { LAENGEN, ZEICHEN, link, beurteile } from './testlink.js';
import { qrCode, bytes, alnum } from '../qr.js';

const BASIS = 'http://192.168.0.10:8043/textkapsel/';

for (const soll of LAENGEN) {
  const adresse = link(soll, BASIS);

  test(`${soll}: Länge, Zeichenvorrat und Linkende stimmen`, () => {
    assert.equal(adresse.length, soll);
    const inhalt = adresse.slice(BASIS.length + 1);
    assert.deepEqual([...new Set(inhalt)].filter((z) => !ZEICHEN.includes(z)), []);
    for (const z of '$*+-./:') assert.ok(inhalt.includes(z), `Zeichen ${z} wird nicht getestet`);
    assert.match(adresse, /[0-9A-Z]$/);
    assert.equal(new URL(adresse).href, adresse, 'Browser darf den Link nicht umschreiben');
  });

  test(`${soll}: Schäden werden erkannt`, () => {
    assert.deepEqual(beurteile(adresse), { status: 'ok', soll, laenge: soll, heil: soll });
    assert.deepEqual(beurteile(adresse.slice(0, -1)), { status: 'abgeschnitten', soll, laenge: soll - 1, heil: soll - 1 });
    assert.equal(beurteile(adresse.slice(0, 255)).heil, 255);
    const falsch = adresse.slice(0, 300) + 'x' + adresse.slice(301);
    assert.deepEqual(beurteile(falsch), { status: 'veraendert', soll, laenge: soll, heil: 300 });
    assert.equal(beurteile(adresse + 'A').status, 'veraendert');
  });
}

test('Fehlender Datenteil wird erkannt', () => {
  assert.equal(beurteile(BASIS).status, 'fehlt');
  assert.equal(beurteile(BASIS + '#').status, 'fehlt');
  assert.equal(beurteile(BASIS + '#1').status, 'fehlt');
});

test('QR-Code: Grenzen der größten Version', () => {
  assert.equal(qrCode([alnum('A'.repeat(4296))]).version, 40); // Höchstwert laut Norm für 40-L
  assert.throws(() => qrCode([alnum('A'.repeat(4297))]));
  assert.equal(qrCode([bytes('a'.repeat(2953))]).version, 40);
  assert.throws(() => qrCode([bytes('a'.repeat(2954))]));
  assert.throws(() => alnum('klein'));
});
