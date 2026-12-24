// Start: node --test test/standort.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { miss, alsCode, setzeEin, GRENZE_M } from '../standort.js';
import { finde } from '../bausteine.js';

const ortscode = createRequire(import.meta.url)('../bausteine/ortscode.js');
const TOR = { latitude: 52.5163, longitude: 13.3777 };

/** Nachgebautes GPS: spielt Messungen (Zahl = Genauigkeit) und Fehler ({ code }) ab. */
function gps(...folge) {
  const g = { beendet: 0, optionen: null, watchPosition(gut, schlecht, optionen) {
    g.optionen = optionen;
    folge.forEach((f, i) => setTimeout(() => (typeof f === 'number' ? gut({ coords: { ...TOR, accuracy: f } }) : schlecht(f)), i + 1));
    return 0; // 0 ist eine gültige Nummer
  }, clearWatch() { g.beendet++; } };
  return g;
}

test('misst weiter, bis es genau genug ist, und hört dann auf', async () => {
  const g = gps(400, 30, 45, 7, 3);
  const stand = [];
  assert.deepEqual(await miss(g, (m) => stand.push(m)).versprechen, { breite: 52.5163, laenge: 13.3777, genau: 7 });
  assert.deepEqual(stand, [400, 30, 30, 7]);
  assert.equal(g.beendet, 1);
  assert.equal(g.optionen.enableHighAccuracy, true);
});

test('nach 12 Sekunden zählt die beste Messung', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { versprechen } = miss(gps(90, 25, 60));
  t.mock.timers.tick(10);
  t.mock.timers.tick(12000);
  assert.equal((await versprechen).genau, 25);
});

test('gesperrter Standort und fehlendes Signal werden erklärt', async (t) => {
  await assert.rejects(miss(gps({ code: 1 })).versprechen, /gesperrt/);
  await assert.rejects(miss(gps({ code: 2 })).versprechen, /Kein Signal/);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { versprechen } = miss(gps());
  t.mock.timers.tick(60000);
  await assert.rejects(versprechen, /Kein Signal/);
});

test('ein Aussetzer nach dem ersten Treffer verwirft nichts', async () => {
  assert.equal((await miss(gps(20, { code: 2 }, 6)).versprechen).genau, 6);
});

test('Abbrechen liefert nichts und beendet die Messung', async () => {
  const g = gps(100);
  const m = miss(g);
  m.abbrechen();
  assert.equal(await m.versprechen, null);
  assert.equal(g.beendet, 1);
});

test('meldet der Browser sofort, wird die Messung trotzdem beendet', async () => {
  let beendet = 0;
  const g = { watchPosition(gut) { gut({ coords: { ...TOR, accuracy: 5 } }); return 7; }, clearWatch(n) { if (n === 7) beendet++; } };
  assert.equal((await miss(g).versprechen).genau, 5);
  assert.equal(beendet, 1);
});

test('ungenau oder zu weit weg ergibt keinen Code', () => {
  const ort = { breite: 52.5163, laenge: 13.3777 };
  assert.equal(alsCode({ ...ort, genau: GRENZE_M }, ortscode), 'NH3-T2B-SYX');
  assert.throws(() => alsCode({ ...ort, genau: GRENZE_M + 1 }, ortscode), /±51 m/);
  assert.throws(() => alsCode({ breite: 48.85, laenge: 2.35, genau: 5 }, ortscode), /nur für Deutschland/);
});

test('der Ort steht in einer eigenen Zeile, und die Seite erkennt ihn wieder', () => {
  const code = 'NH3-T2B-SYX';
  for (const [text, stelle, soll] of [
    ['', 0, 'Ort NH3-T2B-SYX'],
    ['Hütte', 5, 'Hütte\nOrt NH3-T2B-SYX'],
    ['Hütte\n', 6, 'Hütte\nOrt NH3-T2B-SYX'],
    ['Hütte\nNotruf 112', 6, 'Hütte\nOrt NH3-T2B-SYX\nNotruf 112'],
    ['Hütte\n\nNotruf 112', 6, 'Hütte\nOrt NH3-T2B-SYX\nNotruf 112'],
    ['Notruf 112', 0, 'Ort NH3-T2B-SYX\nNotruf 112'],
  ]) {
    const r = setzeEin(text, stelle, code);
    assert.equal(r.text, soll);
    assert.ok(r.text.slice(0, r.stelle).endsWith(code));
    assert.deepEqual(finde(r.text, { ortscode }).map((f) => f.titel), [`Ort ${code}`]);
  }
});
