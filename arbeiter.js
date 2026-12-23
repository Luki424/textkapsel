// Rechnet im Hintergrund, damit die Seite auch auf langsamen Handys bedienbar bleibt.
import { Kapsel } from './kapsel.js';
import { erstelle, lies } from './code.js';

const kapsel = (async () => {
  const antwort = await fetch('vorwissen.txt');
  if (!antwort.ok) throw new Error();
  const vorwissen = new Uint8Array(await antwort.arrayBuffer());
  return new Kapsel(vorwissen, (anteil) => postMessage({ anteil }));
})();
kapsel.catch(() => {}); // wird unten bei jedem Auftrag gemeldet

addEventListener('message', async ({ data: { nr, text, seite, raute } }) => {
  let k;
  try {
    k = await kapsel;
  } catch {
    postMessage({ nr, fehler: 'Die Seite wurde nicht vollständig geladen. Prüfe die Verbindung und lade sie neu.' });
    return;
  }
  try {
    postMessage({ nr, ergebnis: raute === undefined ? erstelle(k, text, seite) : lies(k, raute) });
  } catch (fehler) {
    postMessage({ nr, fehler: fehler.message });
  }
});
