// Rechnet im Hintergrund, damit die Seite auch auf langsamen Handys bedienbar bleibt.
import { Kapsel } from './kapsel.js';
import { erstelle, lies } from './code.js';

async function hole(antwort) {
  const r = await antwort;
  if (!r.ok) throw new Error();
  return new Uint8Array(await r.arrayBuffer());
}

/** Lernt erst beim ersten Bedarf und danach nie wieder. Klappt das Laden nicht, versucht es der nächste Auftrag noch einmal. */
function beiBedarf(lerne) {
  let kapsel = null;
  return () => {
    kapsel ??= lerne().catch((fehler) => { kapsel = null; throw fehler; });
    return kapsel;
  };
}
const gross = beiBedarf(async () => new Kapsel(await hole(fetch('vorwissen.txt')), (anteil) => postMessage({ anteil }))); // 300 kB
const klein = beiBedarf(async () => new Kapsel(await hole(fetch('blitz/starttext.txt')))); // 3 kB, für die Blitzseite

/** blitz: Link zur Blitzseite l/ statt zur großen Leseseite. */
addEventListener('message', async ({ data: { nr, text, seite, raute, blitz } }) => {
  let k;
  try {
    k = await (blitz ? klein : gross)();
  } catch {
    postMessage({ nr, fehler: 'Die Seite wurde nicht vollständig geladen. Prüfe die Verbindung und lade sie neu.' });
    return;
  }
  try {
    postMessage({ nr, ergebnis: raute !== undefined ? lies(k, raute) : blitz ? erstelle(k, text, new URL('l/', seite).href, '2') : erstelle(k, text, seite) });
  } catch (fehler) {
    postMessage({ nr, fehler: fehler.message });
  }
});
