// Legt pruefwerte.json einmalig an: node schritt2/pruefwerte-anlegen.mjs
// Vorhandene Werte werden nie überschrieben. Weichen sie ab, wären gedruckte Codes unlesbar;
// dann braucht es eine neue Formatversion und keine neuen Prüfwerte.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { Kapsel } from '../kapsel.js';
import { lernstand } from './pruefung.js';

const wurzel = new URL('../', import.meta.url);
const kapsel = new Kapsel(readFileSync(new URL('vorwissen.txt', wurzel)));
const dateien = ['test/heizung.txt', 'test/stromausfall.txt',
  ...readdirSync(new URL('test/fremd/', wurzel)).filter((n) => n.endsWith('.txt')).sort().map((n) => `test/fremd/${n}`)];
const eintraege = [
  ...dateien.map((name) => [{ name }, readFileSync(new URL(name, wurzel), 'utf8')]),
  ...Object.entries({ 'leerer Text': '', 'Emojis und Schriften': '🔋⚡👨‍👩‍👧‍👦 Größe 5 m² „süß“ 漢字 עברית\0\r\n', Wiederholung: 'Tür zu! '.repeat(400) })
    .map(([name, text]) => [{ name, text }, text]),
];
const werte = {
  lernstand: lernstand(kapsel),
  kapseln: eintraege.map(([kopf, text]) => ({ ...kopf, daten: Buffer.from(kapsel.packe(text)).toString('base64') })),
};
writeFileSync(new URL('pruefwerte.json', import.meta.url), JSON.stringify(werte, null, 1) + '\n', { flag: 'wx' });
console.log(`${werte.kapseln.length} Prüfwerte angelegt`);
