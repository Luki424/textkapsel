// Start: node --test test/dienst.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { kopf } from '../dienst-anlegen.mjs';

const lies = (pfad) => readFileSync(new URL(`../${pfad}`, import.meta.url));
const quelle = lies('dienst.js').toString();
const BASIS = 'https://luki424.github.io/textkapsel/';

/** Führt dienst.js mit nachgebautem Browser aus. `netz` liefert zu einem Dateinamen den Inhalt. */
function starte(netz, lager = new Map()) {
  const hoert = {};
  const geholt = [];
  let uebernommen = false;
  const welt = {
    URL, Response, Uint8Array, crypto,
    location: new URL('dienst.js', BASIS),
    registration: { scope: BASIS },
    addEventListener: (was, tue) => { hoert[was] = tue; },
    skipWaiting: () => { uebernommen = true; },
    fetch: async (adresse) => {
      const url = new URL(adresse.url ?? adresse, BASIS).href;
      geholt.push(url);
      const inhalt = netz(url.slice(BASIS.length));
      if (inhalt === undefined) throw new TypeError('Failed to fetch');
      return new Response(inhalt);
    },
    caches: {
      open: async (name) => {
        if (!lager.has(name)) lager.set(name, new Map());
        const fach = lager.get(name);
        return { put: async (a, r) => { fach.set(new URL(a, BASIS).href, r); }, match: async (a) => fach.get(new URL(a, BASIS).href)?.clone() };
      },
      keys: async () => [...lager.keys()],
      delete: async (name) => lager.delete(name),
    },
  };
  runInNewContext(quelle, welt);
  const melde = async (was, mehr = {}) => {
    let warte;
    hoert[was]({ ...mehr, waitUntil: (p) => { warte = p; }, respondWith: (p) => { warte = p; } });
    return warte;
  };
  return { melde, lager, geholt, hole: (pfad, method = 'GET') => melde('fetch', { request: { url: new URL(pfad, BASIS).href, method } }), uebernommen: () => uebernommen };
}
const richtig = (name) => lies(/^$|\/$/.test(name) ? `${name}index.html` : name);

test('die Liste in dienst.js passt zu den Dateien (sonst: node dienst-anlegen.mjs)', () => {
  assert.ok(quelle.startsWith(kopf()), 'Eine Datei hat sich geändert. Führe `node dienst-anlegen.mjs` aus.');
});

// GitHub liefert LF aus. Stehen auf dem PC andere Zeilenenden, passt keine Prüfsumme und die Seite läuft nie ohne Netz.
test('keine Textdatei der Liste hat Windows-Zeilenenden', () => {
  for (const [, name] of quelle.matchAll(/^ {2}'([^']*)': '/gm)) {
    if (/\.(woff2|txt)$/.test(name)) continue; // die sind in .gitattributes vor jeder Änderung geschützt
    assert.ok(!richtig(name).includes('\r\n'), `${name || 'index.html'} hat CRLF. Speichere die Datei mit LF und führe node dienst-anlegen.mjs aus.`);
  }
});

test('alles, was die Seite lädt, steht in der Liste', () => {
  const gefunden = new Set();
  const sammle = (name) => {
    if (gefunden.has(name)) return;
    gefunden.add(name);
    if (!/\.(html|css|js)$/.test(name)) return;
    const muster = /(?:src|href)="([\w.-]+\.\w+)"|(?:from|Worker\(|fetch\()\s*'(?:\.\/)?([\w.-]+\.\w+)'|url\(([\w./-]+)\)/g;
    for (const [, a, b, c] of lies(name).toString().matchAll(muster)) sammle(a ?? b ?? c);
  };
  sammle('index.html');
  assert.ok(gefunden.has('vorwissen.txt') && gefunden.has('stimme.js') && gefunden.has('schrift/lexend.woff2'), [...gefunden].join());
  for (const name of gefunden) assert.ok(quelle.includes(`'${name === 'index.html' ? '' : name}': '`), name);
});

test('nach dem Einrichten kommt alles ohne Netz, Byte für Byte', async () => {
  let netz = true;
  const d = starte((name) => (netz ? richtig(name) : undefined));
  await d.melde('install');
  netz = false;
  for (const [pfad, name] of [['', 'index.html'], ['index.html', 'index.html'], ['#1ABC', 'index.html'], ['?x=1', 'index.html'], ['vorwissen.txt', 'vorwissen.txt'], ['kapsel.js', 'kapsel.js'], ['l/', 'l/index.html'], ['l/#2ABC', 'l/index.html']]) {
    const antwort = await d.hole(pfad);
    assert.deepEqual(Buffer.from(await antwort.arrayBuffer()), lies(name), pfad);
  }
});

test('eine veränderte Datei verhindert das Einrichten', async () => {
  const d = starte((name) => (name === 'vorwissen.txt' ? Buffer.concat([lies(name), Buffer.from(' ')]) : richtig(name)));
  await assert.rejects(d.melde('install'));
});

test('andere Seiten und Anfragen bleiben unberührt', async () => {
  const d = starte(richtig);
  await d.melde('install');
  for (const pfad of ['schritt2/', 'toString', 'https://luki424.github.io/anderes/seite.js', 'https://example.org/seite.js']) {
    assert.equal(await d.hole(pfad), undefined, pfad);
  }
  assert.equal(await d.hole('seite.js', 'POST'), undefined);
});

test('ist der Speicher geleert, hilft das Netz', async () => {
  const d = starte(richtig);
  assert.equal(await (await d.hole('seite.js')).text(), lies('seite.js').toString());
});

test('beim Wechsel verschwinden nur die eigenen alten Fassungen', async () => {
  const d = starte(richtig, new Map([['textkapsel-alt', new Map()], ['gedankenknopf-1', new Map()]]));
  await d.melde('install');
  await d.melde('activate');
  assert.equal(d.lager.size, 2);
  assert.ok(d.lager.has('gedankenknopf-1') && !d.lager.has('textkapsel-alt'));
});

test('eine neue Fassung übernimmt erst, wenn die Seite es sagt', async () => {
  const d = starte(richtig);
  await d.melde('install');
  assert.equal(d.uebernommen(), false);
  await d.melde('message', { data: 'übernimm' });
  assert.equal(d.uebernommen(), true);
});

test('der Testserver liefert alles aus, was der Dienst ablegt', () => {
  const server = lies('testserver.mjs').toString();
  for (const [, name] of quelle.matchAll(/^ {2}'([^']+)': '/gm)) assert.ok(server.includes(`'${name}'`), name);
});
