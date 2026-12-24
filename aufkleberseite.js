// Aufkleber: Schreiben (#geraet, #ort), Drucken (#drucken) und Ansicht der SMS (#sms). Die Regeln stehen in aufkleber.js.
import { pruefe, istEigenes, codewerk, reihenfolge, blattsaetze, dateiname } from './aufkleber.js';
import { GERAET, ORT, alsText } from './vorlagen.js';
import { waehle } from './wahl.js';
import { nachricht } from './sms.js';
import { zeigeFunde } from './funde.js';
import { neu, zeichen, alsBild, kopiere, sichere, schriften } from './helfer.js';

const $ = (id) => document.getElementById(id);
const DENKPAUSE = 500; // erst prüfen, wenn das Tippen kurz ruht
const PX_JE_MM = 96 / 25.4;
const BLATT_MM = 278;  // A4 ohne die 14 mm unten, die viele Drucker nicht bedrucken, und mit 5 mm Reserve
const WEGE = {
  geraet: { vorlagen: GERAET, name: 'Anleitung für ein Gerät', textname: 'Anleitung' },
  ort: { vorlagen: ORT, name: 'Aushang für einen Ort', textname: 'Text' },
};
const EMPFANG = {
  sms: 'Der Code öffnet eine SMS mit dem ganzen Text. Sie ist nur zum Lesen da.',
  blitz: 'Der Code öffnet eine kleine Seite mit dem ganzen Text. Sie lädt auch bei schwachem Empfang.',
  gross: 'Der Code öffnet eine Seite mit dem ganzen Text. Weil dein Text rechnet oder einen Ort zeigt, lädt sie beim ersten Mal länger.',
};
const AUFKLEBER = { gross: 'Groß, für die Wand', mittel: 'Mittel, für das Gerät', klein: 'Klein, zweimal, falls einer verloren geht' };

/** beauftrage kommt aus seite.js. Ergebnis: { zeige, halte, umweg } für den Wechsel der Ansicht. */
export function richteAufkleberEin({ beauftrage }) {
  const werk = codewerk(beauftrage, location.origin + location.pathname);
  // Je Weg ein eigener Stand, damit beim Hin und Her nichts verloren geht. Gespeichert wird nichts.
  const staende = Object.fromEntries(Object.entries(WEGE).map(([name, { vorlagen: [[, titel, text]] }]) => [name, { vorlage: 0, titel, text, empfang: false, versucht: false }]));
  let weg = null;        // 'geraet' oder 'ort', sobald jemand dort war
  let fertig = null;     // der Code zum aktuellen Text, sonst null
  let codefehler = '';   // warum es zu diesem Text keinen Code gibt
  let geprueft = false;  // sind die Fundkarten auf dem Stand des Textes?
  let gefragt = null;    // Vorlage, die auf eine Antwort wartet
  let pause;

  const stand = () => staende[weg];
  const vorlagen = () => WEGE[weg].vorlagen;
  const sperre = () => { delete document.body.dataset.druckbar; $('d-drucken').disabled = true; };

  // --- Schreiben ---

  /** Nach jeder Änderung: Der alte Code gilt nicht mehr. */
  function aendere(warte = DENKPAUSE) {
    sperre();
    werk.verwirf();
    fertig = null;
    codefehler = '';
    geprueft = false;
    clearTimeout(pause);
    pause = setTimeout(pruefeAlles, warte);
  }

  function uebernimm() {
    stand().titel = $('a-titel').value;
    stand().text = $('a-text').value;
    schliesseFrage();
    aendere();
  }

  /** Ergebnis: Zahl der Fundkarten oder null, wenn es inzwischen einen neueren Text gibt. */
  async function pruefeAlles() {
    clearTimeout(pause);
    if (!zeigeFehler().length) erzeuge();
    const optionen = { danach: uebernimm, nurFehler: true };
    const zahlen = await Promise.all(['titel', 'text'].map((n) => zeigeFunde($(`a-${n}funde`), stand()[n], { ...optionen, feld: $(`a-${n}`) })));
    if (zahlen.includes(null)) return null;
    geprueft = true;
    return zahlen[0] + zahlen[1];
  }

  /** Was fehlt, steht erst nach dem ersten „Weiter“ da. Alles andere sofort. Ergebnis: alle Fehler. */
  function zeigeFehler() {
    const alle = pruefe(stand());
    if (!alle.length && codefehler) alle.push({ feld: 'text', satz: codefehler });
    for (const feld of ['titel', 'text']) {
      const fehler = alle.find((f) => f.feld === feld && (stand().versucht || !f.leer));
      $(`a-${feld}fehler`).textContent = fehler?.satz ?? '';
      if (fehler) $(`a-${feld}`).setAttribute('aria-invalid', 'true');
      else $(`a-${feld}`).removeAttribute('aria-invalid');
    }
    $('a-weiter').setAttribute('aria-disabled', alle.some((f) => !f.leer));
    $('a-empfanghilfe').textContent = EMPFANG[stand().empfang ? waehle(alsText(stand().titel, stand().text), true).art : 'sms'];
    return alle;
  }

  async function weiter() {
    stand().versucht = true;
    const [erster] = zeigeFehler();
    if (erster) { $(`a-${erster.feld}`).focus(); return; }
    // Wer sehr schnell weitergeht, soll einen Tippfehler in einer IBAN trotzdem einmal gesehen haben.
    if (!geprueft) {
      const funde = await pruefeAlles();
      if (funde) document.querySelector('#schreiben .fund').scrollIntoView({ block: 'center' });
      if (funde !== 0) return;
    }
    if (document.body.dataset.ansicht === 'schreiben') location.hash = 'drucken';
  }

  function zeigeFormular() {
    $('a-ueberschrift').textContent = WEGE[weg].name;
    $('a-textname').textContent = WEGE[weg].textname;
    $('a-titel').value = stand().titel;
    $('a-text').value = stand().text;
    $('a-vorlagen').replaceChildren(...vorlagen().map(([name], i) => {
      const knopf = neu('button', { type: 'button', textContent: name, onclick: () => nimm(i) });
      knopf.setAttribute('aria-pressed', i === stand().vorlage);
      return knopf;
    }), ...(weg === 'ort' ? [neu('a', { href: '#tafel' }, 'Notfalltafel ', zeichen('weiter'))] : []));
    for (const [id, an] of [['a-ja', stand().empfang], ['a-nein', !stand().empfang]]) $(id).setAttribute('aria-pressed', an);
  }

  // --- Vorlagen: Eigenes ersetzen sie erst nach einer Rückfrage ---

  function nimm(i) {
    if (!istEigenes(stand(), vorlagen()[stand().vorlage])) { setze(i); return; }
    const [name, titel] = vorlagen()[i];
    gefragt = i;
    $('a-frage').textContent = titel ? `Deinen Text durch die Vorlage „${name}“ ersetzen?` : 'Deinen Text löschen und mit einem leeren Blatt anfangen?';
    $('a-ersetzen').textContent = titel ? 'Ersetzen' : 'Löschen';
    $('a-rueckfrage').hidden = false;
    $('a-behalten').focus();
  }

  function schliesseFrage() {
    gefragt = null;
    $('a-rueckfrage').hidden = true;
  }

  function setze(i) {
    const [, titel, text] = vorlagen()[i];
    Object.assign(stand(), { vorlage: i, titel, text, versucht: false });
    schliesseFrage();
    zeigeFormular();
    aendere(0);
    if (titel) $('a-vorlagen').children[i].focus();
    else $('a-titel').focus();
  }

  function behalte() {
    const i = gefragt;
    schliesseFrage();
    $('a-vorlagen').children[i].focus();
  }

  // --- Drucken ---

  /** Erzeugt den Code zum aktuellen Text und zeigt ihn, falls gerade die Druckansicht offen ist. */
  async function erzeuge() {
    const code = await werk.erzeuge(alsText(stand().titel, stand().text), stand().empfang);
    if (!code) return; // inzwischen gibt es einen neueren Text
    if (code.fehler) codefehler = code.fehler;
    else fertig = code;
    if (document.body.dataset.ansicht === 'schreiben') zeigeFehler();
    else if (codefehler) location.replace(`#${weg}`); // dort steht der Grund am Textfeld
    else zeigeAufkleber();
  }

  function baueAufkleber({ art, svg }, titel, groesse) {
    const kurz = groesse === 'klein';
    const zusage = art === 'sms'
      ? neu('p', { className: 'zusage' }, neu('strong', { textContent: 'Geht ohne Empfang.' }), kurz ? ' SMS nur lesen, nicht senden.' : ' Öffnet eine SMS: nur lesen, nicht senden.')
      : neu('p', { className: 'zusage' }, neu('strong', { textContent: 'Ganzer Text im Code' }));
    const bild = neu('div', { className: 'code' }, alsBild(svg));
    bild.setAttribute('role', 'img');
    bild.setAttribute('aria-label', 'QR-Code mit dem ganzen Text');
    return neu('div', { className: `aufkleber ${art === 'sms' ? 'sms' : 'link'}` }, bild,
      neu('div', { className: 'daneben' },
        neu('p', { className: 'titel', textContent: titel }),
        neu('p', { className: 'scannen' }, zeichen('kamera'), neu('span', { textContent: 'Mit der Handykamera scannen' })),
        ...(kurz && art !== 'sms' ? [] : [zusage])));
  }

  /** Füllt das Druckblatt mit so vielen Größen, wie darauf passen. Erst rücken die Aufkleber zusammen, dann fällt eine Größe weg.
      Kleiner gemacht oder abgeschnitten wird nichts. Ergebnis: die gezeigten Größen. */
  function fuelleBlatt(code, titel) {
    for (const namen of reihenfolge(code.groessen)) {
      $('bogen').replaceChildren(
        neu('p', { textContent: namen.length > 1 ? 'Eine Größe aussuchen, an der Strichlinie ausschneiden, aufkleben. Vorher einmal scannen.' : 'An der Strichlinie ausschneiden, aufkleben. Vorher einmal scannen.' }),
        ...namen.map((groesse) => {
          const reihe = neu('div', { className: 'reihe' }, baueAufkleber(code, titel, groesse), ...(groesse === 'klein' ? [baueAufkleber(code, titel, groesse)] : []));
          reihe.style.setProperty('--code', `${code.groessen[groesse]}mm`);
          return neu('section', { className: groesse }, neu('p', { textContent: AUFKLEBER[groesse] }), reihe);
        }),
      );
      for (const eng of [false, true]) {
        $('bogen').classList.toggle('eng', eng);
        if ($('bogen').scrollHeight <= BLATT_MM * PX_JE_MM) return namen;
      }
    }
    return [];
  }

  function zeigeEntstehen() {
    $('d-stand').textContent = 'Dein Aufkleber entsteht';
    $('d-haken').hidden = true;
    $('d-fertig').hidden = true;
  }

  async function zeigeAufkleber() {
    const code = fertig;
    await schriften();
    if (code !== fertig || document.body.dataset.ansicht !== 'drucken') return;
    const titel = stand().titel.trim();
    document.title = `Aufkleber ${titel}`; // so heißt auch das PDF
    $('d-stand').textContent = 'Dein Aufkleber ist fertig';
    $('d-haken').hidden = false;
    $('d-fertig').hidden = false;
    $('d-muster').replaceChildren(baueAufkleber(code, titel));
    $('d-ansehen').href = code.link ?? '#sms';
    $('d-ansehen').target = code.link ? '_blank' : '';
    $('d-mehr').textContent = code.link ? 'Mehr: Code sichern, Link kopieren' : 'Mehr: Code sichern';
    $('d-link').hidden = !code.link;
    const gezeigt = fuelleBlatt(code, titel);
    $('d-hinweise').replaceChildren(...(gezeigt.length ? blattsaetze(code.groessen, gezeigt, code.art) : ['Die Überschrift ist zu lang für das Blatt. Kürze sie, dann lässt sich der Aufkleber drucken.'])
      .map((satz) => neu('p', { textContent: satz })));
    if (!gezeigt.length) return;
    document.body.dataset.druckbar = 'ja'; // aufkleber.css sperrt sonst auch Strg+P
    $('d-drucken').disabled = false;
  }

  // --- Bedienung ---

  $('a-titel').addEventListener('input', uebernimm);
  $('a-text').addEventListener('input', uebernimm);
  $('a-ersetzen').addEventListener('click', () => setze(gefragt));
  $('a-behalten').addEventListener('click', behalte);
  $('a-rueckfrage').addEventListener('keydown', (e) => { if (e.key === 'Escape') behalte(); });
  for (const [id, empfang] of [['a-ja', true], ['a-nein', false]]) {
    $(id).addEventListener('click', () => { stand().empfang = empfang; zeigeFormular(); aendere(0); });
  }
  $('a-weiter').addEventListener('click', weiter);
  $('d-drucken').addEventListener('click', () => { if (document.body.dataset.druckbar) print(); });
  $('d-sichern').addEventListener('click', () => sichere(fertig.svg, dateiname(fertig.text)));
  $('d-link').addEventListener('click', () => kopiere(fertig.link, $('d-link')));

  return {
    /** Wohin stattdessen, wenn es für diese Ansicht noch nichts zu zeigen gibt? Sonst null. */
    umweg(ansicht) {
      if (ansicht === 'drucken' && (!weg || pruefe(stand()).length || codefehler)) return weg ?? '';
      if (ansicht === 'sms' && fertig?.art !== 'sms') return weg ?? '';
      return null;
    },
    zeige(ansicht, name) {
      if (ansicht === 'schreiben') {
        weg = name;
        // Der andere Weg hat einen anderen Text, also auch einen anderen Code.
        if (fertig && fertig.text !== alsText(stand().titel, stand().text)) fertig = null;
        codefehler = '';
        schliesseFrage();
        zeigeFormular();
        if (fertig && fertig.art === waehle(fertig.text, stand().empfang).art) zeigeFehler();
        else aendere(0);
      } else if (ansicht === 'drucken') {
        $('d-zurueck').href = `#${weg}`;
        zeigeEntstehen();
        if (fertig) zeigeAufkleber();
        else erzeuge();
      } else if (ansicht === 'sms') {
        $('s-text').textContent = nachricht(fertig.text);
      }
    },
    halte() { clearTimeout(pause); werk.verwirf(); sperre(); },
  };
}
