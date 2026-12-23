// Vom Text zum QR-Code und vom Link zurück zum Text.
import { alsText, alsBytes } from './basis43.js';
import { qrCode, bytes, alnum } from './qr.js';

const FASSUNG = '1';       // steht vorn im Link: Format samt Vorwissen
const RAND = 4;            // vorgeschriebene helle Zone in Kästchen
const KAESTCHEN_MM = 0.5;  // Faustregel für Papier, lesbar aus Leseabstand
const HOECHSTENS = 23648;  // Datenbits im größten QR-Code, Version 40-L

/** seite ist die Adresse der Leseseite ohne '#'. */
export function erstelle(kapsel, text, seite) {
  const gepackt = kapsel.packe(text);
  const kopf = `${seite}#`;
  const daten = FASSUNG + alsText(gepackt);
  const platz = Math.floor((HOECHSTENS - 20 - 17 - 8 * kopf.length) / 5.5);
  if (daten.length > platz) {
    throw new Error(`Der Text passt nicht in einen QR-Code. Kürze ihn um etwa ${Math.ceil((1 - platz / daten.length) * 100)} %.`);
  }
  const qr = qrCode([bytes(kopf), alnum(daten)]);
  const breite = (qr.groesse + 2 * RAND) * KAESTCHEN_MM;
  return { link: kopf + daten, bytes: gepackt.length, kaestchen: qr.groesse, breite, svg: alsSvg(qr, breite) };
}

/** raute ist der Teil des Links ab '#'. */
export function lies(kapsel, raute) {
  if (raute[1] !== FASSUNG) throw new Error('Diese Kapsel braucht eine neuere Fassung der Leseseite. Lade die Seite neu.');
  let daten = raute.slice(2);
  try {
    if (daten.includes('%')) daten = decodeURIComponent(daten); // manche Apps schreiben Sonderzeichen um
  } catch {
    throw new Error('Die Kapsel ist beschädigt.');
  }
  return kapsel.entpacke(alsBytes(daten));
}

function alsSvg(qr, breite) {
  const felder = qr.groesse + 2 * RAND;
  let pfad = '';
  for (let y = 0; y < qr.groesse; y++) {
    for (let x = 0; x < qr.groesse; x++) {
      if (!qr.dunkel(x, y)) continue;
      const ab = x;
      while (x < qr.groesse && qr.dunkel(x, y)) x++;
      pfad += `M${ab + RAND} ${y + RAND}h${x - ab}v1h-${x - ab}z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${breite}mm" height="${breite}mm" viewBox="0 0 ${felder} ${felder}" shape-rendering="crispEdges">`
    + `<path fill="#fff" d="M0 0h${felder}v${felder}H0z"/><path d="${pfad}"/></svg>\n`;
}
