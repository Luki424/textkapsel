import { deutsche, nurOnline, kurzname, abschnitte } from './stimme.js';
import { untersuche, lade } from './bausteine.js';
import { zeigeRechnung, zeigeVorlagen } from './rechenanzeige.js';
import { miss, alsCode, setzeEin } from './standort.js';
import { richteTafelEin } from './tafelseite.js';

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

// --- Schreiben ---

let aktuell = null;
let wartezeit;
let denkpause;

function schreibe() {
  const text = $('eingabe').value;
  clearTimeout(wartezeit);
  clearTimeout(denkpause);
  // Erst prüfen, wenn das Tippen kurz ruht. Eine halbe IBAN ist noch kein Fehler.
  denkpause = setTimeout(() => { zeigeFunde($('schreibfunde'), text); zeigeRechnung($('schreibrechnung'), text, true); }, text ? 800 : 0);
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
zeigeVorlagen($('vorlagen'), (text) => { $('eingabe').value = text; schreibe(); $('eingabe').focus(); });
$('speichern').addEventListener('click', speichere);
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

// --- Lesen ---

let rechnung = null;
const lesetext = () => rechnung?.text() ?? $('text').textContent;

function liesKapsel() {
  schweige();
  $('text').textContent = '';
  zeigeFunde($('lesefunde'), '');
  rechnung = zeigeRechnung($('leserechnung'), '');
  $('text').hidden = false;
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

// --- Bausteine: Orte, IBANs und Technikangaben im Text prüfen, alles auf dem Gerät ---

const HOECHSTENS_FUNDE = 20;
const neu = (art, eigenschaften = {}, ...inhalt) => {
  const e = Object.assign(document.createElement(art), eigenschaften);
  e.append(...inhalt);
  return e;
};
let suche = 0;

async function zeigeFunde(ziel, text) {
  const meine = ++suche;
  let funde = [];
  let gescheitert = false;
  try { funde = await untersuche(text); } catch { gescheitert = true; }
  if (meine !== suche) return; // inzwischen gibt es einen neueren Text
  const schreibt = ziel.id === 'schreibfunde';
  const inhalt = funde.slice(0, HOECHSTENS_FUNDE).map((f) => fundkarte(f, schreibt));
  if (funde.length > HOECHSTENS_FUNDE) inhalt.push(neu('p', { textContent: `Weitere ${funde.length - HOECHSTENS_FUNDE} Stellen werden hier nicht gezeigt.` }));
  if (gescheitert) inhalt.push(neu('p', { textContent: 'Orte, IBANs und Technikangaben im Text konnten nicht geprüft werden. Lade die Seite neu.' }));
  if (funde.some((f) => f.art === 'iban')) {
    inhalt.push(neu('p', { className: 'klein', textContent: `Ob ein Konto dem richtigen Empfänger gehört, lässt sich hier nicht prüfen. Bankdaten: Quelle Deutsche Bundesbank, gültig bis ${ibanretter.bis.split('-').reverse().map(Number).join('.')}.` }));
  }
  if (!schreibt && funde.some((f) => f.art === 'ort')) {
    inhalt.push(neu('p', { className: 'klein', textContent: 'Beim Notruf 112 die Koordinaten nennen. Den Ortscode kennt die Leitstelle nicht.' }));
  }
  ziel.replaceChildren(...inhalt);
  ziel.hidden = !inhalt.length;
}

function fundkarte(f, schreibt) {
  const karte = neu('div', { className: `fund ${f.stand}` }, neu('h2', { textContent: f.titel }), ...f.saetze.map((s) => neu('p', { textContent: s })));
  if (f.ersatz.length > 1) karte.append(neu('p', { textContent: `${f.ersatz.length} Möglichkeiten, die wahrscheinlichste zuerst:` }));
  for (const { text, grund } of f.ersatz) {
    if (f.art === 'iban') karte.append(neu('p', {}, `${f.ersatz.length > 1 ? 'Möglich' : 'Vermutlich gemeint'}: `, neu('strong', { textContent: text })), neu('p', { textContent: `${grund}.` }));
    // Nie von selbst ersetzen: Nur wer die Vorlage hat, kann den Vorschlag bestätigen.
    if (schreibt) karte.append(neu('button', { type: 'button', textContent: f.ersatz.length > 1 ? 'Diese übernehmen' : 'Im Text ersetzen', onclick: () => ersetze(f, text) }));
  }
  if (f.ersatz.length) karte.append(neu('p', { textContent: schreibt ? 'Vergleiche den Vorschlag vorher mit der Vorlage.' : f.art === 'iban' ? 'Frag beim Empfänger nach, bevor du überweist.' : 'Frag im Zweifel nach.' }));
  const werkzeug = neu('div', { className: 'knoepfe' });
  if (f.kopie && !schreibt) {
    const knopf = neu('button', { type: 'button', textContent: f.art === 'iban' ? 'IBAN kopieren' : 'Koordinaten kopieren' });
    knopf.addEventListener('click', () => kopiere(f.kopie, knopf));
    werkzeug.append(knopf);
  }
  if (f.karte) werkzeug.append(neu('a', { href: f.karte, target: '_blank', rel: 'noopener', textContent: 'Auf der Karte ansehen' }));
  if (werkzeug.childElementCount) karte.append(werkzeug);
  return karte;
}

function ersetze(f, ersatz) {
  const feld = $('eingabe');
  if (feld.value.slice(f.von, f.bis) !== f.roh) return; // der Text hat sich seit der Prüfung geändert
  feld.setRangeText(ersatz, f.von, f.bis, 'end');
  feld.focus();
  schreibe();
}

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
  if (location.hash.startsWith('#2')) { location.replace(`l/${location.hash}`); return; } // liest die Blitzseite
  // '#tafel' kann keine Kapsel sein, die beginnt immer mit der Formatversion.
  const ansicht = location.hash === '#tafel' ? 'tafel' : location.hash.length > 1 ? 'lesen' : 'schreiben';
  messung?.abbrechen();
  clearTimeout(wartezeit); // sonst verdrängt ein später Auftrag den der neuen Ansicht
  tafel.halte();
  if (ansicht !== document.body.dataset.ansicht) document.title = 'Textkapsel';
  document.body.dataset.ansicht = ansicht;
  for (const name of ['schreiben', 'tafel', 'lesen']) $(name).hidden = name !== ansicht;
  if (ansicht === 'lesen') liesKapsel();
  else if (ansicht === 'tafel') tafel.zeige();
  else schreibe();
}

addEventListener('hashchange', zeige);
addEventListener('load', () => { if (document.body.dataset.ansicht !== 'lesen') macheOffline(); });
zeige();
