// Vom Text zum QR-Code und vom Link zurück zum Text.
import { alsText } from './basis43.js';
import { qrCode, bytes, alnum } from './qr.js';

export { lies } from './link.js';

const RAND = 4;            // vorgeschriebene helle Zone in Kästchen
export const KAESTCHEN_MM = 0.5;  // Faustregel für Papier, lesbar aus Leseabstand
const HOECHSTENS = 23648;  // Datenbits im größten QR-Code, Version 40-L

/** seite ist die Adresse der Leseseite ohne '#', fassung das Format samt Beispieltext: '1' mit vorwissen.txt, '2' mit blitz/starttext.txt. */
export function erstelle(kapsel, text, seite, fassung = '1') {
  const gepackt = kapsel.packe(text);
  const kopf = `${seite}#`;
  const daten = fassung + alsText(gepackt);
  const platz = Math.floor((HOECHSTENS - 20 - 17 - 8 * kopf.length) / 5.5);
  if (daten.length > platz) {
    throw new Error(`Der Text passt nicht in einen QR-Code. Kürze ihn um etwa ${Math.ceil((1 - platz / daten.length) * 100)} %.`);
  }
  const qr = qrCode([bytes(kopf), alnum(daten)]);
  const breite = (qr.groesse + 2 * RAND) * KAESTCHEN_MM;
  return { link: kopf + daten, bytes: gepackt.length, kaestchen: qr.groesse, breite, svg: alsSvg(qr, breite) };
}

export function alsSvg(qr, breite) {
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
