// Prüft, ob diese Umgebung (Node oder Browser) genau die eingecheckten Bytes liefert.
import { Kapsel } from '../kapsel.js';

/** Kurzer Fingerabdruck aller gelernten Zähler und Gewichte. */
export function lernstand(kapsel) {
  let h = 0x811c9dc5 | 0;
  for (const feld of [kapsel.modell.zaehler, kapsel.modell.gewichte]) {
    for (let i = 0; i < feld.length; i++) {
      h = Math.imul(h ^ feld[i], 0x01000193);
      h ^= h >>> 15;
    }
  }
  return h | 0;
}

/** lade(pfad) liefert die Bytes einer Projektdatei, melde(text) zeigt den Fortschritt. */
export async function pruefe(lade, melde = async () => {}) {
  const lies = async (pfad) => new TextDecoder().decode(await lade(pfad));
  await melde('Lade die Texte …');
  const werte = JSON.parse(await lies('schritt2/pruefwerte.json'));
  const texte = await Promise.all(werte.kapseln.map((k) => k.text ?? lies(k.name)));
  const vorwissen = await lade('vorwissen.txt');

  await melde('Lerne das Vorwissen …');
  let start = performance.now();
  const kapsel = new Kapsel(vorwissen);
  const lernzeit = performance.now() - start;

  await melde('Vergleiche die Ergebnisse …');
  const fehler = [];
  if (lernstand(kapsel) !== werte.lernstand) fehler.push('Lernstand weicht ab');
  let packzeit = 0;
  let lesezeit = 0;
  werte.kapseln.forEach(({ name, daten }, i) => {
    const soll = Uint8Array.from(atob(daten), (z) => z.charCodeAt(0));
    start = performance.now();
    const ist = kapsel.packe(texte[i]);
    packzeit += performance.now() - start;
    if (ist.length !== soll.length || ist.some((byte, n) => byte !== soll[n])) fehler.push(`${name}: anders gepackt`);
    start = performance.now();
    try {
      if (kapsel.entpacke(soll) !== texte[i]) fehler.push(`${name}: anders gelesen`);
    } catch {
      fehler.push(`${name}: nicht lesbar`);
    }
    lesezeit += performance.now() - start;
  });
  const anzahl = texte.length;
  return { fehler, anzahl, lernzeit, packzeit: packzeit / anzahl, lesezeit: lesezeit / anzahl };
}
