// Testlinks für Schritt 0: exakt so lang wie verlangt und auf beiden Seiten berechenbar.
// Dadurch erkennt die Zielseite selbst, ob und an welcher Stelle ein Link beschädigt wurde.

export const LAENGEN = [500, 900, 1500, 3000];

// Basis 43 aus CLAUDE.md: im Link erlaubt und im QR-Code alphanumerisch.
export const ZEICHEN = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ$*+-./:';

/** Teil hinter dem '#': Formatversion 1, vierstellige Soll-Länge, dann Pseudozufall. */
export function daten(soll, basis) {
  const anzahl = soll - basis.length - 1;
  let text = '1' + String(soll).padStart(4, '0');
  let z = soll;
  while (text.length < anzahl) {
    z = (Math.imul(z, 1103515245) + 12345) >>> 0;
    // Das letzte Zeichen ist nie ein Satzzeichen, weil Apps das am Linkende abschneiden.
    const auswahl = text.length === anzahl - 1 ? 36 : 43;
    text += ZEICHEN[(z >>> 16) % auswahl];
  }
  return text;
}

export function link(soll, basis) {
  return `${basis}#${daten(soll, basis)}`;
}

/** status: ok | abgeschnitten | veraendert | fehlt. heil = Zeichen, die unversehrt ankamen. */
export function beurteile(adresse) {
  const raute = adresse.indexOf('#');
  const basis = raute < 0 ? adresse : adresse.slice(0, raute);
  const ist = raute < 0 ? '' : adresse.slice(raute + 1);
  const kopf = /^1(\d{4})/.exec(ist);
  const soll = kopf ? Number(kopf[1]) : 0;
  if (!LAENGEN.includes(soll)) {
    return { status: 'fehlt', soll: null, laenge: adresse.length, heil: basis.length };
  }
  const erwartet = daten(soll, basis);
  let gleich = 0;
  while (gleich < ist.length && gleich < erwartet.length && ist[gleich] === erwartet[gleich]) gleich++;
  let status = 'veraendert';
  if (ist === erwartet) status = 'ok';
  else if (gleich === ist.length) status = 'abgeschnitten';
  return { status, soll, laenge: adresse.length, heil: basis.length + 1 + gleich };
}
