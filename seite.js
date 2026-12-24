import { deutsche, nurOnline, kurzname, abschnitte } from './stimme.js';
import { lade } from './bausteine.js';
import { zeigeFunde } from './funde.js';
import { neu, kopiere, sichere, alsBild } from './helfer.js';
import { gliedere } from './absaetze.js';
import { dateiname } from './aufkleber.js';
import { zeigeRechnung, zeigeVorlagen } from './rechenanzeige.js';
import { miss, alsCode, setzeEin } from './standort.js';
import { richteTafelEin } from './tafelseite.js';
import { richteAufkleberEin } from './aufkleberseite.js';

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
    if (data.anteil === 1) macheOffline(); // beim Lesen erst jetzt, sonst teilen sich beide das langsame Netz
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

// --- Startseite: Derselbe Vergleich mit und ohne Empfang ---

$('empfang').addEventListener('click', () => {
  const an = $('empfang').getAttribute('aria-checked') !== 'true';
  $('empfang').setAttribute('aria-checked', an);
  $('kein').hidden = an;
  $('linkda').hidden = !an;
  $('linkfort').hidden = an;
});

// --- Mehr für Bastler: Text zu QR-Code, SVG und Link ---

let aktuell = null;
let wartezeit;
let denkpause;

function schreibe() {
  const text = $('eingabe').value;
  clearTimeout(wartezeit);
  clearTimeout(denkpause);
  // Erst prüfen, wenn das Tippen kurz ruht. Eine halbe IBAN ist noch kein Fehler.
  denkpause = setTimeout(() => { zeigeFunde($('schreibfunde'), text, { feld: $('eingabe'), danach: schreibe }); zeigeRechnung($('schreibrechnung'), text, true); }, text ? 800 : 0);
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
    $('code').replaceChildren(alsBild(ergebnis.svg));
    $('zeichen').textContent = `${zahl(Array.from(text).length)} Zeichen`;
    $('bytes').textContent = `${zahl(ergebnis.bytes)} Bytes`;
    $('breite').textContent = `${zahl(Math.ceil(ergebnis.breite) / 10)} cm Breite`;
    $('ansehen').href = ergebnis.link;
  }), 150);
}

$('eingabe').addEventListener('input', schreibe);
$('beispiel').addEventListener('click', () => { $('eingabe').value = BEISPIEL; schreibe(); $('eingabe').focus(); });
zeigeVorlagen($('vorlagen'), (text) => { $('eingabe').value = text; schreibe(); $('eingabe').focus(); });
$('speichern').addEventListener('click', () => sichere(aktuell.svg, dateiname($('eingabe').value)));
$('linkkopieren').addEventListener('click', () => kopiere(aktuell.link, $('linkkopieren')));

// --- Standort messen, für den Text und für die Notfalltafel ---

let messung = null;

/** Misst nach einem Druck auf den Knopf und übergibt den Ortscode an nimm(). Ein zweiter Druck bricht ab. */
async function hierBinIch(knopf, stand, nimm) {
  if (messung) { messung.abbrechen(); return; }
  const sag = (text, fehler = false) => { stand.textContent = text; stand.className = fehler ? 'fehler' : ''; };
  if (!isSecureContext || !navigator.geolocation) {
    sag('Dieser Browser gibt hier keinen Standort heraus. Öffne die Seite über https.', true);
    return;
  }
  sag('Fragt der Browser nach dem Standort, dann erlaube ihn.');
  knopf.textContent = 'Abbrechen';
  messung = miss(navigator.geolocation, (genau) => sag(`Messe noch, bisher auf ±${zahl(Math.ceil(genau))} m genau.`));
  try {
    const ort = await messung.versprechen;
    if (!ort) { sag('Abgebrochen.'); return; }
    await lade(['bausteine/patzercode.js', 'bausteine/ortscode.js']).catch(() => { throw new Error('Der Ortscode ließ sich nicht laden. Lade die Seite neu.'); });
    nimm(alsCode(ort, ortscode));
    sag(`Eingesetzt, auf ±${zahl(Math.ceil(ort.genau))} m gemessen. Prüf die Stelle vor dem Drucken auf der Karte.`);
  } catch (fehler) {
    sag(fehler.message, true);
  } finally {
    messung = null;
    knopf.textContent = 'Hier bin ich';
  }
}

$('hier').addEventListener('click', () => hierBinIch($('hier'), $('hierstand'), (code) => {
  const feld = $('eingabe');
  const neu = setzeEin(feld.value, feld.selectionEnd, code);
  feld.value = neu.text;
  feld.setSelectionRange(neu.stelle, neu.stelle);
  schreibe();
}));

// --- Notfalltafel ---

const tafel = richteTafelEin({ beauftrage, hierBinIch });
$('zurtafel').addEventListener('click', () => { location.hash = 'tafel'; });

// --- Aufkleber: Schreiben und Drucken ---

const aufkleber = richteAufkleberEin({ beauftrage });

// --- Lesen ---

let rechnung = null;
let gelesen = '';
const lesetext = () => rechnung?.text() ?? gelesen;

function liesKapsel() {
  schweige();
  gelesen = '';
  $('text').replaceChildren();
  zeigeFunde($('lesefunde'), '');
  rechnung = zeigeRechnung($('leserechnung'), '');
  $('text').hidden = false;
  $('lesefehler').textContent = '';
  $('lesewerkzeug').hidden = true;
  $('stimmwahl').hidden = true;
  $('vorteil').hidden = true;
  $('fuss').hidden = true;
  $('lesestart').hidden = true;
  beauftrage({ raute: location.hash }, ({ ergebnis, fehler }) => {
    $('vorteil').hidden = $('fuss').hidden = Boolean(fehler);
    $('lesestart').hidden = !fehler;
    if (fehler) {
      $('lesefehler').textContent = fehler.includes('beschädigt') ? `${fehler} Scanne den QR-Code noch einmal.` : fehler;
      return;
    }
    gelesen = ergebnis;
    $('text').replaceChildren(...gliedere(ergebnis, (art, ...inhalt) => neu(art, {}, ...inhalt)));
    document.title = ergebnis.trim().split('\n')[0].slice(0, 60) || 'Textkapsel';
    $('lesewerkzeug').hidden = false;
    zeigeFunde($('lesefunde'), ergebnis);
    rechnung = zeigeRechnung($('leserechnung'), ergebnis);
    $('text').hidden = rechnung !== null;
    zeigeStimmen();
    $(rechnung ? 'leserechnung' : 'text').focus({ preventScroll: true });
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
  const stuecke = abschnitte(lesetext());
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
$('kopieren').addEventListener('click', () => kopiere(lesetext(), $('kopieren')));
addEventListener('pagehide', schweige);

// --- Ohne Netz: dienst.js legt die Seite auf dem Gerät ab, sobald sie fertig geladen ist. ---

let angemeldet = false;

async function macheOffline() {
  const { serviceWorker: dienst } = navigator; // fehlt ohne https und in manchen Browsern
  if (!dienst || angemeldet) return;
  angemeldet = true;
  try {
    const anmeldung = await dienst.register('dienst.js');
    // Eine neue Fassung darf sofort übernehmen: Diese Seite hat schon alles geladen.
    const uebernimm = () => anmeldung.waiting?.postMessage('übernimm');
    const beobachte = () => anmeldung.installing?.addEventListener('statechange', uebernimm);
    uebernimm();
    beobachte();
    anmeldung.addEventListener('updatefound', beobachte);
    await dienst.ready;
    for (const e of document.querySelectorAll('.ohnenetz')) e.hidden = false;
  } catch { /* dann läuft die Seite eben nur mit Netz */ }
}

// --- Ansichten: Die Adresse hinter '#' entscheidet. ---

// Kein Name kann eine Kapsel sein, die beginnt immer mit der Formatversion.
const ANSICHTEN = new Map([['', 'start'], ['geraet', 'schreiben'], ['ort', 'schreiben'], ['drucken', 'drucken'], ['sms', 'sms'], ['tafel', 'tafel'], ['mehr', 'mehr']]);

function zeige() {
  const name = location.hash.slice(1);
  if (name.startsWith('2')) { location.replace(`l/${location.hash}`); return; } // liest die Blitzseite
  const ansicht = ANSICHTEN.get(name) ?? 'lesen';
  messung?.abbrechen();
  clearTimeout(wartezeit); // sonst verdrängt ein später Auftrag den der neuen Ansicht
  tafel.halte();
  aufkleber.halte();
  const umweg = aufkleber.umweg(ansicht);
  if (umweg !== null) { location.replace(`#${umweg}`); return; }

  const vorher = document.body.dataset.ansicht;
  if (ansicht !== vorher) document.title = 'Textkapsel';
  document.body.dataset.ansicht = ansicht;
  for (const seite of document.querySelectorAll('main')) seite.hidden = seite.id !== ansicht;
  if (ansicht !== vorher && vorher) { // wie beim Laden einer neuen Seite: oben anfangen, auch für Vorleseprogramme
    scrollTo(0, 0);
    document.querySelector(`#${ansicht} h1`)?.focus({ preventScroll: true });
  }
  if (ansicht === 'lesen') liesKapsel();
  else if (ansicht === 'tafel') tafel.zeige();
  else if (ansicht === 'mehr') schreibe();
  else aufkleber.zeige(ansicht, name);
}

addEventListener('hashchange', zeige);
addEventListener('load', () => { if (document.body.dataset.ansicht !== 'lesen') macheOffline(); });
zeige();
