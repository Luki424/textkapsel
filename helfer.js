// Kleine Helfer für die Oberfläche.

/** Baut ein Element. Inhalte kommen immer als Text auf die Seite, nie als HTML. */
export function neu(art, eigenschaften = {}, ...inhalt) {
  const e = Object.assign(document.createElement(art), eigenschaften);
  e.append(...inhalt);
  return e;
}

/** Ein Zeichen aus der Sammlung in index.html. */
export function zeichen(name) {
  const [svg, use] = ['svg', 'use'].map((art) => document.createElementNS('http://www.w3.org/2000/svg', art));
  svg.setAttribute('class', 'zeichen');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', `#z-${name}`);
  svg.append(use);
  return svg;
}

/** svg kommt aus code.js und enthält nur Zahlen, nie den Text. */
export const alsBild = (svg) => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;

export async function kopiere(text, knopf) {
  const vorher = knopf.dataset.name ??= knopf.textContent;
  let gut = true;
  try {
    await navigator.clipboard.writeText(text);
  } catch { // ohne https gibt es keine Zwischenablage, dann der alte Weg
    const feld = neu('textarea', { value: text, className: 'kopierfeld' });
    document.body.append(feld);
    feld.select();
    gut = document.execCommand('copy');
    feld.remove();
    knopf.focus();
  }
  knopf.textContent = gut ? 'Kopiert' : 'Kopieren klappt hier nicht';
  setTimeout(() => { knopf.textContent = vorher; }, 2000);
}

export function sichere(svg, name) {
  const adresse = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  neu('a', { href: adresse, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(adresse), 10000);
}

/** Vor jedem Ausmessen eines Druckblatts abwarten.
    Schriften: Mit der Ersatzschrift bricht der Text anders um. Fehlt eine Schrift, gilt die Ersatzschrift.
    Druckansicht: Dort ist ein gesperrtes Blatt unsichtbar und misst 0 mm. Jeder Text würde scheinbar passen. */
export async function messbar() {
  await Promise.allSettled(['Lexend', "'Source Sans 3'"].map((name) => document.fonts.load(`600 1rem ${name}`)));
  while (matchMedia('print').matches) await new Promise((weiter) => { setTimeout(weiter, 100); });
}
