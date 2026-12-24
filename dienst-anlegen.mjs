// Trägt die Prüfsummen aller Dateien der Seite in dienst.js ein.
// Nach jeder Änderung an der Seite ausführen: node dienst-anlegen.mjs (vorher node blitz-anlegen.mjs, wenn die Blitzseite betroffen ist)
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const NAMEN = ['', 'stil.css', 'tafel.css', 'symbol.svg', 'seite.js', 'tafel.js', 'tafelseite.js', 'aufkleber.css', 'aufkleber.js', 'aufkleberseite.js', 'funde.js', 'helfer.js', 'absaetze.js', 'stimme.js', 'rechnen.css', 'rechnen.js', 'rechenanzeige.js', 'standort.js', 'bausteine.js', 'bausteine/patzercode.js', 'bausteine/ortscode.js', 'bausteine/kontopruefung.js', 'bausteine/bankliste.js', 'bausteine/ibanretter.js', 'bausteine/physikveto.js', 'bausteine/befundcode.js', 'arbeiter.js', 'code.js', 'link.js', 'basis43.js', 'qr.js', 'kapsel.js', 'vorwissen.txt', 'blitz/starttext.txt', 'l/', 'sms.js', 'wahl.js', 'vorlagen.js', 'schrift/lexend.woff2', 'schrift/source-sans-3.woff2'];
const ENDE = '// --- Ende der Liste ---\n';

const datei = (name) => new URL(/^$|\/$/.test(name) ? `${name}index.html` : name, import.meta.url);
const summe = (inhalt) => createHash('sha256').update(inhalt).digest('hex');

export function kopf() {
  const liste = NAMEN.map((name) => `  '${name}': '${summe(readFileSync(datei(name)))}',\n`).join('');
  return `// Hält die Seite auf dem Gerät bereit, damit sie auch ohne Netz läuft.
// Diese Liste schreibt dienst-anlegen.mjs. Eine neue Liste ist eine neue Fassung der Seite.
const FASSUNG = '${summe(liste).slice(0, 12)}';
const DATEIEN = {
${liste}};
${ENDE}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ziel = new URL('dienst.js', import.meta.url);
  const alt = readFileSync(ziel, 'utf8');
  const neu = kopf() + alt.slice(alt.indexOf(ENDE) + ENDE.length);
  writeFileSync(ziel, neu);
  console.log(neu === alt ? 'dienst.js ist aktuell.' : 'dienst.js wurde aktualisiert.');
}
