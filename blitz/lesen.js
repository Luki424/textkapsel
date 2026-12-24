// Die Blitzseite: zeigt den Text aus dem Link, liest ihn vor und bleibt danach auf dem Gerät.
// blitz-anlegen.mjs packt diese Datei samt den eingebundenen in l/index.html.
import { Kapsel } from '../kapsel.js';
import { lies } from '../link.js';
import { deutsche, nurOnline, abschnitte } from '../stimme.js';
import { gliedere } from '../absaetze.js';

const $ = (id) => document.getElementById(id);
const neu = (art, ...inhalt) => { const e = document.createElement(art); e.append(...inhalt); return e; }; // immer als Text, nie als HTML
let text = '';

function zeige() {
  $('text').replaceChildren(...gliedere(text, neu));
  document.title = text.trim().split('\n')[0].slice(0, 60) || 'Textkapsel';
}

// --- Vorlesen, mit denselben Regeln wie auf der großen Seite: nie eine Stimme aus dem Internet ---

const sprecher = window.speechSynthesis;
const stimmen = () => sprecher?.getVoices() ?? [];

function schweige() {
  sprecher?.cancel();
  $('vorlesen').textContent = 'Vorlesen';
}

function liesVor() {
  const stimme = deutsche(stimmen())[0]; // ohne passende entscheidet das Gerät
  const stuecke = abschnitte(text);
  stuecke.forEach((stueck, i) => {
    const ansage = new SpeechSynthesisUtterance(stueck);
    ansage.lang = 'de-DE';
    if (stimme) ansage.voice = stimme;
    if (i === stuecke.length - 1) ansage.onend = schweige;
    sprecher.speak(ansage);
  });
  $('vorlesen').textContent = 'Stopp';
}

const pruefeStimmen = () => { $('vorlesen').hidden = !text || !sprecher || nurOnline(stimmen()); };
$('vorlesen').addEventListener('click', () => ($('vorlesen').textContent === 'Stopp' ? schweige() : liesVor()));
if (sprecher) sprecher.onvoiceschanged = pruefeStimmen; // manche Browser liefern die Liste erst später
addEventListener('pagehide', schweige);

// --- Ablauf ---

const kapsel = new Kapsel(new TextEncoder().encode(STARTTEXT));

function start() {
  const raute = location.hash;
  if (raute[1] === '1') { location.replace(`../${raute}`); return; } // alte Codes liest die große Seite
  schweige();
  text = '';
  $('text').replaceChildren();
  $('fehler').textContent = '';
  try {
    if (raute.length < 2) throw new Error('Scanne einen Aufkleber mit der Handykamera, dann steht hier sein Text.');
    text = lies(kapsel, raute, '2');
    zeige();
  } catch (fehler) {
    $('fehler').textContent = fehler.message.includes('beschädigt') ? 'Der Code kam nicht vollständig an. Scanne ihn noch einmal.' : fehler.message;
  }
  $('vorteil').hidden = $('fuss').hidden = !text;
  pruefeStimmen();
}
addEventListener('hashchange', start);
start();

// Erst wenn die Seite wirklich auf dem Gerät liegt, steht das auch da.
navigator.serviceWorker?.register('dienst.js')
  .then(() => navigator.serviceWorker.ready)
  .then(() => { $('ohnenetz').hidden = false; })
  .catch(() => { /* dann läuft die Seite eben nur mit Netz */ });
