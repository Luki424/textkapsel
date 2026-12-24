// Testserver fürs Heimnetz, veröffentlicht nichts.
// Start: node testserver.mjs [eigene IP-Adresse]
import { createServer } from 'node:http';
import { readFile, appendFile } from 'node:fs/promises';
import { readdirSync } from 'node:fs';
import { createSocket } from 'node:dgram';
import { fileURLToPath } from 'node:url';
import { LAENGEN } from './schritt0/testlink.js';

const PORT = 8043;
const PFAD = '/textkapsel/'; // gleicher Pfad wie später auf GitHub Pages
const TYPEN = { html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', txt: 'text/plain', svg: 'image/svg+xml', woff2: 'font/woff2' };

// Feste Liste statt Dateizugriff nach Pfad: andere Dateien sind nicht erreichbar.
const DATEIEN = new Map([
  ['', 'index.html'],
  ['l/', 'l/index.html'],
  ['schritt0/', 'schritt0/index.html'],
  ['schritt2/', 'schritt2/index.html'],
  ...['schritt0/codes.html', 'schritt0/testlink.js', 'schritt2/start.html',
    'schritt2/pruefung.js', 'schritt2/pruefwerte.json', 'stil.css', 'tafel.css', 'symbol.svg', 'seite.js', 'tafel.js', 'tafelseite.js', 'aufkleber.css', 'aufkleber.js', 'aufkleberseite.js', 'funde.js', 'helfer.js', 'absaetze.js', 'stimme.js', 'rechnen.css', 'rechnen.js', 'rechenanzeige.js', 'standort.js', 'bausteine.js', 'bausteine/patzercode.js', 'bausteine/ortscode.js', 'bausteine/kontopruefung.js', 'bausteine/bankliste.js', 'bausteine/ibanretter.js', 'bausteine/physikveto.js', 'bausteine/befundcode.js', 'dienst.js', 'l/dienst.js', 'blitz/starttext.txt', 'sms.js', 'wahl.js', 'vorlagen.js', 'schrift/lexend.woff2', 'schrift/source-sans-3.woff2', 'arbeiter.js', 'code.js', 'link.js', 'basis43.js', 'qr.js', 'kapsel.js', 'vorwissen.txt', 'test/heizung.txt', 'test/stromausfall.txt',
    ...readdirSync(new URL('test/fremd/', import.meta.url)).filter((n) => n.endsWith('.txt')).map((n) => `test/fremd/${n}`),
  ].map((datei) => [datei, datei]),
]);

const ganz = (n) => Number.isInteger(n) && n >= 0 && n < 1000000;
const zahl = (n) => Number.isFinite(n) && n >= 0 && n < 1000000;
const text = (t) => String(t ?? '').slice(0, 300);

// Je Schritt: Welche Meldungen vom Handy sind gültig, und was wird davon gespeichert?
const MELDUNGEN = {
  schritt0: (m) => ['ok', 'abgeschnitten', 'veraendert', 'fehlt', 'nicht_erkannt'].includes(m.status)
    && ganz(m.laenge) && ganz(m.heil) && (m.soll === null || LAENGEN.includes(m.soll))
    && { status: m.status, soll: m.soll, laenge: m.laenge, heil: m.heil },
  schritt2: (m) => ganz(m.anzahl) && zahl(m.lernzeit) && zahl(m.packzeit) && zahl(m.lesezeit) && Array.isArray(m.fehler)
    && { anzahl: m.anzahl, lernzeit: m.lernzeit, packzeit: m.packzeit, lesezeit: m.lesezeit, fehler: m.fehler.slice(0, 50).map(text) },
};
const ergebnisse = { schritt0: [], schritt2: [] };

/** Adresse der Netzwerkkarte mit der Standardroute. Es wird dabei nichts gesendet. */
function eigeneAdresse() {
  return new Promise((fertig, fehler) => {
    const s = createSocket('udp4');
    s.once('error', fehler);
    s.connect(9, '192.0.2.1', () => { const { address } = s.address(); s.close(); fertig(address); });
  });
}

async function lies(anfrage) {
  let inhalt = '';
  for await (const stueck of anfrage) {
    inhalt += stueck;
    if (inhalt.length > 20000) throw new Error('Meldung zu lang');
  }
  return JSON.parse(inhalt);
}

const ip = process.argv[2] ?? await eigeneAdresse();
const basis = `http://${ip}:${PORT}${PFAD}`;

const server = createServer(async (anfrage, antwort) => {
  const sende = (code, typ, inhalt) => {
    antwort.writeHead(code, { 'content-type': `${typ}; charset=utf-8`, 'cache-control': 'no-store' });
    antwort.end(inhalt);
  };
  const json = (wert) => sende(200, 'application/json', JSON.stringify(wert));
  try {
    const pfad = anfrage.url.split('?')[0];
    if (pfad === '/') {
      antwort.writeHead(302, { location: basis });
      return antwort.end();
    }
    const name = pfad.startsWith(PFAD) ? pfad.slice(PFAD.length) : null;
    if (name === 'adresse') return json({ basis });
    const schritt = /^ergebnisse\/(schritt[02])$/.exec(name ?? '')?.[1];
    if (schritt && anfrage.method === 'POST') {
      const m = await lies(anfrage);
      const geprueft = m && MELDUNGEN[schritt](m);
      if (!geprueft) return sende(400, 'text/plain', 'Ungültige Meldung');
      const meldung = { zeit: new Date().toISOString(), ...geprueft, browser: text(m.browser) };
      ergebnisse[schritt].push(meldung);
      await appendFile(fileURLToPath(new URL(`${schritt}/ergebnisse.jsonl`, import.meta.url)), JSON.stringify(meldung) + '\n');
      console.log(schritt, JSON.stringify(meldung));
      return json({ gespeichert: true });
    }
    if (schritt) return json(ergebnisse[schritt]);
    if (DATEIEN.has(name)) {
      const datei = DATEIEN.get(name);
      return sende(200, TYPEN[datei.split('.').pop()], await readFile(new URL(datei, import.meta.url)));
    }
    sende(404, 'text/plain', 'Nicht gefunden');
  } catch (fehler) {
    console.error(fehler.message);
    sende(400, 'text/plain', 'Fehlerhafte Anfrage');
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Seite:      ${basis}`);
  console.log(`Schritt 0:  ${basis}schritt0/codes.html`);
  console.log(`Schritt 2:  ${basis}schritt2/start.html`);
});
