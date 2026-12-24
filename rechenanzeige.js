// Zeigt eine Rechenkapsel: Felder zum Ändern, Ergebnisse, Fristen und immer auch den Rechenweg.
import { gliedere } from './absaetze.js';
import { lies, zahl, alsFrist, alsWert, alsText, heute, VORLAGEN } from './rechnen.js';

const neu = (art, eigenschaften = {}, ...inhalt) => {
  const e = Object.assign(document.createElement(art), eigenschaften);
  e.append(...inhalt);
  return e;
};
let laufend = 0;

/**
 * Füllt ziel, wenn der Text rechnen kann, sonst bleibt ziel leer und versteckt.
 * Ergebnis: null oder { text() } mit dem ausgerechneten Text zum Vorlesen und Kopieren.
 * schreibt: Vorschau beim Schreiben, sie nennt auch Zeilen mit Fehlern.
 */
export function zeigeRechnung(ziel, text, schreibt = false) {
  const eingaben = new Map();
  const felder = lies(text, eingaben);
  ziel.hidden = !felder.length;
  ziel.replaceChildren();
  if (!felder.length) return null;

  const ausgaben = new Map();
  const nr = ++laufend;
  function rechneNeu() {
    for (const f of lies(text, eingaben)) if (ausgaben.has(f.zeile)) ausgaben.get(f.zeile).textContent = alsWert(f);
  }

  function feldzeile(f) {
    const id = `rechnen-${nr}-${f.zeile}`;
    if (f.art === 'fehler') return neu('p', { className: 'rechenfehler', textContent: `Zeile ${f.zeile + 1}, ${f.name}: ${f.grund}.` });
    if (f.art === 'eingabe') {
      const eingabe = neu('input', { id, type: 'text', inputMode: 'decimal', autocomplete: 'off', value: schoenGenau(f.wert) });
      const meldung = neu('p', { className: 'rechenfehler', id: `${id}-meldung` });
      meldung.setAttribute('aria-live', 'polite');
      eingabe.setAttribute('aria-describedby', meldung.id);
      eingabe.addEventListener('input', () => {
        const w = zahl(eingabe.value);
        eingaben.set(f.name.toLowerCase(), w);
        meldung.textContent = Number.isNaN(w) ? 'Bitte eine Zahl eingeben, zum Beispiel 3,5' : '';
        rechneNeu();
      });
      return neu('div', { className: 'rechenzeile' }, neu('label', { htmlFor: id, textContent: f.name }), neu('span', { className: 'rechenwert' }, eingabe, ` ${f.einheit}`), meldung);
    }
    const wert = neu('output', { className: 'rechenwert', textContent: f.art === 'frist' ? alsFrist(f) : alsWert(f) });
    if (f.art === 'frist') wert.classList.add(f.tage < 0 ? 'ueberfaellig' : 'offen');
    else ausgaben.set(f.zeile, wert);
    const zeile = neu('div', { className: 'rechenzeile' }, neu('span', { textContent: f.name }), wert);
    if (f.weg && !/^-?[\d.,]+$/.test(f.weg)) zeile.append(neu('small', { textContent: `= ${f.weg.replaceAll('*', '×')}` }));
    return zeile;
  }

  if (schreibt) {
    ziel.append(neu('h2', { textContent: 'So rechnet deine Kapsel' }), ...felder.map(feldzeile));
  } else {
    const je = new Map(felder.filter((f) => f.art !== 'fehler').map((f) => [f.zeile, f]));
    let absatz = [];
    const schliesse = () => {
      if (absatz.join('').trim()) ziel.append(neu('div', { className: 'rechentext' }, ...gliedere(absatz.join('\n'), (art, ...inhalt) => neu(art, {}, ...inhalt), !ziel.childElementCount)));
      absatz = [];
    };
    text.split(/\r\n|\r|\n/).forEach((z, i) => {
      if (!je.has(i)) { absatz.push(z); return; }
      schliesse();
      ziel.append(feldzeile(je.get(i)));
    });
    schliesse();
  }
  ziel.append(neu('p', { className: 'rechenhinweis', textContent: schreibt
    ? 'Rechne jede Formel einmal von Hand nach. Nicht für Medikamente verwenden.'
    : 'Gerechnet wird nach den Formeln aus dem QR-Code. Prüf das Ergebnis, bevor etwas schiefgehen kann. Nicht für Medikamente verwenden.' }));
  return { text: () => alsText(text, eingaben) };
}

const schoenGenau = (x) => String(x).replace('.', ',');

/** Knöpfe mit fertigen Vorlagen. waehle(text) bekommt den Text, das heutige Datum ist schon eingesetzt. */
export function zeigeVorlagen(ziel, waehle) {
  const datum = new Date(heute()).toLocaleDateString('de-DE', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' });
  ziel.replaceChildren(...VORLAGEN.map(([name, text]) => neu('button', { type: 'button', textContent: name, onclick: () => waehle(text.replaceAll('{heute}', datum)) })));
}
