// Start: node --test test/helfer.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { messbar } from '../helfer.js';

const datei = (pfad) => readFileSync(new URL(pfad, import.meta.url), 'utf8');

// Ohne Freigabe blenden aufkleber.css und tafel.css das Blatt in der Druckansicht aus. Es misst dann 0 mm, und jeder Text gälte als passend.
test('gemessen wird erst, wenn die Druckansicht vorbei ist', async (t) => {
  let druckt = true;
  let fertig = false;
  globalThis.document = { fonts: { load: async () => [] } };
  globalThis.matchMedia = (frage) => ({ matches: frage === 'print' && druckt });
  t.after(() => { delete globalThis.document; delete globalThis.matchMedia; });
  const warten = messbar().then(() => { fertig = true; });
  await new Promise((f) => setTimeout(f, 250));
  assert.equal(fertig, false);
  druckt = false;
  await warten;
  assert.equal(fertig, true);
});

test('eine fehlende Schrift hält das Messen nicht auf', async (t) => {
  globalThis.document = { fonts: { load: async () => { throw new Error('kein Netz'); } } };
  globalThis.matchMedia = () => ({ matches: false });
  t.after(() => { delete globalThis.document; delete globalThis.matchMedia; });
  await messbar();
});

test('beide Druckblätter warten vor jedem Messen darauf', () => {
  const tafel = datei('../tafelseite.js');
  const stellen = [...tafel.matchAll(/\.\.\.pruefeHoehe\(\)/g)].map((m) => m.index);
  assert.equal(stellen.length, 2);
  let ab = tafel.indexOf('async function rechne()');
  for (const stelle of stellen) {
    assert.ok(tafel.slice(ab, stelle).includes('await messbar()'), `vor Stelle ${stelle}`);
    ab = stelle;
  }
  assert.match(datei('../aufkleberseite.js'), /await messbar\(\);\n {4}if \(code !== fertig[^\n]*return;/);
});

// „Weiter“ ist der letzte Knopf der Seite und sitzt auf dem Handy genau dort, wo der Ladebalken liegt.
test('der Ladebalken verdeckt keinen Knopf und fängt keine Klicks ab', () => {
  const css = datei('../stil.css');
  assert.match(css, /^#laden \{[^}]*pointer-events: none/m);
  assert.match(css, /^body:is\(\[data-ansicht=schreiben\], \[data-ansicht=drucken\]\) #laden \.wegweiser \{[^}]*height: 6px/m);
});
