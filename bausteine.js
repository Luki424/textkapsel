// Erkennt im Text die Bausteine aus dem Projekt Patzercode: IBANs, Ortscodes, Befundcodes und Angaben zu Akkus, Lampen und Solarmodulen.
// Gerechnet wird nur auf dem Gerät. Die Dateien in bausteine/ sind unveränderte Kopien, siehe bausteine/HERKUNFT.md.

/** Reihenfolge ist wichtig: Spätere Dateien brauchen frühere. */
export const DATEIEN = ['patzercode', 'ortscode', 'kontopruefung', 'bankliste', 'ibanretter', 'physikveto', 'befundcode'].map((n) => `bausteine/${n}.js`);

const CODE = '([0-9A-Za-z?]{2,4}[-–][0-9A-Za-z?]{2,4}[-–][0-9A-Za-z?]{2,4})(?![-–]?[0-9A-Za-zÄÖÜäöüß])';
const VORN = '(?<![0-9A-Za-zÄÖÜäöüß])';
// Jeder Befundcode ist auch ein gültiger Ortscode. Deshalb zählt nur, was mit Namen dasteht.
const ORT = new RegExp(`${VORN}(?:Ort|Ortscode|Standort|Treffpunkt)[ \\t]*:?[ \\t]*${CODE}`, 'g');
const BEFUND = new RegExp(`${VORN}(?:Befund|Befundcode)[ \\t]*:?[ \\t]*${CODE}`, 'g');
const IBAN = /\bDE[ \u00a0.-]?[0-9?]/i;
const EINHEIT = /\d\s*(?:mAh|Ah|Wh|kWh|Lumen|lm|Watt|W)(?![A-Za-zÄÖÜäöüß])/i;
// Nur wo von solchen Geräten die Rede ist. Sonst hielte die Prüfung einen Stromverbrauch für einen Akku.
const GERAET = /akku|batterie|power ?bank|power ?station|lampe|leuchte|strahler|scheinwerfer|\bLED\b|solar(?:modul|panel)|photovoltaikmodul/i;
const VERBRAUCH = /verbrauch|im Jahr|pro Jahr|jährlich|Heizöl|Erdgas|Zähler|Netzbezug|Einspeisung/i;

const istCode = (s) => /\d/.test(s) || s === s.toUpperCase(); // „Ort auf-und-ab“ ist keiner
// 24-12-2026 oder 0711-1234-567: Reine Ziffern sind fast immer Datum, Uhrzeit oder Telefon. Sie zählen nur, wenn die Prüfzeichen stimmen.
const nurZiffern = (r, roh) => r.status !== 'ok' && !/[A-Za-z]/.test(roh);
const satz = (s) => s.charAt(0).toUpperCase() + s.slice(1).replace(/\.?$/, '.');

function codes(text, muster) {
  return [...text.matchAll(muster)].filter((m) => istCode(m[1])).map((m) => {
    const bis = m.index + m[0].length;
    return { roh: m[1], von: bis - m[1].length, bis };
  });
}

function* absaetze(text) {
  let von = 0;
  for (const teil of text.split(/(\n[ \t\r]*\n+)/)) {
    if (teil.trim()) yield { teil, von, bis: von + teil.length };
    von += teil.length;
  }
}

/** Welche Dateien braucht finde() für diesen Text? Ohne Fundstelle wird nichts geladen. */
export function braucht(text) {
  const n = new Set();
  const dazu = (...namen) => namen.forEach((name) => n.add(`bausteine/${name}.js`));
  if (codes(text, ORT).length) dazu('patzercode', 'ortscode');
  if (codes(text, BEFUND).length) dazu('patzercode', 'physikveto', 'befundcode');
  if (IBAN.test(text)) dazu('kontopruefung', 'bankliste', 'ibanretter');
  if (EINHEIT.test(text) && GERAET.test(text)) dazu('physikveto');
  return DATEIEN.filter((d) => n.has(d));
}

function findeOrte(text, ortscode) {
  return codes(text, ORT).flatMap((c) => {
    const r = ortscode.decode(c.roh);
    if (nurZiffern(r, c.roh)) return [];
    if (r.status === 'unklar') return { ...c, art: 'ort', stand: 'fehler', titel: `Den Ortscode ${c.roh} kann ich nicht lesen`, saetze: [satz(r.grund)], ersatz: [] };
    const grad = (x) => x.toLocaleString('de-DE', { minimumFractionDigits: 5, maximumFractionDigits: 5 });
    const heil = r.status === 'ok';
    return {
      ...c, art: 'ort', stand: heil ? 'gut' : 'fehler',
      titel: heil ? `Ort ${r.code}` : `Im Ortscode ${c.roh} steckt ein Tippfehler`,
      saetze: [...(heil ? [] : [`${satz(r.grund)} Vermutlich gemeint: ${r.code}`]), `${grad(r.breite)}° Nord, ${grad(r.laenge)}° Ost`],
      ...(heil ? { kopie: `${r.breite.toFixed(5)}, ${r.laenge.toFixed(5)}` } : {}),
      karte: `https://www.openstreetmap.org/?mlat=${r.breite}&mlon=${r.laenge}#map=17/${r.breite}/${r.laenge}`,
      ersatz: heil ? [] : [{ text: r.code, grund: r.grund }],
    };
  });
}

function findeIbans(text, ibanretter, heute) {
  const zeilen = [];
  for (const m of text.matchAll(/([^\r\n]*)(\r\n|\r|\n|$)/g)) zeilen.push(m.index);
  const ab = new Map(); // dieselbe IBAN kann in einer Zeile zweimal stehen
  const alt = heute > ibanretter.bis ? ['Die Bankliste auf diesem Gerät ist veraltet, der Name der Bank kann falsch sein.'] : [];
  return ibanretter.liste(text).eintraege.map(({ zeile, eingabe, ergebnis: r }) => {
    const von = text.indexOf(eingabe, ab.get(zeile) ?? zeilen[zeile - 1]);
    ab.set(zeile, von + eingabe.length);
    const fund = { roh: eingabe, von, bis: von + eingabe.length, art: 'iban' };
    const hinweise = (r.hinweise ?? []).map(satz);
    if (r.status === 'unklar') return { ...fund, stand: 'fehler', titel: 'Mit dieser IBAN stimmt etwas nicht', saetze: [`Im Text: ${eingabe}`, satz(r.grund)], ersatz: [] };
    if (r.status === 'ok') {
      return { ...fund, stand: r.zweifel ? 'hinweis' : 'gut', titel: r.zweifel ? 'Diese IBAN genau ansehen' : 'IBAN ohne Tippfehler', saetze: [r.iban, r.bank || 'Bank unbekannt', ...hinweise, ...alt], kopie: r.iban, ersatz: [] };
    }
    return {
      ...fund, stand: 'fehler', titel: 'In dieser IBAN steckt ein Tippfehler', saetze: [`Im Text: ${eingabe}`, ...hinweise, ...alt],
      ersatz: r.vorschlaege.map((v) => ({ text: v.iban, grund: `${v.grund}, ${v.bank}` })),
    };
  });
}

function findeBefunde(text, befundcode) {
  return codes(text, BEFUND).flatMap((c) => {
    const r = befundcode.lies(c.roh);
    if (nurZiffern(r, c.roh)) return [];
    if (r.status === 'unklar') return { ...c, art: 'befund', stand: 'fehler', titel: `Den Befundcode ${c.roh} kann ich nicht lesen`, saetze: [satz(r.grund)], ersatz: [] };
    const heil = r.status === 'ok';
    return {
      ...c, art: 'befund', stand: heil ? 'hinweis' : 'fehler',
      titel: heil ? `Befund ${r.code}: ${r.befund.status}` : `Im Befundcode ${c.roh} steckt ein Tippfehler`,
      saetze: [...(heil ? [] : [`${satz(r.grund)} Vermutlich gemeint: ${r.code}`]), r.text, ...r.befund.saetze],
      ersatz: heil ? [] : [{ text: r.code, grund: r.grund }],
    };
  });
}

/** Meldet nur Zweifelhaftes und Unmögliches. „Möglich“ hieße nicht „stimmt“ und bleibt deshalb unerwähnt. */
function findeAngebote(text, physikveto) {
  const l = [];
  for (const { teil, von, bis } of absaetze(text)) {
    if (!EINHEIT.test(teil) || !GERAET.test(teil) || VERBRAUCH.test(teil) || codes(teil, BEFUND).length) continue;
    const r = physikveto.pruefe(teil);
    if (r.stufe >= 2) l.push({ roh: teil, von, bis, art: 'angebot', stand: r.stufe === 3 ? 'fehler' : 'hinweis', titel: r.stufe === 3 ? 'Diese Angaben sind mit üblicher Technik unmöglich' : 'Diese Angaben sind fragwürdig', saetze: r.saetze, ersatz: [] });
  }
  return l;
}

/** werkzeug: die geladenen Bausteine, fehlende werden übersprungen. Ergebnis in der Reihenfolge des Textes. */
export function finde(text, { ortscode, ibanretter, befundcode, physikveto } = {}, heute = new Date().toISOString().slice(0, 10)) {
  return [
    ...(ortscode ? findeOrte(text, ortscode) : []),
    ...(ibanretter && IBAN.test(text) ? findeIbans(text, ibanretter, heute) : []),
    ...(befundcode ? findeBefunde(text, befundcode) : []),
    ...(physikveto ? findeAngebote(text, physikveto) : []),
  ].sort((a, b) => a.von - b.von);
}

const geladen = new Map();

/** Nur im Browser: lädt Bausteine nach, jeden höchstens einmal. Danach stehen sie in globalThis. */
export async function lade(dateien) {
  for (const datei of dateien) {
    if (!geladen.has(datei)) {
      geladen.set(datei, new Promise((fertig, fehler) => {
        const s = Object.assign(document.createElement('script'), { src: datei, onload: fertig, onerror: () => { geladen.delete(datei); s.remove(); fehler(new Error(datei)); } });
        document.head.append(s);
      }));
    }
    await geladen.get(datei);
  }
}

/** Nur im Browser: lädt, was dieser Text braucht, und sucht dann. */
export async function untersuche(text) {
  await lade(braucht(text));
  return finde(text, globalThis);
}
