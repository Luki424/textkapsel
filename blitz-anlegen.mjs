// Baut die Blitzseite: eine einzige kleine Datei zum Lesen (l/index.html) und ihren Dienst (l/dienst.js).
// Nach jeder Änderung an blitz/, kapsel.js, basis43.js, link.js, stimme.js oder absaetze.js ausführen:
//   node blitz-anlegen.mjs, danach node dienst-anlegen.mjs
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const lies = (pfad) => readFileSync(new URL(pfad, import.meta.url), 'utf8');
const summe = (inhalt, art) => createHash('sha256').update(inhalt).digest(art);
const setze = (vorlage, werte) => Object.entries(werte).reduce((s, [name, wert]) => s.replace(`{{${name}}}`, () => wert), vorlage);

/** Wirft Kommentare, Einrückung und import/export weg. Hinter Code ist „ // “ nur ein Kommentar, wenn davor alle Anführungszeichen geschlossen sind. */
function entkerne(quelle) {
  const ohneHinweis = (zeile) => {
    const stelle = zeile.lastIndexOf(' // ');
    return stelle >= 0 && (zeile.slice(0, stelle).match(/['"`]/g) ?? []).length % 2 === 0 ? zeile.slice(0, stelle) : zeile;
  };
  return quelle.replace(/^\s*\/\*\*[\s\S]*?\*\/$/gm, '').split('\n')
    .map((z) => ohneHinweis(z.trim()).trimEnd())
    .filter((z) => z && !z.startsWith('//') && !/^import .* from '.*';$/.test(z))
    .map((z) => z.replace(/^export /, '')).join('\n');
}

export function baue() {
  const starttext = `const STARTTEXT = ${JSON.stringify(lies('blitz/starttext.txt'))};`;
  const skript = `\n'use strict';\n${[...['kapsel.js', 'basis43.js', 'link.js', 'stimme.js', 'absaetze.js'].map((n) => entkerne(lies(n))), starttext, entkerne(lies('blitz/lesen.js'))].join('\n')}\n`;
  const stil = lies('blitz/stil.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '\n');
  const anmelden = entkerne(lies('blitz/anmelden.js'));
  if (/<\/script|<!--/i.test(anmelden + skript)) throw new Error('Das Skript darf sein eigenes Ende nicht enthalten');
  const seite = setze(lies('blitz/seite.html'), {
    ANMELDESUMME: `sha256-${summe(anmelden, 'base64')}`, ANMELDEN: anmelden,
    SKRIPTSUMME: `sha256-${summe(skript, 'base64')}`, STILSUMME: `sha256-${summe(stil, 'base64')}`, STIL: stil, SKRIPT: skript,
  });
  return { 'l/index.html': seite, 'l/dienst.js': setze(lies('blitz/dienst.js'), { SEITENSUMME: summe(seite, 'hex') }) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(new URL('l/', import.meta.url), { recursive: true });
  for (const [name, inhalt] of Object.entries(baue())) {
    writeFileSync(new URL(name, import.meta.url), inhalt);
    console.log(`${name}: ${inhalt.length} Zeichen, gepackt ${gzipSync(inhalt, { level: 9 }).length} Bytes`);
  }
}
