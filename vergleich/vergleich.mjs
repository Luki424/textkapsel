// Vergleicht die Textkapsel mit LZMA, zstd und brotli, jeweils allein und mit demselben Vorwissen.
//   node vergleich/vergleich.mjs holen    lädt die 40 Texte aus ergebnis.json noch einmal, langsam, rund drei Minuten
//   node vergleich/vergleich.mjs          misst sie; braucht die Programme xz und brotli (bei Git für Windows dabei)
// Die Texte stehen unter CC BY-SA und liegen deshalb nicht im Projekt, nur Titel, Fassung und Prüfsumme.
//
// Auswahl, vor dem Messen festgelegt: alle Seiten „Kochbuch/ …“ aus Wikibooks und alle „Brauchbaren Artikel“ aus Wikivoyage,
// Titel nach SHA-256 sortiert, je Quelle die ersten 20 mit mindestens 400 Zeichen. Über 2.500 Zeichen wird am Absatz gekürzt.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as zlib from 'node:zlib';
import { Kapsel } from '../kapsel.js';

const pfad = (name) => fileURLToPath(new URL(name, import.meta.url));
const ERGEBNIS = pfad('ergebnis.json');
const TEXTE = pfad('texte.json');
const VORWISSEN = pfad('../vorwissen.txt');
const V = readFileSync(VORWISSEN);
const c = zlib.constants;
const liste = JSON.parse(readFileSync(ERGEBNIS, 'utf8'));

// --- Texte holen ---

function saeubere(text) {
  let t = text.replace(/^=+\s*(.*?)\s*=+$/gm, '$1').replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (t.length > 2500) {
    t = t.slice(0, 2500);
    const absatz = t.lastIndexOf('\n');
    t = (absatz >= 400 ? t.slice(0, absatz) : t.slice(0, t.lastIndexOf('. ') + 1)).trim();
  }
  return t;
}

async function hole({ quelle, titel }) {
  const frage = new URLSearchParams({ action: 'query', format: 'json', formatversion: 2, maxlag: 5, prop: 'extracts', explaintext: 1, titles: titel });
  for (let versuch = 0; versuch < 6; versuch++) {
    const r = await fetch(`https://${quelle}/w/api.php?${frage}`, { headers: { 'user-agent': 'Textvergleich/1.0 (Messskript)' } });
    const antwort = r.ok ? await r.json() : null;
    if (antwort && !antwort.error) return saeubere(antwort.query.pages[0].extract ?? '');
    await new Promise((f) => setTimeout(f, 1000 * Math.min(Number(r.headers.get('retry-after')) || 30, 90)));
  }
  throw new Error(`${quelle} antwortet nicht`);
}

// --- Packer: beste Einstellungen, ohne Kennung und Prüfsumme. Jede Packung wird zur Kontrolle ausgepackt. ---

function pruefe(ausgepackt, text, name) {
  if (!Buffer.from(ausgepackt).equals(text)) throw new Error(`${name} liefert einen anderen Text`);
}

function brotli(t) {
  const packe = (art) => zlib.brotliCompressSync(t, { params: { [c.BROTLI_PARAM_QUALITY]: 11, [c.BROTLI_PARAM_LGWIN]: 24, [c.BROTLI_PARAM_MODE]: art, [c.BROTLI_PARAM_SIZE_HINT]: t.length } });
  const [a, b] = [packe(c.BROTLI_MODE_TEXT), packe(c.BROTLI_MODE_GENERIC)];
  const kurz = a.length < b.length ? a : b;
  pruefe(zlib.brotliDecompressSync(kurz), t, 'brotli');
  return kurz.length;
}

function brotliMit(t) {
  const p = execFileSync('brotli', ['-q', '11', '-w', '24', '-D', VORWISSEN, '-c'], { input: t });
  pruefe(execFileSync('brotli', ['-d', '-D', VORWISSEN, '-c'], { input: p }), t, 'brotli mit Vorwissen');
  return p.length;
}

function zstd(t, dictionary) {
  const mit = dictionary && { dictionary };
  const p = zlib.zstdCompressSync(t, { params: { [c.ZSTD_c_compressionLevel]: 22, [c.ZSTD_c_checksumFlag]: 0, [c.ZSTD_c_contentSizeFlag]: 0 }, ...mit });
  pruefe(zlib.zstdDecompressSync(p, mit), t, 'zstd');
  return p.length - 4; // die Kennung zählt nicht
}

const xz = (t, filter, ...mehr) => execFileSync('xz', [...mehr, '--format=raw', `--${filter}`, '-c'], { input: t });
const FILTER = [0, 1, 2, 3, 4].flatMap((lc) => [0, 1].map((pb) => `lzma1=preset=9e,lc=${lc},lp=0,pb=${pb},dict=1MiB`));
const LEER = new Map(FILTER.map((f) => [f, xz(Buffer.alloc(0), f).length])); // die Endmarke zählt nicht
const NUR_VORWISSEN = new Map(FILTER.map((f) => [f, xz(V, f).length]));

function lzma(t) {
  return Math.min(...FILTER.map((f) => {
    const p = xz(t, f);
    pruefe(xz(p, f, '-d'), t, 'LZMA');
    return p.length - LEER.get(f);
  }));
}

/** xz nimmt kein Vorwissen an. Gemessen wird, um wie viel es wächst, wenn der Text dahinter steht. */
const lzmaMit = (t) => Math.min(...FILTER.map((f) => xz(Buffer.concat([V, t]), f).length - NUR_VORWISSEN.get(f)));

const kapsel = new Kapsel(V);
function textkapsel(t) {
  const p = kapsel.packe(t.toString());
  pruefe(Buffer.from(kapsel.entpacke(p)), t, 'Textkapsel');
  return p.length; // mit Länge und Prüfsumme
}

const PACKER = { lzma, zstd: (t) => zstd(t), brotli, 'lzma+': lzmaMit, 'zstd+': (t) => zstd(t, V), 'brotli+': brotliMit, textkapsel };

// --- Ablauf ---

if (process.argv[2] === 'holen') {
  const texte = {};
  let anders = 0;
  for (const eintrag of liste) {
    const text = await hole(eintrag);
    if (createHash('sha256').update(text).digest('hex') !== eintrag.sha256) { anders++; console.log(`seither geändert: ${eintrag.titel}`); }
    texte[eintrag.titel] = text;
    await new Promise((f) => setTimeout(f, 2500));
  }
  writeFileSync(TEXTE, JSON.stringify(texte, null, 1));
  console.log(`${liste.length} Texte geholt, ${anders} davon seither geändert.`);
} else {
  const texte = JSON.parse(readFileSync(TEXTE, 'utf8'));
  for (const eintrag of liste) {
    const t = Buffer.from(texte[eintrag.titel]);
    eintrag.bytes = { original: t.length, ...Object.fromEntries(Object.entries(PACKER).map(([name, packe]) => [name, packe(t)])) };
  }
  if (process.argv[2] === 'speichern') writeFileSync(ERGEBNIS, `[\n${liste.map((e) => ` ${JSON.stringify(e)}`).join(',\n')}\n]\n`);
  const summe = (name) => liste.reduce((s, e) => s + e.bytes[name], 0);
  console.log(`${liste.length} Texte, ${summe('original')} Bytes. Ein + heißt: mit demselben Vorwissen.`);
  for (const name of Object.keys(PACKER)) {
    const kleiner = liste.filter((e) => e.bytes.textkapsel < e.bytes[name]).length;
    console.log(`${name.padEnd(11)}${String(summe(name)).padStart(7)} Bytes${name === 'textkapsel' ? '' : `, Textkapsel ${((1 - summe('textkapsel') / summe(name)) * 100).toFixed(1)} % kleiner, bei ${kleiner} von ${liste.length} Texten`}`);
  }
}
