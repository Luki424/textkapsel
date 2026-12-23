// Wählt eine brauchbare deutsche Stimme und teilt den Text fürs Vorlesen ein.
// Angaben zur Güte: https://github.com/readium/speech (json/de.json, json/filters/veryLowQuality.json)

// Apple liefert acht absichtlich blecherne Stimmen mit, eSpeak klingt ähnlich.
const BLECHERN = /eloquence|espeak|^(eddy|flo|grandma|grandpa|großmutter|großvater|reed|rocko|sandy|shelley)( |$)/i;
const LIEBER = ['petra', 'anna', 'helena', 'katja'];

const istDeutsch = (s) => /^de([-_]|$)/i.test(s.lang);

function rang({ name, voiceURI }) {
  const alles = `${voiceURI} ${name}`.toLowerCase();
  const guete = /premium/.test(alles) ? 0 : /enhanced|erweitert|natural/.test(alles) ? 1 : /super-compact/.test(alles) ? 3 : 2;
  const platz = LIEBER.findIndex((n) => alles.includes(n));
  return guete * 10 + (platz < 0 ? LIEBER.length : platz);
}

/** Geeignete deutsche Stimmen auf dem Gerät, die beste zuerst. Stimmen aus dem Internet bekämen den Text geschickt. */
export function deutsche(stimmen) {
  const alle = stimmen.filter((s) => istDeutsch(s) && s.localService && !BLECHERN.test(s.voiceURI) && !BLECHERN.test(s.name));
  const inland = alle.filter((s) => /^de[-_]DE$/i.test(s.lang));
  const namen = new Set();
  return (inland.length ? inland : alle)
    .sort((a, b) => rang(a) - rang(b))
    .filter((s) => !namen.has(s.name) && namen.add(s.name));
}

/** Gibt es zwar deutsche Stimmen, aber nur aus dem Internet? */
export function nurOnline(stimmen) {
  const alle = stimmen.filter(istDeutsch);
  return alle.length > 0 && alle.every((s) => !s.localService);
}

export const kurzname = (s) => s.name.replace(/^Microsoft /, '').replace(/ - .*$/, '').replace(/ \((Deutsch|German)\b.*$/, '');

/**
 * Teilt in Stücke aus ganzen Sätzen, je Zeile höchstens etwa 200 Zeichen. So klingt die Betonung natürlich.
 * Ein Punkt nach weniger als drei Zeichen beendet keinen Satz: „1.“, „z. B.“, „Dr.“
 */
export function abschnitte(text) {
  const stuecke = [];
  for (const zeile of text.split('\n')) {
    let woerter = [];
    let satzende = 0; // so viele Wörter gehören zu vollständigen Sätzen
    for (const wort of zeile.split(/\s+/).filter(Boolean)) {
      while (woerter.length && woerter.join(' ').length + 1 + wort.length > (satzende ? 200 : 1000)) {
        stuecke.push(woerter.splice(0, satzende || woerter.length).join(' '));
        satzende = 0;
      }
      woerter.push(wort);
      if (/[^\s.]{3}[.!?]+["“”«»)]*$/.test(wort)) satzende = woerter.length;
    }
    if (woerter.length) stuecke.push(woerter.join(' '));
  }
  return stuecke;
}
