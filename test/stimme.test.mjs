// Start: node --test test/stimme.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deutsche, nurOnline, kurzname, abschnitte } from '../stimme.js';

const stimme = (name, voiceURI = name, lang = 'de-DE', localService = true) => ({ name, voiceURI, lang, localService });
const namen = (liste) => deutsche(liste).map((s) => s.name);

const APPLE_BLECH = ['Eddy', 'Flo', 'Großmutter', 'Großvater', 'Reed', 'Rocko', 'Sandy', 'Shelley']
  .map((n) => stimme(`${n} (Deutsch (Deutschland))`, `com.apple.eloquence.de-DE.${n}`));

test('iPhone: die blechernen Stimmen fallen weg, Anna bleibt', () => {
  const liste = [stimme('Samantha', 'com.apple.voice.compact.en-US.Samantha', 'en-US'), ...APPLE_BLECH, stimme('Anna', 'com.apple.voice.compact.de-DE.Anna')];
  assert.deepEqual(namen(liste), ['Anna']);
});

test('iPhone: die blechernen Stimmen werden auch ohne die Kennung erkannt', () => {
  assert.deepEqual(namen(APPLE_BLECH.map((s) => stimme(s.name))), []);
});

test('iPhone: heruntergeladene bessere Stimmen kommen zuerst, die kleinsten zuletzt', () => {
  const liste = [
    stimme('Martin', 'com.apple.voice.super-compact.de-DE.Martin'),
    stimme('Anna', 'com.apple.voice.compact.de-DE.Anna'),
    stimme('Markus (erweitert)', 'com.apple.voice.enhanced.de-DE.Markus'),
    stimme('Petra (Premium)', 'com.apple.voice.premium.de-DE.Petra'),
  ];
  assert.deepEqual(namen(liste), ['Petra (Premium)', 'Markus (erweitert)', 'Anna', 'Martin']);
});

test('doppelt gemeldete Stimmen erscheinen einmal, und zwar in der besseren Güte', () => {
  const gut = stimme('Anna', 'com.apple.voice.enhanced.de-DE.Anna');
  assert.deepEqual(deutsche([stimme('Anna', 'com.apple.voice.compact.de-DE.Anna'), gut]), [gut]);
});

test('Windows: Katja vor Hedda', () => {
  const liste = ['Hedda', 'Katja', 'Stefan'].map((n) => stimme(`Microsoft ${n} - German (Germany)`));
  assert.deepEqual(deutsche(liste).map(kurzname), ['Katja', 'Hedda', 'Stefan']);
});

test('Android: Sprache mit Unterstrich, andere Länder nur als Ersatz', () => {
  const de = stimme('Deutsch Deutschland', 'Deutsch Deutschland', 'de_DE');
  const at = stimme('Deutsch Österreich', 'Deutsch Österreich', 'de_AT');
  assert.deepEqual(deutsche([at, de]), [de]);
  assert.deepEqual(deutsche([at]), [at]);
});

test('Stimmen aus dem Internet werden nie benutzt, sonst verließe der Text das Gerät', () => {
  const online = stimme('Google Deutsch', 'Google Deutsch', 'de-DE', false);
  const lokal = stimme('Anna');
  assert.deepEqual(deutsche([online, lokal]), [lokal]);
  assert.equal(nurOnline([online, stimme('Samantha', 'x', 'en-US')]), true);
  assert.equal(nurOnline([online, lokal]), false);
  assert.equal(nurOnline([]), false, 'ohne Liste entscheidet das Gerät');
});

test('Kurznamen', () => {
  assert.equal(kurzname(stimme('Anna (Deutsch (Deutschland))')), 'Anna');
  assert.equal(kurzname(stimme('Petra (Premium)')), 'Petra (Premium)');
  assert.equal(kurzname(stimme('Deutsch Deutschland')), 'Deutsch Deutschland');
});

test('Abschnitte: kein Wort geht verloren', () => {
  const ohne = (t) => t.replace(/\s+/g, '');
  for (const n of ['heizung.txt', 'stromausfall.txt', 'fremd/bgb-573.txt', 'fremd/erlkoenig.txt']) {
    const text = readFileSync(new URL(n, import.meta.url), 'utf8');
    assert.equal(ohne(abschnitte(text).join('')), ohne(text), n);
  }
});

test('Abschnitte: Nummern und Abkürzungen reißen den Satz nicht auseinander', () => {
  for (const satz of ['1. Thermostat ganz aufdrehen.', 'Nimm z. B. einen Eimer.', 'Frag Dr. Müller in Nr. 5.', 'Der Druck soll 1,7 bar sein.']) {
    assert.deepEqual(abschnitte(satz), [satz]);
  }
});

test('Abschnitte: kurze Sätze bleiben zusammen, lange Absätze werden am Satzende geteilt', () => {
  assert.deepEqual(abschnitte('Titel\n\nErster Satz. Zweiter Satz!'), ['Titel', 'Erster Satz. Zweiter Satz!']);
  const absatz = Array.from({ length: 12 }, (_, i) => `Das ist der Satz mit der Nummer ${i + 100}.`).join(' ');
  const teile = abschnitte(absatz);
  assert.ok(teile.length > 1);
  for (const t of teile) assert.ok(t.endsWith('.') && t.length <= 200, t);
});

test('Abschnitte: Text ohne Satzende bleibt vorlesbar, leerer Text ergibt nichts', () => {
  assert.ok(abschnitte('wort '.repeat(2000)).every((t) => t.length <= 1000));
  assert.deepEqual(abschnitte(' \n\n '), []);
});
