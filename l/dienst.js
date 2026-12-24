// Hält die Blitzseite auf dem Gerät bereit, damit sie auch ohne Netz läuft. Erzeugt von blitz-anlegen.mjs.
// Das Fach heißt absichtlich nicht „textkapsel-…“: Solche Fächer räumt der Dienst der großen Seite weg.
const EIGENE = 'blitzkapsel-';
const SUMME = 'bdc0aff81474d1900310bb1b6f19dd15a6896b0be4ad5c2600ab3ce3720bdf37';
const FACH = EIGENE + SUMME.slice(0, 12);

async function passt(antwort) {
  const summe = new Uint8Array(await crypto.subtle.digest('SHA-256', await antwort.clone().arrayBuffer()));
  return antwort.ok && Array.from(summe, (b) => b.toString(16).padStart(2, '0')).join('') === SUMME;
}

/** Der Browser hat die Seite gerade erst geladen, also zuerst von dort. Das spart langsamen Netzen einen zweiten Abruf. */
async function holeSeite() {
  for (const cache of ['force-cache', 'no-cache']) {
    const antwort = await fetch('./', { cache });
    if (await passt(antwort)) return antwort;
  }
  throw new Error('Die Seite passt nicht zu diesem Dienst'); // dann bleibt es bei der bisherigen Fassung
}

async function richteEin() {
  const antwort = await holeSeite();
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
