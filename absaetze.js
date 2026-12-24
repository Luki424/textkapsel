// Macht aus Text lesbare Absätze. Steckt auch in der Blitzseite, siehe blitz-anlegen.mjs.

/**
 * Die erste Zeile wird zur Überschrift, „1.“ und „-“ zu Punkten. Verändert wird am Text nichts.
 * neu(art, ...inhalt) baut ein Element und setzt den Inhalt immer als Text ein, nie als HTML.
 */
export function gliedere(text, neu, mitTitel = true) {
  const zeilen = text.trim().split(/\r\n|\r|\n/);
  const teile = mitTitel && zeilen[0].length <= 80 ? [neu('h1', zeilen.shift())] : [];
  let absatz = false;
  for (const zeile of zeilen) {
    if (!zeile.trim()) { absatz = true; continue; }
    const punkt = /^(\d{1,2}[.)]|[-–•*])\s+(.*)$/.exec(zeile);
    const e = punkt ? neu('p', neu('span', punkt[1]), neu('span', punkt[2])) : neu('p', zeile);
    e.className = `${punkt ? 'punkt' : ''}${absatz ? ' absatz' : ''}`;
    absatz = false;
    teile.push(e);
  }
  return teile;
}
