import { deutsche, nurOnline, kurzname, abschnitte } from './stimme.js';

const $ = (id) => document.getElementById(id);
const zahl = (n) => n.toLocaleString('de-DE');

const BEISPIEL = `Heizkörper entlüften

1. Thermostat ganz aufdrehen und die Umwälzpumpe ausschalten.
2. Eine Schüssel unter das Ventil halten.
3. Das Ventil mit dem Schlüssel eine halbe Umdrehung öffnen.
4. Warten, bis nur noch Wasser kommt, dann wieder schließen.
5. Den Wasserdruck prüfen. Er soll zwischen 1 und 2 bar liegen.`;

// --- Verbindung zum Hintergrundprozess: Es zählt immer nur der neueste Auftrag. ---

const arbeiter = new Worker('arbeiter.js', { type: 'module' });
let nr = 0;
let antworte = () => {};

function beauftrage(auftrag, wennFertig) {
  antworte = wennFertig;
  arbeiter.postMessage({ nr: ++nr, ...auftrag });
}

arbeiter.addEventListener('message', ({ data }) => {
  if (data.anteil !== undefined) {
    zeigeFortschritt(data.anteil);
    if (data.anteil === 1) macheOffline();
    return;
  }
  if (data.nr === nr) antworte(data);
});
arbeiter.addEventListener('error', () => {
  zeigeFortschritt(1);
  antworte({ fehler: 'Dieser Browser kann die Seite nicht ausführen. Versuch es mit einem aktuellen Browser.' });
});

function zeigeFortschritt(anteil) {
  const prozent = Math.round(anteil * 100);
  $('laden').hidden = anteil === 1;
  $('laden').setAttribute('aria-valuenow', prozent);
  $('laden').style.setProperty('--anteil', anteil);
}

// --- Schreiben ---

let aktuell = null;
let wartezeit;

function schreibe() {
  const text = $('eingabe').value;
  clearTimeout(wartezeit);
  $('leer').hidden = text !== '';
  if (text === '') {
    nr++; // laufende Aufträge verwerfen
    aktuell = null;
    $('fertig').hidden = true;
    $('schreibfehler').textContent = '';
    return;
  }
  wartezeit = setTimeout(() => beauftrage({ text, seite: location.origin + location.pathname }, ({ ergebnis, fehler }) => {
    aktuell = ergebnis;
    $('schreibfehler').textContent = fehler ?? '';
    $('fertig').hidden = !ergebnis;
    if (!ergebnis) return;
    // Das SVG kommt aus code.js und enthält nur Zahlen, nie den Text.
    $('code').replaceChildren(new DOMParser().parseFromString(ergebnis.svg, 'image/svg+xml').documentElement);
    $('zeichen').textContent = `${zahl(Array.from(text).length)} Zeichen`;
    $('bytes').textContent = `${zahl(ergebnis.bytes)} Bytes`;
    $('breite').textContent = `${zahl(Math.ceil(ergebnis.breite) / 10)} cm Breite`;
    $('ansehen').href = ergebnis.link;
  }), 150);
}

function speichere() {
  const name = $('eingabe').value.trim().split('\n')[0].slice(0, 40).toLowerCase()
    .replace(/[äöüß]/g, (z) => ({ ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' })[z]).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const adresse = URL.createObjectURL(new Blob([aktuell.svg], { type: 'image/svg+xml' }));
  const a = document.createElement('a');
  a.href = adresse;
  a.download = `textkapsel${name && `-${name}`}.svg`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(adresse), 10000);
}

$('eingabe').addEventListener('input', schreibe);
$('beispiel').addEventListener('click', () => { $('eingabe').value = BEISPIEL; schreibe(); $('eingabe').focus(); });
$('speichern').addEventListener('click', speichere);
$('linkkopieren').addEventListener('click', () => kopiere(aktuell.link, $('linkkopieren')));

// --- Lesen ---

function liesKapsel() {
  schweige();
  $('text').textContent = '';
  $('lesefehler').textContent = '';
  $('lesewerkzeug').hidden = true;
  $('stimmwahl').hidden = true;
  $('fuss').hidden = true;
  beauftrage({ raute: location.hash }, ({ ergebnis, fehler }) => {
    $('fuss').hidden = false;
    if (fehler) {
      $('lesefehler').textContent = fehler.includes('beschädigt') ? `${fehler} Scanne den QR-Code noch einmal.` : fehler;
      return;
    }
    $('text').textContent = ergebnis; // immer als Text, nie als HTML
    document.title = ergebnis.trim().split('\n')[0].slice(0, 60) || 'Textkapsel';
    $('lesewerkzeug').hidden = false;
    zeigeStimmen();
    $('text').focus({ preventScroll: true });
    scrollTo(0, 0);
  });
}

const sprecher = window.speechSynthesis;
let stimmen = [];

let wunsch;
try { wunsch = localStorage.getItem('textkapsel-stimme'); } catch { /* der Speicher kann gesperrt sein */ }

function zeigeStimmen() {
  const alle = sprecher?.getVoices() ?? [];
  stimmen = deutsche(alle);
  $('vorlesen').hidden = !sprecher || nurOnline(alle);
  $('stimmwahl').hidden = stimmen.length < 2 || $('lesewerkzeug').hidden;
  $('stimme').replaceChildren(...stimmen.map((s) => new Option(kurzname(s), s.voiceURI)));
  if (stimmen.some((s) => s.voiceURI === wunsch)) $('stimme').value = wunsch;
}

function schweige() {
  sprecher?.cancel();
  $('vorlesen').textContent = 'Vorlesen';
}

function liesVor() {
  // Ohne passende Stimme in der Liste entscheidet das Gerät.
  const stimme = stimmen.find((s) => s.voiceURI === $('stimme').value);
  const stuecke = abschnitte($('text').textContent);
  stuecke.forEach((stueck, i) => {
    const ansage = new SpeechSynthesisUtterance(stueck);
    ansage.lang = 'de-DE';
    if (stimme) ansage.voice = stimme;
    if (i === stuecke.length - 1) ansage.onend = schweige;
    sprecher.speak(ansage);
  });
  if (stuecke.length) $('vorlesen').textContent = 'Stopp';
}

const liestGerade = () => $('vorlesen').textContent === 'Stopp';

$('vorlesen').addEventListener('click', () => (liestGerade() ? schweige() : liesVor()));
$('stimme').addEventListener('change', () => {
  wunsch = $('stimme').value;
  try { localStorage.setItem('textkapsel-stimme', wunsch); } catch { /* gilt dann nur bis zum Schließen */ }
  if (!liestGerade()) return;
  schweige();
  liesVor();
});
if (sprecher) sprecher.onvoiceschanged = zeigeStimmen; // manche Browser liefern die Liste erst später
$('kopieren').addEventListener('click', () => kopiere($('text').textContent, $('kopieren')));
addEventListener('pagehide', schweige);

// --- Ohne Netz: dienst.js legt die Seite auf dem Gerät ab, sobald sie fertig geladen ist. ---

async function macheOffline() {
  const { serviceWorker: dienst } = navigator; // fehlt ohne https und in manchen Browsern
  if (!dienst) return;
  try {
    const anmeldung = await dienst.register('dienst.js');
    // Eine neue Fassung darf sofort übernehmen: Diese Seite hat schon alles geladen.
    const uebernimm = () => anmeldung.waiting?.postMessage('übernimm');
    const beobachte = () => anmeldung.installing?.addEventListener('statechange', uebernimm);
    uebernimm();
    beobachte();
    anmeldung.addEventListener('updatefound', beobachte);
    await dienst.ready;
    $('ohnenetz').hidden = false;
  } catch { /* dann läuft die Seite eben nur mit Netz */ }
}

// --- Gemeinsames ---

async function kopiere(text, knopf) {
  const vorher = knopf.dataset.name ??= knopf.textContent;
  let gut = true;
  try {
    await navigator.clipboard.writeText(text);
  } catch { // ohne https gibt es keine Zwischenablage, dann der alte Weg
    const feld = document.createElement('textarea');
    feld.value = text;
    feld.className = 'kopierfeld';
    document.body.append(feld);
    feld.select();
    gut = document.execCommand('copy');
    feld.remove();
    knopf.focus();
  }
  knopf.textContent = gut ? 'Kopiert' : 'Kopieren klappt hier nicht';
  setTimeout(() => { knopf.textContent = vorher; }, 2000);
}

function zeige() {
  const liest = location.hash.length > 1;
  document.body.dataset.ansicht = liest ? 'lesen' : 'schreiben';
  $('lesen').hidden = !liest;
  $('schreiben').hidden = liest;
  if (liest) liesKapsel(); else schreibe();
}

addEventListener('hashchange', zeige);
zeige();
