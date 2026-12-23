// Bytes als Zeichen, die im Link erlaubt und im QR-Code besonders sparsam sind.
// Die Bytes werden als eine große Zahl gelesen. Eine 1 davor bewahrt führende Nullen.

const ZEICHEN = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ$*+-./:';

/** Das letzte Zeichen ist nie ein Satzzeichen, weil manche Apps Satzzeichen am Linkende abschneiden. */
export function alsText(bytes) {
  let zahl = BigInt('0x1' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(''));
  let text = ZEICHEN[Number(zahl % 36n)];
  for (zahl /= 36n; zahl > 0n; zahl /= 43n) text = ZEICHEN[Number(zahl % 43n)] + text;
  return text;
}

export function alsBytes(text) {
  let zahl = 0n;
  for (let i = 0; i < text.length; i++) {
    const letztes = i === text.length - 1;
    const wert = ZEICHEN.indexOf(text[i]);
    if (wert < 0 || (letztes && wert > 35)) throw new Error('Die Kapsel ist beschädigt.');
    zahl = zahl * (letztes ? 36n : 43n) + BigInt(wert);
  }
  const hex = zahl.toString(16);
  if (!/^1([0-9a-f]{2})*$/.test(hex)) throw new Error('Die Kapsel ist beschädigt.');
  return Uint8Array.from(hex.slice(1).match(/../g) ?? [], (h) => parseInt(h, 16));
}
