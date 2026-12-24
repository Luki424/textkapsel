// Vorlagen für die zwei Wege der Startseite. Aufbau: Name auf dem Knopf, Überschrift, Text.
export const GERAET = [
  ['Heizung', 'Heizung entlüften', `1. Thermostat ganz aufdrehen und die Umwälzpumpe ausschalten.
2. Eine Schüssel unter das Ventil halten.
3. Das Ventil eine halbe Umdrehung öffnen.
4. Warten, bis nur noch Wasser kommt, dann schließen.
5. Den Wasserdruck prüfen.`],
  ['Motorsäge', 'Motorsäge tanken', `Mischung 1:50, wenn im Handbuch nichts anderes steht:
5 Liter Benzin und 100 ml Zweitaktöl.

Nur mit Helm, Handschuhen und Schnittschutzhose benutzen.`],
  ['Kaffeemaschine', 'Kaffeemaschine entkalken', `1. Wassertank leeren.
2. Entkalker nach Packung einfüllen.
3. Programm starten.
4. Zweimal mit klarem Wasser spülen.`],
  ['Leeres Blatt', '', ''],
];

/** Die Notfalltafel ist keine Textvorlage, sie öffnet ihr eigenes Formular. */
export const ORT = [
  ['Ferienwohnung', 'Willkommen', `WLAN: Name und Passwort stehen auf dem Router.
Müll: Die Tonnen stehen hinter dem Haus.
Heizung: nachts bitte auf Stufe 2.
Abreise bis 10 Uhr. Schlüssel in den Kasten legen.`],
  ['Vereinsheim', 'Wer zuletzt geht', `- Fenster und Türen schließen
- Licht und Heizung ausmachen
- Kühlschrank kontrollieren
- Müll mitnehmen
- Abschließen und Alarmanlage einschalten`],
  ['Leeres Blatt', '', ''],
];

/** Überschrift und Text werden zu einem Text: Die Leseseite macht aus der ersten Zeile wieder die Überschrift. */
export const alsText = (titel, text) => [titel.trim(), text.trim()].filter(Boolean).join('\n');
