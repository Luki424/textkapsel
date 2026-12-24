// Hält die Blitzseite auf dem Gerät bereit, damit sie auch ohne Netz läuft. Erzeugt von blitz-anlegen.mjs.
// Das Fach heißt absichtlich nicht „textkapsel-…“: Solche Fächer räumt der Dienst der großen Seite weg.
const EIGENE = 'blitzkapsel-';
const SUMME = '85d37f7cc0534998dcf1df337d20c3e5cbcd4b5dc3aa4a5e6f5c56f1bfb0babe';
const FACH = EIGENE + SUMME.slice(0, 12);

/** Passt die Seite nicht zur Summe, bleibt es bei der bisherigen Fassung. */
async function richteEin() {
  const antwort = await fetch('./', { cache: 'no-cache' });
  const summe = new Uint8Array(await crypto.subtle.digest('SHA-256', await antwort.clone().arrayBuffer()));
  if (!antwort.ok || Array.from(summe, (b) => b.toString(16).padStart(2, '0')).join('') !== SUMME) throw new Error('Die Seite passt nicht zu diesem Dienst');
  await (await caches.open(FACH)).put('./', antwort);
  await skipWaiting();
}

async function raeumeAuf() {
  const namen = await caches.keys();
  await Promise.all(namen.filter((n) => n.startsWith(EIGENE) && n !== FACH).map((n) => caches.delete(n)));
}

const liefere = async (anfrage) => (await (await caches.open(FACH)).match('./')) ?? fetch(anfrage);

addEventListener('install', (e) => e.waitUntil(richteEin()));
addEventListener('activate', (e) => e.waitUntil(raeumeAuf()));
addEventListener('fetch', (e) => {
  const { origin, pathname } = new URL(e.request.url);
  if (e.request.method === 'GET' && origin + pathname === registration.scope) e.respondWith(liefere(e.request));
});
