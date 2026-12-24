// Notfalltafel: Formular, Vorschau und Drucken. Was gültig ist, entscheidet tafel.js.
import { lade } from './bausteine.js';
import { messbar } from './helfer.js';
import { pruefeTafel, kapselText, codeBreite, alsDatum, naechstePruefung } from './tafel.js';

const $ = (id) => document.getElementById(id);
const zahl = (n) => n.toLocaleString('de-DE');
const BEISPIELE = [['Defibrillator', 'im Flur neben der Küche'], ['Verbandkasten', 'Schrank unter der Theke'], ['Strom aus', 'Schalter hinter der Tür']];
const PX_JE_MM = 96 / 25.4;
const BLATT_MM = 296;  // wie in tafel.css: 1 mm unter A4, sonst entsteht durch Rundung eine zweite Seite
const ZEILE_MM = 6.2;   // Zeilenhöhe der engen Stufe
const DENKPAUSE = 500; // erst prüfen, wenn das Tippen kurz ruht

function heute() {
  const t = new Date();
  return [t.getFullYear(), t.getMonth() + 1, t.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

/** Alles, was von Hand eingegeben wurde, kommt nur als Text auf die Seite, nie als HTML. */
const neu = (art, eigenschaften = {}, ...inhalt) => {
  const e = Object.assign(document.createElement(art), eigenschaften);
  e.append(...inhalt);
  return e;
};

/** beauftrage und hierBinIch kommen aus seite.js. Ergebnis: { zeige, halte } für den Wechsel der Ansicht. */
export function richteTafelEin({ beauftrage, hierBinIch }) {
  let lauf = 0;          // es zählt immer nur die neueste Prüfung
  let pause;
  let gedrueckt = false; // Fehler erst nach dem ersten Druckversuch rot zeigen

  // --- Druckfreigabe: gilt nur für genau den Stand, der auf dem Blatt steht. tafel.css sperrt sonst auch Strg+P. ---

  const sperre = () => { delete document.body.dataset.druckbar; };
  const gibFrei = () => { document.body.dataset.druckbar = 'ja'; };
  const istFrei = () => document.body.dataset.druckbar === 'ja';

  function aendere() {
    sperre();
    lauf++;
    clearTimeout(pause);
    pause = setTimeout(rechne, DENKPAUSE);
  }

  // --- Formular ---

  function neueZeile([was, wo] = []) {
    const zeile = $('fundzeile').content.cloneNode(true).firstElementChild;
    const [feldWas, feldWo] = zeile.querySelectorAll('input');
    if (was) { feldWas.placeholder = `z. B. ${was}`; feldWo.placeholder = `z. B. ${wo}`; }
    zeile.querySelector('button').addEventListener('click', () => {
      const naechste = zeile.nextElementSibling ?? zeile.previousElementSibling;
      zeile.remove();
      (naechste?.querySelector('input') ?? $('t-mehr')).focus();
      aendere();
    });
    $('t-funde').append(zeile);
    return feldWas;
  }

  const zeilen = () => [...$('t-funde').children].map((z) => ({ was: z.querySelector('[data-feld=was]'), wo: z.querySelector('[data-feld=wo]') }));
  const feldZu = ({ feld, zeile }) => (zeile === undefined ? $(`t-${feld}`) : zeilen()[zeile][feld]);

  const eingaben = () => ({
    ...Object.fromEntries(['name', 'ortscode', 'anfahrt', 'langtext', 'geprueft'].map((n) => [n, $(`t-${n}`).value])),
    funde: zeilen().map(({ was, wo }) => ({ was: was.value, wo: wo.value })),
  });

  function setzeOrtscode(code) {
    $('t-ortscode').value = code;
    clearTimeout(pause);
    rechne();
  }

  function zeigeOrt(ort) {
    const inhalt = [];
    if (ort.stand !== 'leer') inhalt.push(neu('p', { textContent: ort.satz }));
    if (ort.stand === 'bestaetigen') {
      inhalt.push(neu('p', { textContent: `Das wäre hier: ${ort.nord}, ${ort.ost}. Vergleiche den Code mit der Vorlage.` }));
      inhalt.push(neu('button', { type: 'button', textContent: `Ja, ${ort.code} übernehmen`, onclick: () => { setzeOrtscode(ort.code); $('t-ortscode').focus(); } }));
    }
    if (ort.karte) inhalt.push(neu('a', { href: ort.karte, target: '_blank', rel: 'noopener', textContent: 'Auf der Karte prüfen' }));
    $('t-ort').className = `ort ${ort.stand}`;
    $('t-ort').hidden = !inhalt.length;
    $('t-ort').replaceChildren(...inhalt);
  }

  function zeigeStand(fehler, satz = '') {
    const liste = fehler.length ? [neu('ul', {}, ...fehler.map((f) => neu('li', { textContent: f.satz })))] : [];
    const rot = gedrueckt && fehler.length > 0;
    $('t-stand').className = rot ? 'fehler' : '';
    $('t-stand').replaceChildren(fehler.length ? 'Noch nicht druckbar:' : satz, ...liste);
    for (const feld of $('tafel').querySelectorAll('input, textarea')) feld.removeAttribute('aria-invalid');
    if (rot) for (const f of fehler) if (f.feld) feldZu(f).setAttribute('aria-invalid', 'true');
  }

  // --- Blatt ---

  function fuelle({ name, ort, anfahrt, funde, langtext, geprueft }, datumGut) {
    const setze = (id, wert, platzhalter) => { $(id).textContent = wert || platzhalter; $(id).classList.toggle('leer', !wert); };
    setze('b-name', name, 'Name des Ortes');
    setze('b-nord', ort?.nord, '00,00000 Nord');
    setze('b-ost', ort?.ost, '00,00000 Ost');
    setze('b-ortscode', ort?.code, '…');
    setze('b-geprueft', datumGut && alsDatum(geprueft), '…');
    setze('b-naechste', datumGut && naechstePruefung(geprueft), '…');
    $('b-anfahrt').replaceChildren(...anfahrt.map((schritt) => neu('li', { textContent: schritt })));
    $('b-findest').hidden = !funde.length;
    $('b-funde').replaceChildren(...funde.map(({ was, wo }) => neu('div', {}, neu('dt', { textContent: was }), neu('dd', { textContent: wo }))));
    $('b-legende').textContent = `${langtext ? 'Alle Angaben und der ausführliche Text stecken' : 'Alle Angaben stecken'} im Code. Beim ersten Mal braucht das Handy Netz.`;
  }

  /** svg kommt aus code.js und enthält nur Zahlen, nie den Text. */
  function zeigeCode(svg, mm) {
    $('blatt').style.setProperty('--code', `${mm}mm`);
    $('b-code').replaceChildren(...(svg ? [new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement] : []));
  }

  /** Das Blatt wächst mit dem Inhalt. Reicht auch die enge Stufe nicht für eine Seite, wird nicht gedruckt statt abgeschnitten. */
  function pruefeHoehe() {
    const zuHoch = () => $('blatt').offsetHeight - Math.ceil(BLATT_MM * PX_JE_MM);
    $('blatt').classList.remove('eng');
    if (zuHoch() > 0) $('blatt').classList.add('eng');
    const zuViel = zuHoch();
    if (zuViel <= 0) return [];
    const zeilenZuViel = Math.ceil(zuViel / (ZEILE_MM * PX_JE_MM));
    return [{ satz: `Der Text passt nicht auf eine Seite, es ${zeilenZuViel === 1 ? 'ist etwa eine Zeile' : `sind etwa ${zahl(zeilenZuViel)} Zeilen`} zu viel. Kürze die Anfahrt oder „Was findest du hier“. Einzelheiten passen in den Langtext.` }];
  }

  function passeAn() {
    const breite = $('blatt').offsetWidth;
    if (!breite) return;
    const mass = Math.min(1, $('rahmen').clientWidth / breite);
    $('rahmen').style.setProperty('--mass', mass);
    $('rahmen').style.setProperty('--hoehe', `${Math.ceil($('blatt').offsetHeight * mass)}px`);
  }

  // --- Prüfen, Code berechnen, freigeben ---

  async function rechne() {
    const meiner = ++lauf;
    sperre();
    try {
      await lade(['bausteine/patzercode.js', 'bausteine/ortscode.js']);
      await messbar(); // vorher wäre die Höhe des Blatts falsch gemessen
    } catch {
      if (meiner === lauf) zeigeStand([{ satz: 'Die Seite wurde nicht vollständig geladen. Prüfe die Verbindung und lade sie neu.' }]);
      return [];
    }
    if (meiner !== lauf) return [];
    const { fehler, ort, angaben } = pruefeTafel(eingaben(), ortscode, heute());
    document.title = angaben.name ? `Notfalltafel ${angaben.name}` : 'Notfalltafel'; // so heißt auch das PDF
    zeigeOrt(ort);
    fuelle(angaben, !fehler.some((f) => f.feld === 'geprueft'));
    zeigeCode('', 60);
    const alle = [...fehler, ...pruefeHoehe()];
    passeAn();
    if (fehler.length) { zeigeStand(alle); return alle; }

    zeigeStand(alle, 'Der QR-Code wird berechnet.');
    const text = kapselText(angaben);
    const antwort = await new Promise((fertig) => { beauftrage({ text, seite: location.origin + location.pathname }, fertig); });
    await messbar(); // inzwischen kann die Druckansicht offen sein
    if (meiner !== lauf) return [];
    const zeichen = Array.from(text).length;
    const { mm, zuViel } = antwort.ergebnis ? codeBreite(antwort.ergebnis.kaestchen, zeichen) : {};
    const maengel = [];
    if (antwort.fehler) {
      maengel.push(/passt nicht|zu lang/.test(antwort.fehler)
        ? { feld: 'langtext', satz: `Der Text ist viel zu lang für den QR-Code: ${zahl(zeichen)} Zeichen, etwa 4.000 passen hinein. Kürze den Langtext.` }
        : { satz: antwort.fehler });
    } else if (zuViel) {
      maengel.push({ feld: 'langtext', satz: `Der Text ist zu lang für den QR-Code. Kürze den Langtext um etwa ${zahl(zuViel)} Zeichen.` });
    } else {
      zeigeCode(antwort.ergebnis.svg, mm);
    }
    maengel.push(...pruefeHoehe());
    passeAn();
    if (!maengel.length) gibFrei();
    zeigeStand(maengel, 'Bereit zum Drucken. Lass die Größe im Druckdialog bei 100 %. Prüf vor dem Aushängen die Koordinaten auf der Karte und scanne den Code zur Probe.');
    return maengel;
  }

  async function drucke() {
    gedrueckt = true;
    if (!istFrei()) {
      clearTimeout(pause);
      const fehler = await rechne();
      const erster = fehler.find((f) => f.feld);
      if (erster) feldZu(erster).focus();
    }
    if (istFrei()) print();
  }

  // --- Bedienung ---

  BEISPIELE.forEach((b) => neueZeile(b));
  $('t-mehr').addEventListener('click', () => neueZeile().focus());
  $('tafel').addEventListener('input', aendere);
  $('t-drucken').addEventListener('click', drucke);
  $('t-hier').addEventListener('click', () => hierBinIch($('t-hier'), $('t-hierstand'), setzeOrtscode));
  new ResizeObserver(passeAn).observe($('rahmen'));

  return {
    zeige() { $('t-geprueft').max = heute(); rechne(); },
    halte() { lauf++; clearTimeout(pause); sperre(); },
  };
}
