// Notfalltafel: prüft die Angaben und macht daraus den Text für den QR-Code. Die Bedienung steht in tafelseite.js.
import { lies } from './rechnen.js';

const CODE_MM = 60;            // Breite des QR-Codes samt hellem Rand
const CODE_HOECHSTENS_MM = 65; // mehr Platz hat das Blatt neben den Fundstellen nicht
const KAESTCHEN_MM = 0.5;      // kleiner gedruckt wird der Code unzuverlässig
const RAND = 4;                // helle Zone in Kästchen, wie in code.js

const einzeilig = (text) => text.replace(/\s+/g, ' ').trim();
const grad = (zahl) => zahl.toLocaleString('de-DE', { minimumFractionDigits: 5, maximumFractionDigits: 5 });

/** '2026-12-24' wird zu '24.12.2026'. */
export const alsDatum = (iso) => iso.split('-').reverse().map(Number).join('.');

// Diese Zeile rechnet die Leseseite aus. So meldet eine alte Tafel beim Scannen selbst, dass sie überfällig ist.
const pruefzeile = (geprueft) => `Nächste Prüfung = ${geprueft.split('-').reverse().join('.')} + 12 Monate`;

/** Dasselbe Datum für das Papier, vom selben Rechenweg wie auf der Leseseite. */
export const naechstePruefung = (geprueft) => alsDatum(new Date(lies(pruefzeile(geprueft))[0].datum).toISOString().slice(0, 10));

/**
 * stand: 'leer', 'gut', 'bestaetigen' (repariert, nur ein Vorschlag) oder 'fehler'.
 * Außer bei 'leer' und 'fehler' stehen dabei: code, nord, ost und karte.
 */
export function pruefeOrt(text, ortscode) {
  const roh = einzeilig(text).replace(/^(?:Ortscode|Ort|Standort|Treffpunkt)(?:\s*:\s*|\s+)/i, '');
  if (!roh) return { stand: 'leer', satz: 'Der Ortscode fehlt.' };
  const r = ortscode.decode(roh);
  if (r.status === 'unklar') return { stand: 'fehler', satz: `Diesen Ortscode kann ich nicht lesen: ${r.grund}. Er hat neun Zeichen, zum Beispiel NH3-T2B-SYX.` };
  const ort = {
    code: r.code, nord: `${grad(r.breite)} Nord`, ost: `${grad(r.laenge)} Ost`,
    karte: `https://www.openstreetmap.org/?mlat=${r.breite}&mlon=${r.laenge}#map=17/${r.breite}/${r.laenge}`,
  };
  if (r.status === 'ok') return { ...ort, stand: 'gut', satz: `${ort.nord}, ${ort.ost}` };
  return { ...ort, stand: 'bestaetigen', satz: `Im Ortscode steckt ein Tippfehler (${r.grund}). Vermutlich gemeint: ${r.code}. Das musst du erst bestätigen.` };
}

/** Ein Schritt je Zeile. Eigene Nummern fallen nur weg, wenn sie durchgezählt sind: „1. Stock links“ bleibt stehen. */
function schritte(text) {
  const zeilen = text.split(/\r\n|\r|\n/).map(einzeilig).filter(Boolean);
  const nummer = /^(\d+)[.)]\s+(?=\S)/;
  const gezaehlt = zeilen.length > 1 && zeilen.every((z, i) => Number(nummer.exec(z)?.[1]) === i + 1);
  return gezaehlt ? zeilen.map((z) => z.replace(nummer, '')) : zeilen;
}

/**
 * eingaben: { name, ortscode, anfahrt, funde: [{ was, wo }], langtext, geprueft }, alles so, wie es im Formular steht.
 * Ergebnis: { fehler: [{ feld, satz, zeile? }], ort, angaben }. Gedruckt werden darf nur ohne Fehler.
 */
export function pruefeTafel(eingaben, ortscode, heute) {
  const fehler = [];
  const melde = (feld, satz, zeile) => fehler.push({ feld, satz, ...(zeile === undefined ? {} : { zeile }) });

  const name = einzeilig(eingaben.name);
  if (!name) melde('name', 'Der Name des Ortes fehlt.');

  const ort = pruefeOrt(eingaben.ortscode, ortscode);
  if (ort.stand !== 'gut') melde('ortscode', ort.satz);

  const anfahrt = schritte(eingaben.anfahrt);
  if (!anfahrt.length) melde('anfahrt', 'Die Anfahrt fehlt, mindestens ein Schritt.');

  const zeilen = eingaben.funde.map(({ was, wo }) => ({ was: einzeilig(was), wo: einzeilig(wo) }));
  zeilen.forEach(({ was, wo }, i) => {
    if (was && !wo) melde('wo', `Bei „${was}“ fehlt die Stelle.`, i);
    if (wo && !was) melde('was', `Bei „${wo}“ fehlt die Bezeichnung.`, i);
  });

  const geprueft = eingaben.geprueft.trim();
  if (!geprueft) melde('geprueft', 'Das Datum bei „Geprüft am“ fehlt.');
  else if (!/^20\d\d-\d\d-\d\d$/.test(geprueft) || Number.isNaN(Date.parse(geprueft))) melde('geprueft', 'Das Datum bei „Geprüft am“ stimmt nicht.');
  else if (geprueft > heute) melde('geprueft', 'Das Datum bei „Geprüft am“ liegt in der Zukunft.');

  return {
    fehler, ort,
    angaben: {
      name, anfahrt, geprueft,
      ort: ort.stand === 'gut' ? ort : null,
      funde: zeilen.filter(({ was, wo }) => was && wo),
      langtext: eingaben.langtext.replace(/^(?:[^\S\n]*\n)+/, '').trimEnd(),
    },
  };
}

/** Der Text im QR-Code: alles, was auf dem Blatt steht, und der Langtext. Nur mit fehlerfreien Angaben aufrufen. */
export function kapselText({ name, ort, anfahrt, funde, langtext, geprueft }) {
  return [
    `Notfalltafel ${name}`,
    `Notruf 112. Diesen Ort nennen:\n${name}\n${ort.nord}\n${ort.ost}\nOrt ${ort.code}`,
    `So finden uns die Retter\n${anfahrt.map((schritt, i) => `${i + 1}. ${schritt}`).join('\n')}`,
    funde.length && `Das findest du hier\n${funde.map(({ was, wo }) => `${was}: ${wo}`).join('\n')}`,
    `Geprüft am ${alsDatum(geprueft)}. Kein amtlicher Rettungspunkt.\n${pruefzeile(geprueft)}`,
    langtext,
  ].filter(Boolean).join('\n\n');
}

/** Breite auf dem Papier in mm. zuViel: um etwa so viele Zeichen muss der Text kürzer werden, sonst 0. */
export function codeBreite(kaestchen, zeichen) {
  const mm = Math.max(CODE_MM, (kaestchen + 2 * RAND) * KAESTCHEN_MM);
  if (mm <= CODE_HOECHSTENS_MM) return { mm, zuViel: 0 };
  // Der Platz im Code wächst mit der Fläche. Fünf Prozent Reserve, weil sich nicht jede Stelle gleich gut packen lässt.
  const erlaubt = CODE_HOECHSTENS_MM / KAESTCHEN_MM - 2 * RAND;
  return { mm, zuViel: Math.ceil(zeichen * (1 - 0.95 * (erlaubt / kaestchen) ** 2) / 10) * 10 };
}
