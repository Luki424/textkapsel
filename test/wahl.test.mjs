// Start: node --test test/wahl.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { alsSms, erstelleSms, zuLang, HOECHSTENS } from '../sms.js';
import { waehle, groessen } from '../wahl.js';
import { GERAET, ORT, alsText } from '../vorlagen.js';

const anleitung = alsText('Heizung entlüften', GERAET[0][2]);

test('Aufbau der SMS wie im Handytest', () => {
  assert.equal(alsSms(' Titel\r\n1. Größe: 5; 6 \n'), 'SMSTO:0000:Titel\n1. Größe: 5; 6\n\nNur lesen, nicht senden.');
});

test('die SMS darf so lang sein wie der längste Code im Handytest, und auch der passt auf den großen Aufkleber', () => {
  assert.equal(HOECHSTENS, 1304);
  const laengster = erstelleSms('x'.repeat(HOECHSTENS - new TextEncoder().encode(alsSms('')).length));
  assert.equal(groessen(laengster.kaestchen).gross, 80);
});

test('nie abschneiden: Zu lange Texte werden abgelehnt', () => {
  const luft = HOECHSTENS - new TextEncoder().encode(alsSms('')).length;
  assert.equal(zuLang('x'.repeat(luft)), 0);
  assert.equal(zuLang('x'.repeat(luft + 7)), 7);
  assert.equal(erstelleSms('x'.repeat(luft)).bytes, HOECHSTENS);
  assert.throws(() => erstelleSms('x'.repeat(luft + 7)), /etwa 7 Zeichen/);
});

test('alle Vorlagen passen in eine SMS', () => {
  for (const [name, titel, text] of [...GERAET, ...ORT]) assert.equal(zuLang(alsText(titel, text)), 0, name);
});

test('mit Empfang die Blitzseite, ohne die SMS', () => {
  assert.deepEqual(waehle(anleitung, true), { art: 'blitz' });
  assert.deepEqual(waehle(anleitung, false), { art: 'sms' });
  assert.deepEqual(waehle('x'.repeat(2000), true), { art: 'blitz' });
  assert.match(waehle('x'.repeat(2000), false).fehler, /zu lang/);
});

test('was rechnet oder einen Ort zeigt, braucht die große Leseseite', () => {
  assert.deepEqual(waehle('Benzin = 5? Liter\nÖl = Benzin * 20 ml', true), { art: 'gross' });
  assert.deepEqual(waehle('Wartung = 15.05.2026 + 6 Monate', true), { art: 'gross' });
  assert.deepEqual(waehle('Treffpunkt: Ort NH3-T2B-SYX', true), { art: 'gross' });
  assert.match(waehle('Wartung = 15.05.2026 + 6 Monate', false).fehler, /rechnet/);
  assert.deepEqual(waehle('Öffnungszeiten = 9 - 17 Uhr', false), { art: 'sms' });
});

test('welche Aufkleber gedruckt werden: Kästchen nie unter 0,5 mm', () => {
  assert.deepEqual(groessen(41), { gross: 80, mittel: 50, klein: 33 });
  assert.deepEqual(groessen(61), { gross: 80, mittel: 50, klein: 34.5 });
  assert.deepEqual(groessen(73), { gross: 80, mittel: 50 });
  assert.deepEqual(groessen(93), { gross: 80 });
  assert.deepEqual(groessen(157), {});
});
