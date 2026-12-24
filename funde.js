// Karten für das, was bausteine.js im Text findet: Orte, IBANs und Technikangaben. Alles rechnet auf dem Gerät.
import { untersuche } from './bausteine.js';
import { neu, kopiere } from './helfer.js';

const HOECHSTENS_FUNDE = 20;
const laeufe = new WeakMap(); // je Ziel zählt nur die neueste Suche

/**
 * Zeigt die Funde in ziel an. feld und danach nur beim Schreiben: Dann lassen sich Vorschläge ins Feld übernehmen.
 * nurFehler: Was stimmt, wird nicht erwähnt.
 * Ergebnis: Zahl der Funde oder null, wenn es inzwischen einen neueren Text gibt.
 */
export async function zeigeFunde(ziel, text, { feld, danach, nurFehler = false } = {}) {
  const meine = (laeufe.get(ziel) ?? 0) + 1;
  laeufe.set(ziel, meine);
  let funde = [];
  let gescheitert = false;
  try { funde = await untersuche(text); } catch { gescheitert = true; }
  if (meine !== laeufe.get(ziel)) return null;
  if (nurFehler) funde = funde.filter((f) => f.stand === 'fehler');
  const inhalt = funde.slice(0, HOECHSTENS_FUNDE).map((f) => fundkarte(f, feld && ((ersatz) => ersetze(feld, f, ersatz, danach))));
  if (funde.length > HOECHSTENS_FUNDE) inhalt.push(neu('p', { textContent: `Weitere ${funde.length - HOECHSTENS_FUNDE} Stellen werden hier nicht gezeigt.` }));
  if (gescheitert) inhalt.push(neu('p', { textContent: 'Orte, IBANs und Technikangaben im Text konnten nicht geprüft werden. Lade die Seite neu.' }));
  if (funde.some((f) => f.art === 'iban')) {
    inhalt.push(neu('p', { className: 'klein', textContent: `Ob ein Konto dem richtigen Empfänger gehört, lässt sich hier nicht prüfen. Bankdaten: Quelle Deutsche Bundesbank, gültig bis ${ibanretter.bis.split('-').reverse().map(Number).join('.')}.` }));
  }
  if (!feld && funde.some((f) => f.art === 'ort')) {
    inhalt.push(neu('p', { className: 'klein', textContent: 'Beim Notruf 112 die Koordinaten nennen. Den Ortscode kennt die Leitstelle nicht.' }));
  }
  ziel.replaceChildren(...inhalt);
  ziel.hidden = !inhalt.length;
  return funde.length;
}

/** uebernimm(ersatz) gibt es nur beim Schreiben. */
function fundkarte(f, uebernimm) {
  const karte = neu('div', { className: `fund ${f.stand}` }, neu('h2', { textContent: f.titel }), ...f.saetze.map((s) => neu('p', { textContent: s })));
  if (f.ersatz.length > 1) karte.append(neu('p', { textContent: `${f.ersatz.length} Möglichkeiten, die wahrscheinlichste zuerst:` }));
  for (const { text, grund } of f.ersatz) {
    if (f.art === 'iban') karte.append(neu('p', {}, `${f.ersatz.length > 1 ? 'Möglich' : 'Vermutlich gemeint'}: `, neu('strong', { textContent: text })), neu('p', { textContent: `${grund}.` }));
    // Nie von selbst ersetzen: Nur wer die Vorlage hat, kann den Vorschlag bestätigen.
    if (uebernimm) karte.append(neu('button', { type: 'button', textContent: f.ersatz.length > 1 ? 'Diese übernehmen' : 'Im Text ersetzen', onclick: () => uebernimm(text) }));
  }
  if (f.ersatz.length) karte.append(neu('p', { textContent: uebernimm ? 'Vergleiche den Vorschlag vorher mit der Vorlage.' : f.art === 'iban' ? 'Frag beim Empfänger nach, bevor du überweist.' : 'Frag im Zweifel nach.' }));
  const werkzeug = neu('div', { className: 'knoepfe' });
  if (f.kopie && !uebernimm) {
    const knopf = neu('button', { type: 'button', textContent: f.art === 'iban' ? 'IBAN kopieren' : 'Koordinaten kopieren' });
    knopf.addEventListener('click', () => kopiere(f.kopie, knopf));
    werkzeug.append(knopf);
  }
  if (f.karte) werkzeug.append(neu('a', { href: f.karte, target: '_blank', rel: 'noopener', textContent: 'Auf der Karte ansehen' }));
  if (werkzeug.childElementCount) karte.append(werkzeug);
  return karte;
}

function ersetze(feld, f, ersatz, danach) {
  if (feld.value.slice(f.von, f.bis) !== f.roh) return; // der Text hat sich seit der Prüfung geändert
  feld.setRangeText(ersatz, f.von, f.bis, 'end');
  feld.focus();
  danach();
}
