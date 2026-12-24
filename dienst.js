// Hält die Seite auf dem Gerät bereit, damit sie auch ohne Netz läuft.
// Diese Liste schreibt dienst-anlegen.mjs. Eine neue Liste ist eine neue Fassung der Seite.
const FASSUNG = 'a96e7b6cf779';
const DATEIEN = {
  '': 'd0d058d8b585fed1318cd9df40d1b1f33a0cce875b1d55f45ef85f3e4c77651a',
  'stil.css': '8508c79d442444ac54ce4d31f945f5a0d0d47f1eb011935379724ba672ce9c8b',
  'tafel.css': '40700e2accefe1a66b44afb9441498b9e64ee85c5a892fb762a2d439615048d0',
  'symbol.svg': 'e761356823065ba24e32ded342205fb364d8622f50cbb56d7230791c9412331a',
  'seite.js': '9d883e2572747cd1fecd1b3f53dfb6dc66e2efa7aa51cc408eaff0e947f6106d',
  'tafel.js': 'eb54644c336fb8582e7a409da72d5754e4e54924e91501cf9e1e87f44ec31968',
  'tafelseite.js': '2b7c2f9379fc8e5149b80e7044a2fd42ea1880ba64d2ba864c82432644a8df4d',
  'stimme.js': '1383b1652338243fe0b5862984ed408ece22ce64aa2dbf50277336bbe23eaece',
  'standort.js': '63da688c19ce01ba9310a444dcb783516f444baedbe16fe835ea45a1959d92d2',
  'bausteine.js': '28e552b9ee418dccede580319754d48dd0a65f963d4d8c43cd2c5195be990366',
  'bausteine/patzercode.js': 'a9afc08ca325c1727232339cf1a33a457b887bafabde4fd4da8964fb24b27493',
  'bausteine/ortscode.js': '9f6ed12f7b8f3f592ad6a6cedfff72107eba7b8b4bda83237be8dada9e75e432',
  'bausteine/kontopruefung.js': '6bf39ccb2876e4594e4b149ccc6205325e3529d2d1bb747f6b326577df34e3ec',
  'bausteine/bankliste.js': '2a62b4dd76941e045eab2ac89ea80be983e0d9e22b4700c4fd31c1f032e41ea3',
  'bausteine/ibanretter.js': 'df49708c14e849cb9da300e467b0da3f462880e60a260cf8c2ddea5ec18c6b77',
  'bausteine/physikveto.js': '55349a90c3fb0f9a3eb33452a098bf346a9b3fa4e7968c662117ed29c596a666',
  'bausteine/befundcode.js': 'a3e4e11d62d46f55bb6081f062de92249aa8917b7e6c444ce114daf4878091aa',
  'arbeiter.js': '24b383e0778747b87eac5e5b20e640e6271102e4ad1a70eab9fca0e5646b68cd',
  'code.js': 'd627cea052a5ef5084b0c244258572a5dfb824a7880ab4127d303db0608ee138',
  'basis43.js': '9e9c4db0eb5d39be739245746e1fd2c3c310aaf555742fb398f7713e0a08bd01',
  'qr.js': '95904cfc375e5a0a00c71f6a6f3da71711054f2dcb2a49659c78f613550f9672',
  'kapsel.js': '878ac64a49e179dd214043825ffcfd3029eef7cf2a880538d47f37a352915a9f',
  'vorwissen.txt': '98dd877b2875ff1cdce304388dab02463611af2ae34d6266a785293c483070d0',
};
// --- Ende der Liste ---

// Der Speicher gilt für alle Seiten unter luki424.github.io, deshalb nur eigene Fächer anfassen.
const EIGENE = 'textkapsel-';
const FACH = EIGENE + FASSUNG;

async function pruefsumme(antwort) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', await antwort.arrayBuffer()));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Legt alle Dateien ab. Passt eine nicht zur Liste, bleibt es bei der bisherigen Fassung. */
async function richteEin() {
  const fach = await caches.open(FACH);
  await Promise.all(Object.entries(DATEIEN).map(async ([name, soll]) => {
    const antwort = await fetch(name || './', { cache: 'no-cache' });
    if (!antwort.ok || await pruefsumme(antwort.clone()) !== soll) throw new Error(`${name || 'index.html'} passt nicht zur Liste`);
    await fach.put(name || './', antwort);
  }));
}

async function raeumeAuf() {
  const namen = await caches.keys();
  await Promise.all(namen.filter((n) => n.startsWith(EIGENE) && n !== FACH).map((n) => caches.delete(n)));
}

async function liefere(name, anfrage) {
  const fach = await caches.open(FACH);
  return await fach.match(name || './', { ignoreVary: true }) ?? fetch(anfrage);
}

addEventListener('install', (e) => e.waitUntil(richteEin()));
addEventListener('activate', (e) => e.waitUntil(raeumeAuf()));
addEventListener('message', (e) => { if (e.data === 'übernimm') skipWaiting(); });
addEventListener('fetch', (e) => {
  const { origin, pathname } = new URL(e.request.url);
  const wurzel = new URL(registration.scope);
  if (e.request.method !== 'GET' || origin !== wurzel.origin || !pathname.startsWith(wurzel.pathname)) return;
  const name = pathname.slice(wurzel.pathname.length).replace(/^index\.html$/, '');
  if (Object.hasOwn(DATEIEN, name)) e.respondWith(liefere(name, e.request));
});
