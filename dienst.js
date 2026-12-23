// Hält die Seite auf dem Gerät bereit, damit sie auch ohne Netz läuft.
// Diese Liste schreibt dienst-anlegen.mjs. Eine neue Liste ist eine neue Fassung der Seite.
const FASSUNG = 'ba6962787332';
const DATEIEN = {
  '': '1477d3f37d82fb0cf7b380622ff9d6d10505ae2bb994d06a637bd3c981ea9b4b',
  'stil.css': '5ff52fe1a399ad6ad5faddbb1920453ff0810beed9a0bdc262ceb155325b0fca',
  'symbol.svg': 'e761356823065ba24e32ded342205fb364d8622f50cbb56d7230791c9412331a',
  'seite.js': '630d3ae9fc104e802a9390799dddff2a36b7786168a8ee330234e92c4cebeced',
  'stimme.js': '1383b1652338243fe0b5862984ed408ece22ce64aa2dbf50277336bbe23eaece',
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
