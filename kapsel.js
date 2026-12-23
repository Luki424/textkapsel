// Textkapsel: packt deutsche Texte so klein, dass sie in einen QR-Code passen.
//
// Sechs Modelle und eine Wiederholungssuche sagen jedes Bit voraus, ein lernender Mischer
// gewichtet sie, ein arithmetischer Kodierer speichert nur die Überraschungen.
// Beide Seiten lernen vorher dasselbe Vorwissen.
//
// Alles hier ist Teil des Formats: Schon eine andere Rundung macht gedruckte Codes unlesbar.
// Deshalb nur ganze Zahlen. Wo Produkte über 32 Bit gehen, bleiben sie unter 2^53 und damit exakt.

const MODELLE = 6;             // 0 bis 4 Zeichen Rückblick und das laufende Wort
const EINGABEN = MODELLE + 1;  // dazu die Wiederholungssuche
const BITS = 20;               // 2^20 Zähler je Modell
const SUCHE = MODELLE << BITS; // ab hier stehen in `zaehler` die Fundstellen der Wiederholungssuche
const SUCHBITS = 18;
const VORLAUF = 16;            // Nullen vor dem ersten Zeichen, damit der Rückblick nie ins Leere greift
const MAX_BYTES = 65534;

// 2^28 / (1 + e^(-k/8)) für k = 0 bis 96. Fest eingetragen, weil Browser die e-Funktion verschieden runden.
const STUETZEN = [
  134217728, 142595430, 150908105, 159092729, 167090154, 174846740, 182315644, 189457726, 196242043,
  202645949, 208654843, 214261632, 219465977, 224273404, 228694339, 232743140, 236437165, 239795918,
  242840279, 245591855, 248072431, 250303529, 252306069, 254100109, 255704670, 257137618, 258415596,
  259554006, 260567014, 261467581, 262267515, 262977531, 263607320, 264165616, 264660280, 265098360,
  265486171, 265829357, 266132955, 266401456, 266638858, 266848716, 267034189, 267198083, 267342887,
  267470806, 267583795, 267683588, 267771716, 267849538, 267918252, 267978922, 268032485, 268079773,
  268121518, 268158369, 268190898, 268219611, 268244955, 268267326, 268287071, 268304498, 268319879,
  268333455, 268345436, 268356011, 268365343, 268373580, 268380849, 268387264, 268392926, 268397923,
  268402333, 268406224, 268409659, 268412690, 268415365, 268417725, 268419809, 268421647, 268423270,
  268424701, 268425965, 268427080, 268428064, 268428933, 268429699, 268430376, 268430973, 268431500,
  268431964, 268432375, 268432737, 268433056, 268433338, 268433587, 268433807,
];

// Logit-Werte sind mit 256 malgenommen und gehen von -GRENZE bis GRENZE (etwa ±12).
const GRENZE = 3071;

function kurve(d) { // Wahrscheinlichkeit zum Logit-Wert, mal 2^28
  const a = Math.abs(d);
  const k = a >> 5;
  const wert = STUETZEN[k] + Math.floor(((STUETZEN[k + 1] - STUETZEN[k]) * (a & 31)) / 32);
  return d < 0 ? (1 << 28) - wert : wert;
}

// Logit-Wert zu Wahrscheinlichkeit, mal 65536
const WAHRSCHEINLICH = Uint16Array.from({ length: 2 * GRENZE + 1 },
  (_, i) => Math.min(65528, Math.max(8, kurve(i - GRENZE) >> 12)));

// Umkehrung: Wahrscheinlichkeit (mal 65536) zu Logit-Wert
const LOGIT = new Int16Array(65536);
for (let p = 0, d = -GRENZE; p < 65536; p++) {
  while (d < GRENZE && kurve(d) < p * 4096 + 2048) d++;
  LOGIT[p] = d;
}

// Lernschritt eines Zählers nach n Beobachtungen: 1 / (n + 1,5), mindestens 1/50, mal 2^14
const SCHRITT = Int32Array.from({ length: 64 }, (_, n) => Math.max(328, Math.floor(32768 / (2 * n + 3))));

function mische(a, b) {
  let x = Math.imul(a, 0x9e3779b1) ^ Math.imul(b, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 15), 0xc2b2ae35);
  return (x ^ (x >>> 13)) >>> 0;
}

class Modell {
  constructor(vorwissen, melde) {
    // Zähler: oben 22 Bit Wahrscheinlichkeit für eine 1, unten 10 Bit Anzahl der Beobachtungen
    this.zaehler = new Int32Array(SUCHE + (1 << SUCHBITS)).fill(1 << 31, 0, SUCHE);
    this.gewichte = new Int32Array(8 * 256 * EINGABEN).fill(16384); // mal 65536, also 0,25
    this.puffer = new Uint8Array(VORLAUF + vorwissen.length + MAX_BYTES);
    this.kontexte = new Int32Array(MODELLE);
    this.plaetze = new Int32Array(MODELLE);
    this.eingaben = new Int32Array(EINGABEN);
    this.pos = VORLAUF;
    this.wort = 0;       // Hash des laufenden Wortes, 0 = keins
    this.fund = 0;       // Stelle, an der die längste Wiederholung weitergeht
    this.laenge = 0;     // Länge der Wiederholung, 0 = keine
    this.protokoll = null;

    // Der Mischer lernt nur am letzten Zehntel. Das reicht ihm und spart die meiste Zeit.
    const mischerAb = vorwissen.length - Math.floor(vorwissen.length / 10);
    for (let i = 0; i < vorwissen.length; i++) {
      if (i < mischerAb) this.zaehle(vorwissen[i]); else this.verarbeite(null, vorwissen[i]);
      if ((i + 1) % 4096 === 0 || i + 1 === vorwissen.length) melde?.((i + 1) / vorwissen.length);
    }

    this.protokoll = new Int32Array(1 << 16);
    this.eintraege = 0;
    const { pos, wort, fund, laenge } = this;
    this.stand = { pos, wort, fund, laenge };
    this.gelernteGewichte = this.gewichte.slice();
  }

  /** Vergisst alles seit dem Lernen des Vorwissens. */
  zuruecksetzen() {
    for (let i = this.eintraege - 2; i >= 0; i -= 2) this.zaehler[this.protokoll[i]] = this.protokoll[i + 1];
    this.eintraege = 0;
    this.gewichte.set(this.gelernteGewichte);
    Object.assign(this, this.stand);
  }

  merke(platz) {
    if (this.eintraege === this.protokoll.length) {
      const groesser = new Int32Array(this.protokoll.length * 2);
      groesser.set(this.protokoll);
      this.protokoll = groesser;
    }
    this.protokoll[this.eintraege++] = platz;
    this.protokoll[this.eintraege++] = this.zaehler[platz];
  }

  /** Berechnet je Modell, was dem nächsten Zeichen vorausging. */
  blickeZurueck() {
    const { kontexte, puffer, pos } = this;
    let r = 0;
    kontexte[0] = 0;
    for (let n = 1; n <= 4; n++) kontexte[n] = r = mische(r + n, puffer[pos - n]);
    kontexte[5] = mische(this.wort, 77);
  }

  // zaehle und verarbeite enthalten dieselbe Zählerformel zweimal. Ein gemeinsamer Aufruf wäre schöner,
  // kostet aber auf Geräten ohne JIT (iPhone im Blockierungsmodus) spürbar Zeit.

  /** Schnelles Lernen: nur die Zähler, ohne Vorhersage. */
  zaehle(zeichen) {
    const { zaehler, kontexte } = this;
    this.blickeZurueck();
    let bisher = 1; // die schon bekannten Bits des Zeichens, mit führender 1
    for (let i = 7; i >= 0; i--) {
      const bit = (zeichen >> i) & 1;
      const streuung = Math.imul(bisher, 0x9e3779b1);
      for (let m = 0; m < MODELLE; m++) {
        const platz = (m << BITS) + ((kontexte[m] + streuung) >>> (32 - BITS));
        const z = zaehler[platz];
        const n = z & 1023;
        let p = z >>> 10;
        if (bit) p += Math.imul((4194303 - p) >>> 5, SCHRITT[n]) >>> 9;
        else p -= Math.imul(p >>> 5, SCHRITT[n]) >>> 9;
        zaehler[platz] = (p << 10) | (n < 63 ? n + 1 : 63);
      }
      bisher = (bisher << 1) | bit;
    }
    this.nimmAuf(zeichen, false);
  }

  /** Sagt jedes Bit voraus, schreibt oder liest es über `strom` und lernt daraus. Ohne `strom` nur lernen. */
  verarbeite(strom, zeichen) {
    const { zaehler, gewichte, kontexte, plaetze, eingaben, protokoll, laenge } = this;
    this.blickeZurueck();
    const erwartet = laenge > 0 ? this.puffer[this.fund] : 0;
    let stufe = laenge > 31 ? 4 : laenge > 15 ? 3 : laenge > 7 ? 2 : laenge > 0 ? 1 : 0;
    let bisher = 1;
    for (let i = 7; i >= 0; i--) {
      const g = (stufe * 256 + bisher) * EINGABEN;
      const streuung = Math.imul(bisher, 0x9e3779b1);
      let summe = 0;
      for (let m = 0; m < MODELLE; m++) {
        const platz = (m << BITS) + ((kontexte[m] + streuung) >>> (32 - BITS));
        const x = LOGIT[zaehler[platz] >>> 16];
        plaetze[m] = platz;
        eingaben[m] = x;
        summe += Math.imul(gewichte[g + m], x) >> 8;
      }
      const erwartetesBit = (erwartet >> i) & 1;
      const w = erwartetesBit ? stufe * 230 : stufe * -230;
      eingaben[MODELLE] = w;
      summe += Math.imul(gewichte[g + MODELLE], w) >> 8;
      const p1 = WAHRSCHEINLICH[Math.min(GRENZE, Math.max(-GRENZE, summe >> 8)) + GRENZE];

      const bit = strom === null ? (zeichen >> i) & 1 : strom.bit(p1, (zeichen >> i) & 1);

      const fehler = Math.imul((bit << 16) - p1, 590) >> 10; // Lernrate 0,009
      for (let m = 0; m < EINGABEN; m++) {
        const neu = gewichte[g + m] + ((Math.imul(fehler, eingaben[m]) + 8192) >> 14);
        gewichte[g + m] = Math.min(524287, Math.max(-524287, neu)); // ±8, sonst liefe das Produkt über
      }
      for (let m = 0; m < MODELLE; m++) {
        const platz = plaetze[m];
        if (protokoll !== null) this.merke(platz);
        const z = zaehler[platz];
        const n = z & 1023;
        let p = z >>> 10;
        if (bit) p += Math.imul((4194303 - p) >>> 5, SCHRITT[n]) >>> 9;
        else p -= Math.imul(p >>> 5, SCHRITT[n]) >>> 9;
        zaehler[platz] = (p << 10) | (n < 63 ? n + 1 : 63);
      }
      if (bit !== erwartetesBit) stufe = 0; // die Wiederholung zählt nur, solange alle Bits stimmen
      bisher = (bisher << 1) | bit;
    }
    this.nimmAuf(bisher & 255, true);
    return bisher & 255;
  }

  /** Nimmt ein fertiges Zeichen in die Vorgeschichte auf. */
  nimmAuf(zeichen, suche) {
    const { puffer, zaehler } = this;
    puffer[this.pos++] = zeichen;
    const pos = this.pos;
    if (this.laenge > 0 && puffer[this.fund] === zeichen) {
      this.laenge++;
      this.fund++;
    } else {
      this.laenge = 0;
    }
    if (pos > 24) {
      let k = 0;
      for (let j = 1; j <= 6; j++) k = Math.imul(k, 0x2f0b4c47) + puffer[pos - j] + 1;
      const platz = SUCHE + (Math.imul(k, 0x9e3779b1) >>> (32 - SUCHBITS));
      const fund = zaehler[platz];
      if (suche && this.laenge === 0 && fund > 0) {
        let n = 0;
        while (n < 40 && fund - n - 1 >= 0 && puffer[fund - n - 1] === puffer[pos - n - 1]) n++;
        if (n >= 6) { this.fund = fund; this.laenge = n; }
      }
      if (this.protokoll !== null) this.merke(platz);
      zaehler[platz] = pos;
    }
    const gross = zeichen >= 65 && zeichen <= 90;
    if (gross || (zeichen >= 97 && zeichen <= 122) || zeichen >= 128) {
      this.wort = mische(this.wort, gross ? zeichen + 32 : zeichen);
    } else {
      this.wort = 0;
    }
  }
}

/** Gemeinsamer Teil von Kodierer und Dekodierer: der Zahlenbereich, der mit jedem Bit enger wird. */
class Bereich {
  constructor() { this.von = 0; this.bis = 0xffffffff; }

  grenze(p) { return this.von + Math.floor(((this.bis - this.von) * p) / 65536); }

  verenge(bit, grenze) {
    if (bit) this.bis = grenze; else this.von = grenze + 1;
    while (this.von >>> 24 === this.bis >>> 24) {
      this.schiebe(this.von >>> 24);
      this.von = (this.von << 8) >>> 0;
      this.bis = ((this.bis << 8) | 255) >>> 0;
    }
  }

  /** Kürzeste Bytefolge, die mit Nullen aufgefüllt im Bereich liegt. */
  abschluss() {
    if (this.von === 0) return [];
    for (let n = 1; ; n++) {
      const einheit = 1 << (32 - 8 * n);
      const wert = Math.ceil(this.von / einheit) * einheit;
      if (wert <= this.bis) return Array.from({ length: n }, (_, i) => (wert >>> (24 - 8 * i)) & 255);
    }
  }
}

class Kodierer extends Bereich {
  constructor() { super(); this.bytes = []; }
  schiebe(byte) { this.bytes.push(byte); }
  bit(p, bit) { this.verenge(bit, this.grenze(p)); return bit; }
  zahl(wert, bits) { for (let i = bits - 1; i >= 0; i--) this.bit(32768, (wert >>> i) & 1); }
  fertig() { return Uint8Array.from([...this.bytes, ...this.abschluss()]); }
}

class Dekodierer extends Bereich {
  constructor(bytes) {
    super();
    this.bytes = bytes;
    this.verbraucht = 0;
    this.wert = 0;
    for (let i = 0; i < 4; i++) this.wert = ((this.wert << 8) | (bytes[i] ?? 0)) >>> 0;
  }
  schiebe() {
    this.verbraucht++;
    this.wert = ((this.wert << 8) | (this.bytes[this.verbraucht + 3] ?? 0)) >>> 0;
  }
  bit(p) {
    const grenze = this.grenze(p);
    const bit = this.wert <= grenze ? 1 : 0;
    this.verenge(bit, grenze);
    return bit;
  }
  zahl(bits) {
    let wert = 0;
    for (let i = 0; i < bits; i++) wert = (wert << 1) | this.bit(32768);
    return wert;
  }
  /** Stimmt das Ende genau mit dem überein, was der Kodierer geschrieben hätte? */
  sauberesEnde() {
    const ende = this.abschluss();
    return this.bytes.length === this.verbraucht + ende.length
      && ende.every((byte, i) => byte === this.bytes[this.verbraucht + i]);
  }
}

function pruefsumme(bytes) { // CRC-16/CCITT
  let crc = 0xffff;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff;
  }
  return crc;
}

/** Aufbau: 4 Bit Stellenzahl, Länge + 1 ohne führende 1, Text, 16 Bit Prüfsumme. */
export class Kapsel {
  /** Lernt das Vorwissen. Das dauert, danach geht jeder Text schnell. melde(anteil) läuft von 0 bis 1. */
  constructor(vorwissen, melde) { this.modell = new Modell(vorwissen, melde); }

  packe(text) {
    if (/\p{Surrogate}/u.test(text)) throw new Error('Der Text enthält ein ungültiges Zeichen.');
    const bytes = new TextEncoder().encode(text);
    if (bytes.length > MAX_BYTES) throw new Error('Der Text ist zu lang.');
    const { modell } = this;
    const aus = new Kodierer();
    const stellen = 31 - Math.clz32(bytes.length + 1);
    aus.zahl(stellen, 4);
    aus.zahl(bytes.length + 1, stellen);
    try {
      for (const byte of bytes) modell.verarbeite(aus, byte);
    } finally {
      modell.zuruecksetzen();
    }
    aus.zahl(pruefsumme(bytes), 16);
    return aus.fertig();
  }

  entpacke(kapsel) {
    const { modell } = this;
    const ein = new Dekodierer(kapsel);
    const stellen = ein.zahl(4);
    const bytes = new Uint8Array(((1 << stellen) | ein.zahl(stellen)) - 1);
    try {
      for (let n = 0; n < bytes.length; n++) bytes[n] = modell.verarbeite(ein, 0);
    } finally {
      modell.zuruecksetzen();
    }
    if (ein.zahl(16) !== pruefsumme(bytes) || !ein.sauberesEnde()) throw new Error('Die Kapsel ist beschädigt.');
    return new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
  }
}
