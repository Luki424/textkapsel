// Welcher Code passt zu Text und Ort? Die Frage auf der Seite heißt nur „Gibt es dort Handyempfang?“.
import { lies } from './rechnen.js';
import { braucht } from './bausteine.js';
import { zuLang } from './sms.js';

// Aufkleber auf dem Blatt: Kantenlänge des Codes samt weißem Rand in mm, von und bis. Der kleine darf für dichte Codes etwas wachsen.
const AUFKLEBER = { gross: [80, 80], mittel: [50, 50], klein: [33, 40] };
const KAESTCHEN_MM = 0.5; // kleiner ist auf Papier nicht geprüft
const FELDER_RAND = 8;

/**
 * empfang: true für „Ja, auch schwach“, false für „Nein oder unsicher“.
 * Ergebnis: { art } mit 'blitz' (kleine Leseseite l/), 'gross' (alte Leseseite, sie kann rechnen und Orte zeigen)
 * oder 'sms', sonst { fehler } mit einem Satz für die Seite.
 */
export function waehle(text, empfang) {
  const rechnet = lies(text).length > 0;
  if (empfang) return { art: rechnet || braucht(text).includes('bausteine/ortscode.js') ? 'gross' : 'blitz' };
  if (rechnet) return { fehler: 'Dieser Text rechnet oder zeigt Fristen. Das kann nur unsere Leseseite, und die braucht Empfang.' };
  const zuViel = zuLang(text);
  return zuViel ? { fehler: `Für einen Ort ohne Empfang ist der Text um etwa ${zuViel} Zeichen zu lang.` } : { art: 'sms' };
}

/** Codebreite in mm je Aufkleber, zum Beispiel { gross: 80, mittel: 50, klein: 33 }. Was zu fein würde, fehlt. */
export function groessen(kaestchen) {
  const mindestens = (kaestchen + FELDER_RAND) * KAESTCHEN_MM;
  return Object.fromEntries(Object.entries(AUFKLEBER).filter(([, [, bis]]) => mindestens <= bis).map(([name, [von]]) => [name, Math.max(von, mindestens)]));
}
