// Rechenkapsel: Ein Text kann rechnen und Fristen zeigen. Es wird nur gerechnet, nie etwas ausgeführt.
//   Benzin = 5? Liter                    Eingabe, beim Lesen änderbar
//   Öl = Benzin * 1000 / 50 ml           Ergebnis, danach die Einheit
//   Säcke = aufrunden(Beton / 12) Stück  auch abrunden(…) und runden(…)
//   Wartung = 15.05.2026 + 6 Monate      Frist, auch mit Tagen, Wochen und Jahren
//   Haltbar = bis 31.03.2028             Frist ohne Rechnung
// Gerechnet wird nur, wenn der Text eine Eingabe hat. Sonst zählen allein die Fristen, und ohne Frist bleibt alles, wie es ist.

const TAG = 864e5;
const HOECHSTENS_ZEILEN = 200;
const WORT = '[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß0-9]*';
const ZEILE = new RegExp(`^\\s*(${WORT}(?: ${WORT}){0,3})\\s*=\\s*(\\S.*?)\\s*$`);
const EINGABE = /^(-?\d+(?:[.,]\d+)*)\s*\?\s*([^?=]{0,24})$/;
const FRIST = /^(\d{1,2}\.\d{1,2}\.\d{4})\s*([+\-–])\s*(\d{1,4})\s*(Tage?|Wochen?|Monate?|Jahre?)$/i;
const BIS = /^bis\s+(\d{1,2}\.\d{1,2}\.\d{4})$/i;
const KEINE_RECHNUNG = /(?:^|[^\d.,])0\d+(?![\d.])/; // 0815 und 05321 / 4711: Türcode, Telefon, Postleitzahl
const EINHEIT = /^[A-Za-zÄÖÜäöüß%°€µ²³][^=?]{0,24}$/;
const BUCHSTABE = /[A-Za-zÄÖÜäöüß0-9]/;
const RUNDEN = { aufrunden: (x) => Math.ceil(x - 1e-9), abrunden: (x) => Math.floor(x + 1e-9), runden: Math.round };

/** Deutsche Schreibweise: 1.000 ist tausend, 3,5 ist dreieinhalb. Ungültiges ergibt NaN. */
export function zahl(s) {
  const t = String(s).trim();
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return Number(t.replaceAll('.', '').replace(',', '.'));
  return /^-?\d+([.,]\d+)?$/.test(t) ? Number(t.replace(',', '.')) : NaN;
}

export function schoen(x) {
  const b = Math.abs(x);
  return x.toLocaleString('de-DE', { maximumFractionDigits: b >= 100 ? 0 : b >= 10 ? 1 : b >= 0.1 || b === 0 ? 2 : 4 });
}

function datum(s) {
  const [t, m, j] = s.split('.').map(Number);
  const d = new Date(Date.UTC(j, m - 1, t));
  return d.getUTCDate() === t && d.getUTCMonth() === m - 1 ? d.getTime() : null;
}

/** Ein Monat nach dem 31. Januar ist der letzte Februartag. */
function verschiebe(start, n, einheit) {
  if (/^tag/i.test(einheit)) return start + n * TAG;
  if (/^woche/i.test(einheit)) return start + n * 7 * TAG;
  const d = new Date(start);
  const tag = d.getUTCDate();
  const monat = d.getUTCMonth() + (/^jahr/i.test(einheit) ? 12 * n : n);
  const letzter = new Date(Date.UTC(d.getUTCFullYear(), monat + 1, 0)).getUTCDate();
  return Date.UTC(d.getUTCFullYear(), monat, Math.min(tag, letzter));
}

const fehler = (grund) => Object.assign(new Error(grund), { grund });

function rechne(s, werte) {
  const namen = [...werte.keys()].sort((a, b) => b.length - a.length);
  let i = 0;
  let tiefe = 0;
  const leer = () => { while (s[i] === ' ') i++; };
  const nameHier = () => namen.find((n) => s.substr(i, n.length).toLowerCase() === n && !BUCHSTABE.test(s[i + n.length] ?? ''));
  function tiefer(tue) {
    if (++tiefe > 20) throw fehler('Zu viele Klammern');
    const w = tue();
    tiefe--;
    return w;
  }
  function klammer() {
    i++;
    const w = tiefer(summe);
    leer();
    if (s[i++] !== ')') throw fehler('Eine Klammer ist nicht geschlossen');
    return w;
  }
  function wert() {
    leer();
    if (s[i] === '(') return klammer();
    if (s[i] === '-') { i++; return -tiefer(wert); }
    const rest = s.slice(i);
    const f = /^(aufrunden|abrunden|runden)\s*(?=\()/i.exec(rest);
    if (f) { i += f[0].length; return RUNDEN[f[1].toLowerCase()](klammer()); }
    const z = /^(?:\d{1,3}(?:\.\d{3})+(?!\d)(?:,\d+)?|\d+(?:,\d+)?)/.exec(rest);
    if (z) {
      i += z[0].length;
      if (/^\.\d/.test(s.slice(i))) throw fehler('Schreib Kommazahlen mit Komma, also 1,5 statt 1.5');
      return zahl(z[0]);
    }
    const n = nameHier();
    if (n) { i += n.length; return werte.get(n); }
    const w = new RegExp(`^${WORT}`).exec(rest);
    throw fehler(w ? `„${w[0]}“ kommt weiter oben nicht vor` : 'Das kann ich nicht ausrechnen');
  }
  function reihe(naechster, zeichen) {
    let a = naechster();
    for (;;) {
      leer();
      const tue = zeichen[s[i]];
      if (!tue) return a;
      i++;
      a = tue(a, naechster());
    }
  }
  const mal = (a, b) => a * b;
  const durch = (a, b) => a / b;
  const minus = (a, b) => a - b;
  const produkt = () => reihe(wert, { '*': mal, '×': mal, '·': mal, '/': durch, ':': durch, '÷': durch });
  function summe() { return reihe(produkt, { '+': (a, b) => a + b, '-': minus, '–': minus }); }
  const w = summe();
  leer();
  if (nameHier()) throw fehler('Zwischen zwei Werten fehlt ein Rechenzeichen');
  const einheit = s.slice(i).trim();
  if (einheit && !EINHEIT.test(einheit)) throw fehler('Das kann ich nicht ausrechnen');
  return { wert: Number.isFinite(w) ? w : NaN, einheit, weg: s.slice(0, i).trim() };
}

/** Mitternacht des heutigen Tages, wie sie die Uhr des Geräts zeigt. */
export function heute(jetzt = new Date()) {
  return Date.UTC(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate());
}

/**
 * eingaben: Map von Namen (klein geschrieben) zu Zahlen. NaN heißt: Das Feld ist gerade leer oder ungültig.
 * Ergebnis: Felder mit zeile, name und art eingabe | ergebnis | frist | fehler. Ein wert NaN heißt: noch nicht berechenbar.
 */
export function lies(text, eingaben = new Map(), tag = heute()) {
  const werte = new Map();
  const felder = [];
  String(text).split(/\r\n|\r|\n/).forEach((z, zeile) => {
    if (felder.length >= HOECHSTENS_ZEILEN || z.length > 200) return;
    const m = ZEILE.exec(z);
    if (!m) return;
    const [, name, rechts] = m;
    const k = name.toLowerCase();
    const feld = (mehr) => felder.push({ zeile, name, ...mehr });
    const f = FRIST.exec(rechts);
    const b = BIS.exec(rechts);
    if (f || b) {
      const start = datum((f ?? b)[1]);
      if (start === null) return feld({ art: 'fehler', frist: true, grund: `Den ${(f ?? b)[1]} gibt es nicht` });
      const ziel = f ? verschiebe(start, (f[2] === '+' ? 1 : -1) * f[3], f[4]) : start;
      return feld({ art: 'frist', datum: ziel, tage: Math.round((ziel - tag) / TAG), weg: f ? rechts : '' });
    }
    if (KEINE_RECHNUNG.test(rechts)) return;
    const e = EINGABE.exec(rechts);
    if (werte.has(k)) return feld({ art: 'fehler', grund: `„${name}“ gibt es schon weiter oben` });
    if (k in RUNDEN) return feld({ art: 'fehler', grund: `„${name}“ ist ein Rechenwort und kann kein Name sein` });
    if (e && !Number.isNaN(zahl(e[1]))) {
      const vorgabe = zahl(e[1]);
      werte.set(k, eingaben.has(k) ? eingaben.get(k) : vorgabe);
      return feld({ art: 'eingabe', wert: werte.get(k), vorgabe, einheit: e[2] });
    }
    try {
      const r = rechne(rechts, werte);
      werte.set(k, r.wert);
      // Eine Zahl ohne Rechnung bleibt, wie sie geschrieben wurde. Sonst würde aus dem Türcode 4711 „4.711“.
      const roh = /^-?[\d.,]+$/.test(r.weg) ? rechts : undefined;
      return feld({ art: 'ergebnis', wert: r.wert, einheit: r.einheit, weg: r.weg, roh });
    } catch (x) {
      if (!x.grund) throw x;
      // „WLAN = Gastnetz“ ist keine missglückte Rechnung.
      return /[*×·÷?()]|\d\s*[+/:]|[+/:]\s*\d/.test(rechts) ? feld({ art: 'fehler', grund: x.grund }) : undefined;
    }
  });
  if (felder.some((x) => x.art === 'eingabe')) return felder;
  return felder.some((x) => x.art === 'frist') ? felder.filter((x) => x.art === 'frist' || x.frist) : [];
}

export function alsFrist({ datum: d, tage }) {
  const n = Math.abs(tage);
  const wann = new Date(d).toLocaleDateString('de-DE', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' });
  if (tage === 0) return `heute fällig (${wann})`;
  return tage < 0 ? `seit ${n} ${n === 1 ? 'Tag' : 'Tagen'} überfällig (${wann})` : `am ${wann}, in ${n} ${n === 1 ? 'Tag' : 'Tagen'}`;
}

export const alsWert = ({ wert, einheit, roh }) => roh ?? (Number.isNaN(wert) ? '–' : `${schoen(wert)} ${einheit}`.trim());

/** Derselbe Text mit Ergebnissen statt Formeln, zum Vorlesen und Kopieren. */
export function alsText(text, eingaben, tag) {
  const je = new Map(lies(text, eingaben, tag).filter((f) => f.art !== 'fehler').map((f) => [f.zeile, f]));
  return String(text).split(/\r\n|\r|\n/).map((z, i) => {
    const f = je.get(i);
    return f ? `${f.name}: ${f.art === 'frist' ? alsFrist(f) : alsWert(f)}` : z;
  }).join('\n');
}

export const VORLAGEN = [
  ['Motorsäge', `Motorsäge

Benzin = 5? Liter
Öl = Benzin * 1000 / 50 ml
Das ist ein Gemisch von 1:50. Prüf vorher, was in der Anleitung deiner Säge steht.

Wartung = {heute} + 6 Monate

Nur mit Helm, Handschuhen und Schnittschutzhose benutzen.`],
  ['Vereinsfest', `Gulasch für das Vereinsfest

Personen = 50?
Rindfleisch = Personen * 0,25 kg
Zwiebeln = Personen * 0,2 kg
Brühe = Personen * 0,15 Liter
Brötchen = aufrunden(Personen * 1,5) Stück`],
  ['Farbeimer', `Wandfarbe Wohnzimmer

Farbton: Altweiß matt, gekauft im Baumarkt

Breite = 4? m
Höhe = 2,5? m
Anstriche = 2?
Farbe = Breite * Höhe * Anstriche / 7 Liter
Ein Liter reicht für etwa 7 m². Der genaue Wert steht auf dem Eimer.`],
  ['Verbandkasten', `Verbandkasten Werkstatt

Ort: Schrank neben der Tür

Haltbar = bis 31.12.2028
Nächste Kontrolle = {heute} + 3 Monate

Fehlt etwas? Bitte gleich nachfüllen.`],
];
