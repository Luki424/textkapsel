// Hält die Seite auf dem Gerät bereit, damit sie auch ohne Netz läuft.
// Diese Liste schreibt dienst-anlegen.mjs. Eine neue Liste ist eine neue Fassung der Seite.
const FASSUNG = '9ab3a7eebdd1';
const DATEIEN = {
  '': 'e5d826af330c16a66ee3d3bf2d352db9621b0ab6803b128514a35dce72ce0465',
  'stil.css': 'ecca84bb6c7cb9d6647893e28fee7c60c0155c3878e973b6aff1bc3cb27d04f0',
  'tafel.css': 'ccf13c978b18c20117f562c4024db65659ac0619ea08c649e55b3ed463a276c9',
  'symbol.svg': 'e761356823065ba24e32ded342205fb364d8622f50cbb56d7230791c9412331a',
  'seite.js': '2b0f97ea798886534804cb5395d11a0f4de36765dba71fd7e3e14279216745fe',
  'tafel.js': 'a00bcc48af8f5a5351f7429f6f9a1e01c5d3e564c97b9f89e4fbf04bf03b35ce',
  'tafelseite.js': '3e4814e012b0ea5f45a2127c6a4121ef1f62062875a1191e22b216047a701ca6',
  'aufkleber.css': '6e88acb8d2a3ff597780866fb21ef3adcfb0e38f2c1d44e4413ab4787355ee4f',
  'aufkleber.js': 'fb4e824e015ab22fbdc4395f6fd4227dba8ab18171125bf5c75598770f79c07b',
  'aufkleberseite.js': 'c7c10534975accf98a1eb3124c8fdb553273f73885a10b7e4095dd61a3cb75ef',
  'funde.js': '59d43146d4fc44be1fa34acb36ab5af2f330bba3b4090788aa90a08dbded8c02',
  'helfer.js': '56059007f29542ad0b80c0fea6abb938ec290916ac0462d1686b231d5b5457dd',
  'absaetze.js': '41ca5f6284d46cf94b2bcc7569c87c4413394f4e8672137109eda664813aa721',
  'stimme.js': '1383b1652338243fe0b5862984ed408ece22ce64aa2dbf50277336bbe23eaece',
  'rechnen.css': '4ed9db4ea0a9c444b8247fc276457e1fb4241b26e2a3ff7018cfc5973c463016',
  'rechnen.js': 'a88acfe61f9e8803e8adbeee665123849a75aa447881586ba5887759a409b4ff',
  'rechenanzeige.js': '1a4390d1b5b0a1c7e99798d89d46f21c6f1b62868ba2275a001bb2ad01be91a4',
  'standort.js': '63da688c19ce01ba9310a444dcb783516f444baedbe16fe835ea45a1959d92d2',
  'bausteine.js': '28e552b9ee418dccede580319754d48dd0a65f963d4d8c43cd2c5195be990366',
  'bausteine/patzercode.js': 'a9afc08ca325c1727232339cf1a33a457b887bafabde4fd4da8964fb24b27493',
  'bausteine/ortscode.js': '9f6ed12f7b8f3f592ad6a6cedfff72107eba7b8b4bda83237be8dada9e75e432',
  'bausteine/kontopruefung.js': '6bf39ccb2876e4594e4b149ccc6205325e3529d2d1bb747f6b326577df34e3ec',
  'bausteine/bankliste.js': '2a62b4dd76941e045eab2ac89ea80be983e0d9e22b4700c4fd31c1f032e41ea3',
  'bausteine/ibanretter.js': 'df49708c14e849cb9da300e467b0da3f462880e60a260cf8c2ddea5ec18c6b77',
  'bausteine/physikveto.js': '55349a90c3fb0f9a3eb33452a098bf346a9b3fa4e7968c662117ed29c596a666',
  'bausteine/befundcode.js': 'a3e4e11d62d46f55bb6081f062de92249aa8917b7e6c444ce114daf4878091aa',
  'arbeiter.js': 'eb5fa63954cff6b7d0394cd34744956abf8f743a44a148b643022a2aad617d91',
  'code.js': '435e99f394292d38af4be977309a68e5e9e916a3e7f7fde5e839e1e4d361530b',
  'link.js': 'dc56dcd17ec6ec69ce6789c33521e228f5d1ad158d20491b25e2001c0b475efb',
  'basis43.js': '9e9c4db0eb5d39be739245746e1fd2c3c310aaf555742fb398f7713e0a08bd01',
  'qr.js': '95904cfc375e5a0a00c71f6a6f3da71711054f2dcb2a49659c78f613550f9672',
  'kapsel.js': '878ac64a49e179dd214043825ffcfd3029eef7cf2a880538d47f37a352915a9f',
  'vorwissen.txt': '98dd877b2875ff1cdce304388dab02463611af2ae34d6266a785293c483070d0',
  'blitz/starttext.txt': 'fdc674766878e6ab1b1a26cbd36448131c4008221fe6e2123c45818724374bfa',
  'l/': 'efaa2ecd56d61b6b8b25117bfa2433ddcde1dcc566d603cfc197a685be0d3d1a',
  'sms.js': '43e0c393d79a70e2899ed0617f4cbd2214b434d60528c5180feeba14a6af083e',
  'wahl.js': '785383cd89a52671c7e29353fec703afd3791f937ac383fe9001003a2ccda031',
  'vorlagen.js': '3833fd6207688030d7d54289563ec0f9bb63913d6b83a28672cacec9cfe24337',
  'schrift/lexend.woff2': 'b7e7538f59bff1812841d7627f8e49e70fe86438f9f7b397a028c0d05301c874',
  'schrift/source-sans-3.woff2': '19143dca075972bc84e3fd9eab7416dd40cc565dccb2435a044bdfabe060c7d5',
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
