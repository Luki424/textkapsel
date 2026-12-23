// QR-Code-Erzeuger ohne Pakete, nach ISO/IEC 18004. Nur Fehlerkorrektur L, Version 1 bis 40.
// Besonderheit: mehrere Abschnitte je Code, also Adresse als Bytes und Daten alphanumerisch.

const ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

// Fehlerkorrektur L, Index = Version - 1
const ECC_JE_BLOCK = [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28,
  28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30];
const BLOECKE = [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8,
  8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25];

export const bytes = (text) => ({ art: 'bytes', werte: new TextEncoder().encode(text) });

export function alnum(text) {
  const werte = Array.from(text, (z) => ALNUM.indexOf(z));
  if (werte.includes(-1)) throw new Error('Zeichen ist im alphanumerischen Modus nicht erlaubt');
  return { art: 'alnum', werte };
}

/** Liefert { version, groesse, maske, dunkel(x, y) }. */
export function qrCode(abschnitte) {
  const version = kleinsteVersion(abschnitte);
  const groesse = version * 4 + 17;
  const feld = Array.from({ length: groesse }, () => new Uint8Array(groesse));
  const fest = Array.from({ length: groesse }, () => new Uint8Array(groesse));

  zeichneFestes(feld, fest, version);
  zeichneDaten(feld, fest, mitFehlerkorrektur(packeBits(abschnitte, version), version));

  let maske = 0;
  let beste = Infinity;
  for (let m = 0; m < 8; m++) {
    maskiere(feld, fest, m);
    zeichneFormat(feld, fest, m);
    const strafe = strafpunkte(feld);
    if (strafe < beste) { beste = strafe; maske = m; }
    maskiere(feld, fest, m); // zweimal maskieren hebt sich auf
  }
  maskiere(feld, fest, maske);
  zeichneFormat(feld, fest, maske);
  return { version, groesse, maske, dunkel: (x, y) => feld[y][x] === 1 };
}

// --- Datenbits ---------------------------------------------------------------

function rohModule(v) {
  let n = (16 * v + 128) * v + 64;
  if (v >= 2) {
    const a = Math.floor(v / 7) + 2;
    n -= (25 * a - 10) * a - 55;
    if (v >= 7) n -= 36;
  }
  return n;
}

const datenBytes = (v) => Math.floor(rohModule(v) / 8) - ECC_JE_BLOCK[v - 1] * BLOECKE[v - 1];

function zaehlerBits(art, v) {
  const stufe = v < 10 ? 0 : v < 27 ? 1 : 2;
  return art === 'bytes' ? [8, 16, 16][stufe] : [9, 11, 13][stufe];
}

function bitBedarf(abschnitte, v) {
  let summe = 0;
  for (const { art, werte } of abschnitte) {
    const n = werte.length;
    if (n >= 2 ** zaehlerBits(art, v)) return Infinity;
    summe += 4 + zaehlerBits(art, v) + (art === 'bytes' ? n * 8 : Math.floor(n / 2) * 11 + (n % 2) * 6);
  }
  return summe;
}

function kleinsteVersion(abschnitte) {
  for (let v = 1; v <= 40; v++) if (bitBedarf(abschnitte, v) <= datenBytes(v) * 8) return v;
  throw new Error('Zu viele Daten für einen QR-Code');
}

function packeBits(abschnitte, v) {
  const bits = [];
  const schreibe = (wert, anzahl) => { for (let i = anzahl - 1; i >= 0; i--) bits.push((wert >>> i) & 1); };
  for (const { art, werte } of abschnitte) {
    schreibe(art === 'bytes' ? 4 : 2, 4);
    schreibe(werte.length, zaehlerBits(art, v));
    if (art === 'bytes') {
      for (const b of werte) schreibe(b, 8);
    } else {
      for (let i = 0; i + 1 < werte.length; i += 2) schreibe(werte[i] * 45 + werte[i + 1], 11);
      if (werte.length % 2) schreibe(werte[werte.length - 1], 6);
    }
  }
  const platz = datenBytes(v) * 8;
  schreibe(0, Math.min(4, platz - bits.length));
  schreibe(0, (8 - (bits.length % 8)) % 8);
  for (let fuell = 0xec; bits.length < platz; fuell ^= 0xec ^ 0x11) schreibe(fuell, 8);

  const ergebnis = new Uint8Array(platz / 8);
  bits.forEach((bit, i) => { ergebnis[i >> 3] |= bit << (7 - (i & 7)); });
  return ergebnis;
}

// --- Reed-Solomon ------------------------------------------------------------

function mal(a, b) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((b >>> i) & 1) * a;
  }
  return z;
}

function generator(grad) {
  const g = new Uint8Array(grad);
  g[grad - 1] = 1;
  let wurzel = 1;
  for (let i = 0; i < grad; i++) {
    for (let j = 0; j < grad; j++) {
      g[j] = mal(g[j], wurzel);
      if (j + 1 < grad) g[j] ^= g[j + 1];
    }
    wurzel = mal(wurzel, 2);
  }
  return g;
}

function restBytes(block, g) {
  const rest = new Array(g.length).fill(0);
  for (const b of block) {
    const faktor = b ^ rest.shift();
    rest.push(0);
    for (let i = 0; i < g.length; i++) rest[i] ^= mal(g[i], faktor);
  }
  return rest;
}

function mitFehlerkorrektur(inhalt, v) {
  const anzahl = BLOECKE[v - 1];
  const ecc = ECC_JE_BLOCK[v - 1];
  const gesamt = Math.floor(rohModule(v) / 8);
  const kurze = anzahl - (gesamt % anzahl);
  const kurzLaenge = Math.floor(gesamt / anzahl) - ecc;
  const g = generator(ecc);

  const bloecke = [];
  for (let i = 0, ab = 0; i < anzahl; i++) {
    const laenge = kurzLaenge + (i < kurze ? 0 : 1);
    const block = inhalt.subarray(ab, ab + laenge);
    bloecke.push({ block, rest: restBytes(block, g) });
    ab += laenge;
  }
  const folge = [];
  for (let i = 0; i <= kurzLaenge; i++) for (const b of bloecke) if (i < b.block.length) folge.push(b.block[i]);
  for (let i = 0; i < ecc; i++) for (const b of bloecke) folge.push(b.rest[i]);
  return folge;
}

// --- Zeichnen ----------------------------------------------------------------

function zeichneFestes(feld, fest, v) {
  const n = feld.length;
  const setze = (x, y, dunkel) => { feld[y][x] = dunkel ? 1 : 0; fest[y][x] = 1; };

  for (let i = 0; i < n; i++) { setze(6, i, i % 2 === 0); setze(i, 6, i % 2 === 0); }

  for (const [mx, my] of [[3, 3], [n - 4, 3], [3, n - 4]]) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = mx + dx, y = my + dy;
      if (x < 0 || y < 0 || x >= n || y >= n) continue;
      const abstand = Math.max(Math.abs(dx), Math.abs(dy));
      setze(x, y, abstand !== 2 && abstand !== 4);
    }
  }

  const orte = ausrichtung(v);
  const letzter = orte.length - 1;
  orte.forEach((my, i) => orte.forEach((mx, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === letzter) || (i === letzter && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      setze(mx + dx, my + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }));

  zeichneFormat(feld, fest, 0); // reserviert die Plätze

  if (v >= 7) {
    let rest = v;
    for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25);
    const bits = (v << 12) | rest;
    for (let i = 0; i < 18; i++) {
      const a = n - 11 + (i % 3), b = Math.floor(i / 3);
      setze(a, b, (bits >>> i) & 1);
      setze(b, a, (bits >>> i) & 1);
    }
  }
}

function ausrichtung(v) {
  if (v === 1) return [];
  const anzahl = Math.floor(v / 7) + 2;
  const schritt = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (anzahl * 2 - 2)) * 2;
  const orte = [6];
  for (let p = v * 4 + 10; orte.length < anzahl; p -= schritt) orte.splice(1, 0, p);
  return orte;
}

function zeichneFormat(feld, fest, maske) {
  const n = feld.length;
  const inhalt = (1 << 3) | maske; // 1 = Fehlerkorrektur L
  let rest = inhalt;
  for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
  const bits = ((inhalt << 10) | rest) ^ 0x5412;
  const setze = (x, y, i) => { feld[y][x] = (bits >>> i) & 1; fest[y][x] = 1; };

  for (let i = 0; i <= 5; i++) setze(8, i, i);
  setze(8, 7, 6);
  setze(8, 8, 7);
  setze(7, 8, 8);
  for (let i = 9; i < 15; i++) setze(14 - i, 8, i);
  for (let i = 0; i < 8; i++) setze(n - 1 - i, 8, i);
  for (let i = 8; i < 15; i++) setze(8, n - 15 + i, i);
  feld[n - 8][8] = 1;
  fest[n - 8][8] = 1;
}

function zeichneDaten(feld, fest, folge) {
  const n = feld.length;
  let i = 0;
  for (let rechts = n - 1; rechts >= 1; rechts -= 2) {
    if (rechts === 6) rechts = 5;
    const aufwaerts = ((rechts + 1) & 2) === 0;
    for (let k = 0; k < n; k++) {
      const y = aufwaerts ? n - 1 - k : k;
      for (const x of [rechts, rechts - 1]) {
        if (fest[y][x] || i >= folge.length * 8) continue;
        feld[y][x] = (folge[i >> 3] >>> (7 - (i & 7))) & 1;
        i++;
      }
    }
  }
}

const MASKEN = [
  (x, y) => (x + y) % 2,
  (x, y) => y % 2,
  (x) => x % 3,
  (x, y) => (x + y) % 3,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
  (x, y) => ((x * y) % 2) + ((x * y) % 3),
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2,
];

function maskiere(feld, fest, m) {
  const n = feld.length;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!fest[y][x] && MASKEN[m](x, y) === 0) feld[y][x] ^= 1;
  }
}

function strafpunkte(feld) {
  const n = feld.length;
  let summe = 0;
  let dunkle = 0;
  for (const holen of [(a, b) => feld[a][b], (a, b) => feld[b][a]]) {
    for (let a = 0; a < n; a++) {
      let lauf = 0;
      let zeile = '';
      for (let b = 0; b < n; b++) {
        lauf = b > 0 && holen(a, b) === holen(a, b - 1) ? lauf + 1 : 1;
        if (lauf === 5) summe += 3;
        else if (lauf > 5) summe++;
        zeile += holen(a, b);
      }
      for (const muster of ['10111010000', '00001011101']) {
        for (let p = zeile.indexOf(muster); p >= 0; p = zeile.indexOf(muster, p + 1)) summe += 40;
      }
    }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    dunkle += feld[y][x];
    if (x + 1 < n && y + 1 < n) {
      const s = feld[y][x] + feld[y][x + 1] + feld[y + 1][x] + feld[y + 1][x + 1];
      if (s === 0 || s === 4) summe += 3;
    }
  }
  return summe + Math.floor(Math.abs((dunkle * 100) / (n * n) - 50) / 5) * 10;
}
