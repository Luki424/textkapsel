// Holt die Bausteine aus dem Projekt Patzercode, unverändert. Danach: node dienst-anlegen.mjs
// Start: node bausteine-holen.mjs [Ordner von patzercode, sonst ../patzercode]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATEIEN } from './bausteine.js';

const quelle = resolve(process.argv[2] ?? fileURLToPath(new URL('../patzercode', import.meta.url)));
const inhalte = DATEIEN.map((ziel) => [ziel, resolve(quelle, ziel.split('/').pop())]);
const fehlt = inhalte.filter(([, datei]) => !existsSync(datei));
if (fehlt.length) {
  console.error(`Nicht gefunden:\n${fehlt.map(([, datei]) => `  ${datei}`).join('\n')}\nEs wurde nichts geändert.`);
  process.exit(1);
}
let anders = 0;
for (const [ziel, datei] of inhalte) {
  const neu = readFileSync(datei, 'utf8').replace(/\r\n/g, '\n');
  const ort = new URL(ziel, import.meta.url);
  if (existsSync(ort) && readFileSync(ort, 'utf8') === neu) continue;
  writeFileSync(ort, neu);
  anders++;
  console.log(`neu: ${ziel}`);
}
console.log(anders ? 'Jetzt `node --test` und `node dienst-anlegen.mjs` ausführen.' : 'Alle Bausteine sind aktuell.');
