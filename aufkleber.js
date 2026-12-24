// Regeln für die Aufkleber: Was fehlt noch, welcher Code gehört zum Text, und was passt auf das Blatt?
// Die Bedienung steht in aufkleberseite.js.
import { waehle, groessen } from './wahl.js';
import { erstelleSms } from './sms.js';
import { alsText } from './vorlagen.js';

export const TITEL_HOECHSTENS = 60; // längere Überschriften passen nicht in Entwurfsgröße auf einen Aufkleber
const PASST_ETWA = 5000;            // so viele Zeichen gingen bei gewöhnlichem Text immer auf den großen Aufkleber
const KAESTCHEN_HOECHSTENS = 152;   // der große Aufkleber: 80 mm, 0,5 mm je Kästchen, 8 Kästchen Rand
const NAMEN = { gross: 'großen', mittel: 'mittleren', klein: 'kleinen' };

const zahl = (n) => n.toLocaleString('de-DE');
const zeichen = (text) => Array.from(text).length;

/** Was dem Aufkleber noch im Weg steht: [{ feld, satz, leer? }], das erste zuerst. Bei leer fehlt nur noch etwas. */
export function pruefe({ titel, text, empfang }) {
  const fehler = [];
  const zuViel = zeichen(titel.trim()) - TITEL_HOECHSTENS;
  if (!titel.trim()) fehler.push({ feld: 'titel', satz: 'Die Überschrift fehlt noch.', leer: true });
  else if (zuViel > 0) fehler.push({ feld: 'titel', satz: `Für den Aufkleber ist die Überschrift um ${zuViel} Zeichen zu lang.` });
  if (!text.trim()) fehler.push({ feld: 'text', satz: 'Der Text fehlt noch.', leer: true });
  else {
    const { fehler: satz } = waehle(alsText(titel, text), empfang);
    if (satz) fehler.push({ feld: 'text', satz });
  }
  return fehler;
}

/** Hat jemand die Vorlage verändert? Nur dann ginge beim Wechsel der Vorlage etwas verloren. */
export const istEigenes = ({ titel, text }, [, vorlagentitel, vorlagentext]) => (
  Boolean(titel.trim() || text.trim()) && (titel !== vorlagentitel || text !== vorlagentext));

/**
 * Erzeugt Codes. Einer zählt nur, solange sein Text der neueste ist, sonst könnte ein alter Code auf das Papier kommen.
 * beauftrage kommt aus seite.js, seite ist die Adresse der Leseseite.
 */
export function codewerk(beauftrage, seite) {
  let lauf = 0;

  async function baue(text, empfang) {
    const { art, fehler } = waehle(text, empfang);
    if (fehler) return { fehler };
    if (art === 'sms') return { art, ...erstelleSms(text) };
    const antwort = await new Promise((fertig) => { beauftrage({ text, seite, ...(art === 'blitz' ? { blitz: true } : {}) }, fertig); });
    return antwort.fehler ? { fehler: antwort.fehler } : { art, ...antwort.ergebnis };
  }

  function erklaere(fehler, text) {
    if (!/passt nicht|zu lang/.test(fehler) || /ohne Empfang/.test(fehler)) return fehler;
    return `Der Text ist zu lang für einen Aufkleber: ${zahl(zeichen(text))} Zeichen, etwa ${zahl(PASST_ETWA)} passen hinein.`;
  }

  return {
    /** Der Text hat sich geändert: Was noch entsteht, zählt nicht mehr. */
    verwirf() { lauf++; },
    /** Ergebnis: { art, text, svg, kaestchen, groessen, link? }, { fehler } oder null, wenn der Text inzwischen ein anderer ist. */
    async erzeuge(text, empfang) {
      const meiner = ++lauf;
      const code = await baue(text, empfang);
      if (meiner !== lauf) return null;
      if (code.fehler) return { fehler: erklaere(code.fehler, text) };
      const passend = groessen(code.kaestchen);
      if (Object.keys(passend).length) return { ...code, text, groessen: passend };
      // Der Platz im Code wächst mit der Fläche. Fünf Prozent Reserve, weil sich nicht jede Stelle gleich gut packen lässt.
      const zuViel = Math.ceil(zeichen(text) * (1 - 0.95 * (KAESTCHEN_HOECHSTENS / code.kaestchen) ** 2) / 10) * 10;
      return { fehler: `Der Text ist zu lang für einen Aufkleber. Kürze ihn um etwa ${zahl(zuViel)} Zeichen.` };
    },
  };
}

/** Welche Aufkleber zusammen auf ein Blatt sollen, das Beste zuerst. Die mittlere Größe ist am ehesten entbehrlich. */
export const reihenfolge = (passend) => [['gross', 'mittel', 'klein'], ['gross', 'klein'], ['gross', 'mittel'], ['mittel', 'klein'], ['gross'], ['mittel'], ['klein']]
  .filter((namen) => namen.every((n) => n in passend));

/** passend: Größen, für die der Code grob genug ist. gezeigt: was davon auf dem Blatt steht. */
export function blattsaetze(passend, gezeigt, art) {
  const probe = art === 'sms' ? 'einmal zur Probe, am besten im Flugmodus.' : 'einmal zur Probe.';
  const saetze = [gezeigt.length > 1
    ? `Auf dem Blatt sind ${gezeigt.length === 3 ? 'drei' : 'zwei'} Größen. Schneide eine aus und scanne sie ${probe}`
    : `Auf dem Blatt ist ein Aufkleber. Schneide ihn aus und scanne ihn ${probe}`];
  const fehlen = (namen, was) => { if (namen.length) saetze.push(`Für ${namen.map((n) => `den ${NAMEN[n]}`).join(' und ')} Aufkleber ist ${was} zu lang.`); };
  const alle = Object.keys(NAMEN);
  fehlen(alle.filter((n) => !(n in passend)), 'der Text');
  fehlen(alle.filter((n) => n in passend && !gezeigt.includes(n)), 'die Überschrift');
  return saetze;
}

export function dateiname(text) {
  const name = text.trim().split('\n')[0].slice(0, 40).toLowerCase()
    .replace(/[äöüß]/g, (z) => ({ ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' })[z]).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `textkapsel${name && `-${name}`}.svg`;
}
