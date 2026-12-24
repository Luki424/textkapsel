// Code für Orte ohne Empfang: Die Handykamera öffnet eine vorbereitete SMS, in der die ganze Anleitung steht.
// Das versteht jedes Handy selbst, ohne Netz und ohne diese Seite. Gesendet wird nichts.
import { qrCode, bytes } from './qr.js';
import { alsSvg, KAESTCHEN_MM } from './code.js';

const RAND = 4;
const SCHLUSS = 'Nur lesen, nicht senden.';
/** Bytes samt Vorspann und Schlusssatz. Im Handytest vom 24.12.2026 kamen 645, 977 und 1.304 Bytes vollständig an. Längere sind nicht getestet. */
export const HOECHSTENS = 1304;

/** Was in der SMS steht. Der Schlusssatz steht unten, wo die Schreibmarke blinkt. */
export const nachricht = (text) => `${text.trim().replace(/\r\n|\r/g, '\n')}\n\n${SCHLUSS}`;

/** Aufbau wie im Handytest. Die 0000 ist keine echte Nummer. */
export const alsSms = (text) => `SMSTO:0000:${nachricht(text)}`;

const laenge = (s) => new TextEncoder().encode(s).length;

/** Um so viele Bytes ist der Text zu lang, sonst 0. Umlaute zählen doppelt. */
export const zuLang = (text) => Math.max(0, laenge(alsSms(text)) - HOECHSTENS);

/** Ergebnis wie bei erstelle() in code.js, nur ohne Link. */
export function erstelleSms(text) {
  const zuViel = zuLang(text);
  if (zuViel) throw new Error(`Für einen Ort ohne Empfang ist der Text zu lang. Kürze ihn um etwa ${zuViel} Zeichen.`);
  const inhalt = alsSms(text);
  const qr = qrCode([bytes(inhalt)]);
  const breite = (qr.groesse + 2 * RAND) * KAESTCHEN_MM;
  return { bytes: laenge(inhalt), kaestchen: qr.groesse, breite, svg: alsSvg(qr, breite) };
}
