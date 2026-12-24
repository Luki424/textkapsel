// Misst den eigenen Standort und setzt ihn als Ortscode in den Text. Der Standort landet nur dort.

export const GRENZE_M = 50;      // gröber gemessen gehört kein Ort auf einen Aushang
const ZIEL_M = 8;                // genauer muss es nicht werden, ein Feld ist etwa 27 × 20 m groß
const NACHMESSEN = 12000;        // so lange nach dem ersten Treffer noch auf Besseres warten
const GEDULD = 60000;

/**
 * Misst, bis es genau genug ist. zwischenstand(genau) meldet Fortschritt.
 * Ergebnis: { versprechen, abbrechen }. Das Versprechen liefert { breite, laenge, genau } oder null nach dem Abbrechen.
 */
export function miss(geo, zwischenstand = () => {}) {
  let abbrechen;
  const versprechen = new Promise((fertig, fehler) => {
    let best = null;
    let vorbei = false;
    let wache;
    let uhr;
    const ende = (tue) => {
      if (vorbei) return;
      vorbei = true;
      clearTimeout(uhr);
      if (wache !== undefined) geo.clearWatch(wache);
      tue();
    };
    const schluss = () => ende(() => (best ? fertig(best) : fehler(new Error('Kein Signal gefunden. Schalte den Standort am Gerät ein, geh möglichst ins Freie und versuch es noch einmal.'))));
    abbrechen = () => ende(() => fertig(null));
    uhr = setTimeout(schluss, GEDULD);
    wache = geo.watchPosition(({ coords: c }) => {
      if (vorbei) return;
      if (!best) {
        clearTimeout(uhr);
        uhr = setTimeout(schluss, NACHMESSEN);
      }
      if (!best || c.accuracy <= best.genau) best = { breite: c.latitude, laenge: c.longitude, genau: c.accuracy };
      zwischenstand(best.genau);
      if (best.genau <= ZIEL_M) schluss();
    }, ({ code }) => {
      if (code === 1) ende(() => fehler(new Error('Der Standort ist für diese Seite gesperrt. Erlaube ihn in den Einstellungen des Browsers und versuch es noch einmal.')));
      else if (!best) schluss();
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: GEDULD });
    if (vorbei) geo.clearWatch(wache); // manche Browser melden sofort
  });
  return { versprechen, abbrechen };
}

/** Macht aus der Messung einen Ortscode oder erklärt, warum das nicht geht. */
export function alsCode({ breite, laenge, genau }, ortscode) {
  if (genau > GRENZE_M) {
    throw new Error(`Nur auf ±${Math.ceil(genau).toLocaleString('de-DE')} m gemessen, das ist zu ungenau für einen Aushang. Miss im Freien mit dem Handy.`);
  }
  try {
    return ortscode.encode(breite, laenge);
  } catch {
    throw new Error('Der Ortscode gilt nur für Deutschland und den Rand der Nachbarländer.');
  }
}

/** Setzt den Ort an der Schreibmarke in eine eigene Zeile. Ergebnis: neuer Text und neue Schreibmarke. */
export function setzeEin(text, stelle, code) {
  const vor = text.slice(0, stelle);
  const nach = text.slice(stelle);
  const ort = `${vor && !vor.endsWith('\n') ? '\n' : ''}Ort ${code}`;
  return { text: vor + ort + (nach && !nach.startsWith('\n') ? '\n' : '') + nach, stelle: vor.length + ort.length };
}
