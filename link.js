// Liest den Teil des Links hinter dem '#'. Steckt auch in der Blitzseite, siehe blitz-anlegen.mjs.
import { alsBytes } from './basis43.js';

/** raute ist der Teil des Links ab '#'. Dahinter steht zuerst die Fassung: '1' mit vorwissen.txt, '2' mit blitz/starttext.txt. */
export function lies(kapsel, raute, fassung = '1') {
  if (raute[1] !== fassung) throw new Error('Diese Kapsel braucht eine neuere Fassung der Leseseite. Lade die Seite neu.');
  let daten = raute.slice(2);
  try {
    if (daten.includes('%')) daten = decodeURIComponent(daten); // manche Apps schreiben Sonderzeichen um
  } catch {
    throw new Error('Die Kapsel ist beschädigt.');
  }
  return kapsel.entpacke(alsBytes(daten));
}
