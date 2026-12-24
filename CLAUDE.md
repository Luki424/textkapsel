# Textkapsel: Notizen zur Entwicklung

Sprache im Projekt: Deutsch.

## Worum es geht
Ein QR-Code, der den **ganzen Text selbst enthält**, statt nur auf eine Webseite zu zeigen. Er funktioniert ohne Server und nach dem ersten Laden auch ohne Netz.
Einsatz: Anleitungen direkt am Gerät, Wandertafeln im Funkloch, Aushänge für den Stromausfall, private Notizen.

**Der Kniff:** Beide Seiten kennen denselben kleinen deutschen Beispieltext (`vorwissen.txt`, 300 kB, gepackt etwa 109 kB). Ein Vorhersageverfahren ahnt damit das nächste Zeichen voraus und speichert nur die Überraschungen.

## Gemessen am 23.12.2026
| Text | Original | LZMA (nutzt Itty Bitty) | brotli | ohne Vorwissen | mit Vorwissen |
|---|---|---|---|---|---|
| test/heizung.txt | 1.814 Bytes | 1.016 | 924 | 795 | **562** |
| test/stromausfall.txt | 1.931 Bytes | 1.086 | 979 | 872 | **527** |

- Die letzten zwei Spalten sind **berechnete Größen** aus `messen.c`.
- Der echte Packer `kapsel.js` braucht **553 und 525 Bytes**, mit Länge und Prüfsumme.
- 18 fremde Texte (`test/fremd/`, zusammen 20.077 Bytes): brotli 10.100, `kapsel.js` ohne Vorwissen 8.694, mit Vorwissen **5.908**. Alle gemeinfrei, meist Gesetze und Märchen, also nicht typisch für Aushänge.
- QR-Größe bei Fehlerkorrektur L: etwa 85 statt 109 Kästchen je Seite (Heizung).
- Hochrechnung für den größten QR-Code (Version 40-L): rund 2.850 Bytes Nutzlast, also grob 9.000 Zeichen. Nicht getestet.
- Mehr Vorwissen half in Versuchen kaum: 600 kB und sogar 50 MB brachten nur wenige Bytes.
- Zwei selbst geschriebene Texte sind ein kleiner Test. Vor jeder öffentlichen Aussage mit mindestens 20 fremden Texten prüfen.

Nachmessen: `gcc -O3 messen.c -o messen -lm`, dann `./messen vorwissen.txt test/heizung.txt`. Ohne Compiler unter Windows: gleich in JavaScript nachbauen und mit diesen Zahlen vergleichen.

## Verfahren
Bitweises Context Mixing, verwandt mit lpaq, plus arithmetische Kodierung:
1. Sechs Modelle sagen das nächste Bit voraus: die letzten 0 bis 4 Zeichen und das laufende Wort. (`messen.c` hat zehn, die übrigen vier brachten nichts.)
2. Dazu ein Wiederholungsmodell, das die längste frühere Übereinstimmung fortsetzt.
3. Ein kleiner lernender Mischer gewichtet alle Vorhersagen. Er lernt nur am letzten Zehntel des Vorwissens, das spart die meiste Zeit und kostet nichts.
4. Vor dem eigentlichen Text läuft `vorwissen.txt` einmal durch. Danach haben Packer und Entpacker denselben Wissensstand.

## Die wichtigsten Fallstricke
1. **Nur ganze Zahlen verwenden.** `messen.c` rechnet mit Kommazahlen. Verschiedene Browser runden bei `Math.exp` und `Math.log` unterschiedlich, und ein einziges anderes Bit zerstört den Rest des Textes. Also `Int32Array`, `Math.imul` und fest eingecheckte Tabellen für stretch/squash.
2. **Das Vorwissen ist Teil des Formats.** Ändert sich ein Byte, sind alle gedruckten Codes unlesbar. SHA-256: `98dd877b2875ff1cdce304388dab02463611af2ae34d6266a785293c483070d0`. In `.gitattributes` als `vorwissen.txt -text` eintragen, sonst macht Git unter Windows andere Zeilenenden daraus.
3. **Die Adresse im QR-Code muss für immer bleiben.** Sie wird gedruckt. Vor der Veröffentlichung endgültig festlegen.
4. **Kamera-Apps schneiden Links womöglich ab.** Deshalb zuerst Schritt 0 testen.
5. **Text immer als Text anzeigen** (`textContent`), nie als HTML. Sonst kann ein fremder QR-Code Schadcode einschleusen.
6. **Prüfsumme speichern**, damit beschädigte Kapseln eine klare Meldung zeigen und keinen Buchstabensalat.

## Format (umgesetzt in `code.js`, ändern nur bis zum ersten gedruckten Code)
`https://luki424.github.io/textkapsel/#1<Daten>`
- `1` ist die Formatversion samt Vorwissen.
- `<Daten>`: Bytes zur Basis 43 mit `0-9 A-Z $ * + - . / :`. Diese Zeichen sind im Link erlaubt und im QR-Code besonders sparsam (nur 1,3 % Verlust). Leerzeichen und `%` weglassen.
- Das letzte Zeichen muss ein Buchstabe oder eine Ziffer sein, weil manche Apps Satzzeichen am Linkende abschneiden.
- QR-Code in zwei Abschnitten: Adresse im Byte-Modus, Daten im alphanumerischen Modus.
- Alles hinter `#` schickt der Browser nicht an den Server. Der Inhalt bleibt also privat.
- Daneben gibt es `…/textkapsel/l/#2<Daten>` für die Blitzseite: gleiches Verfahren, aber `blitz/starttext.txt` als Vorwissen.

## Schritte
0. ✅ **Risiko zuerst:** Testseite mit QR-Codes, deren Link 500, 900, 1.500 und 3.000 Zeichen lang ist. Mit dem Handy scannen. Kommt der Link vollständig an? Erst danach weiterbauen.
   **Ergebnis 23.12.2026:** Alle vier Längen kamen mit einem Android-Handy (Chrome 159) vollständig an, 3.000 Zeichen zweimal; dazwischen wurde einmal „nicht erkannt“ gemeldet. Gescannt vom Bildschirm, nicht von Papier. iPhone und andere Kamera-Apps sind ungetestet. Wiederholen: `node testserver.mjs`, dann `schritt0/codes.html`.
1. ✅ **Packer und Entpacker in JavaScript**, nur ganze Zahlen, ohne Pakete. Fertig, wenn 1.000 zufällige und 20 echte Texte exakt wieder herauskommen, auch leere Texte, Emojis und Umlaute, und die Größen höchstens 5 % über der Tabelle liegen.
   **Erledigt 23.12.2026:** `kapsel.js`, geprüft mit `node --test`. Aufbau der Bytes: 4 Bit Stellenzahl, Länge + 1 ohne führende 1, Text, 16 Bit Prüfsumme (CRC-16). Höchstens 65.534 Bytes Text.
   Ausprobiert und verworfen: doppelt so große Tabellen (rund 1 % kleiner, aber 49 statt 25 MB Speicher), halb so große (gut 1 % größer).
2. ✅ **Gleiches Ergebnis überall:** Node, Chrome, Firefox und Safari (oder iPhone) müssen dieselben Bytes liefern. Feste Prüfwerte einchecken.
   **Erledigt 23.12.2026:** Node 24, Chrome 159, Firefox 162, WebKit 27.2, ein Android-Handy und ein iPhone liefern für 23 Texte dieselben Bytes und denselben Lernstand (die Handys noch mit der ersten Fassung). Prüfen: `node testserver.mjs`, dann `schritt2/start.html`.
   Das iPhone brauchte 10,5 s zum Lernen, das Android-Handy 1,4 s. WebKit ohne JIT kommt am PC auf 10,9 s, vermutlich war am iPhone der Blockierungsmodus an. Die zweite Fassung braucht ohne JIT 2,1 s, mit JIT 0,2 bis 0,3 s.
   `schritt2/pruefwerte.json` ab dem ersten gedruckten Code nie mehr ändern: Weichen die Bytes ab, sind gedruckte Codes unlesbar. Dann braucht es eine neue Formatversion.
3. ✅ **Seite:** Text eingeben, QR-Code sehen und als SVG speichern. Beim Öffnen einer Kapsel den Text groß anzeigen, vorlesen lassen und kopieren.
   **Erledigt 23.12.2026:** `index.html`, `stil.css`, `seite.js` (Bedienung), `arbeiter.js` (rechnet im Hintergrund), `code.js` (Text zu Link und QR-Code und zurück), `basis43.js`, `qr.js`. Der ganze Weg ist in Chrome und WebKit geprüft. Firefox siehe Schritt 9. **Offen:** echte Handys, Papierausdruck. Die Druckbreite (0,5 mm je Kästchen) ist eine ungetestete Faustregel, siehe „Papiertest“.
   Die Seite baut den Link aus ihrer eigenen Adresse. Codes aus dem Testserver zeigen also ins Heimnetz und sind nur zum Ausprobieren.
4. ✅ **Offline:** Service Worker, damit die Leseseite nach dem ersten Besuch ohne Netz läuft.
   **Erledigt 23.12.2026:** `dienst.js` legt alle Dateien samt Prüfsummen auf dem Gerät ab. **Nach jeder Änderung an der Seite `node dienst-anlegen.mjs` ausführen**, sonst schlägt ein Test fehl und die Geräte behalten die alte Fassung. Geprüft in Chrome und WebKit mit ausgeschaltetem Server. **Offen:** echte Handys im Flugmodus.
   Grenzen: Der erste Besuch braucht Netz. Safari löscht gespeicherte Seiten laut Berichten nach 7 Tagen Nutzung ohne Besuch der Seite. Im Blockierungsmodus geht es nicht, siehe „Blitzseite“.
   Der Speicher gilt für alle Seiten unter `luki424.github.io`: nur Fächer anfassen, die mit `textkapsel-` beginnen.
5. ✅ **Bausteine:** Die Seite erkennt im Text Ortscodes, deutsche IBANs, Befundcodes und Angaben zu Akkus, Lampen und Solarmodulen. „Hier bin ich“ setzt den eigenen Standort als Ortscode ein.
   **Erledigt 24.12.2026:** `bausteine.js` (Erkennung), `standort.js` (Messung), `bausteine/` (Kopien aus `patzercode`, siehe `HERKUNFT.md`), `bausteine-holen.mjs`, `test/bausteine.test.mjs`, `test/standort.test.mjs`. Das Kapselformat ist unberührt. Geprüft in Chrome mit Schreiben, Ersetzen, nachgestelltem Standort, Lesen ohne Netz und 320 bis 1.200 px Breite. Firefox siehe Schritt 9. **Offen:** Safari, echte Handys: Standort im Freien messen und auf der Karte vergleichen, dann eine Kapsel im Flugmodus lesen.
6. ✅ **Notfalltafel:** Der Knopf „Notfalltafel erstellen“ öffnet ein Formular (`#tafel`) mit Vorschau. Gedruckt wird genau eine Seite A4, die ohne Handy lesbar ist. Der QR-Code enthält alle Angaben und einen Langtext.
   **Erledigt 24.12.2026:** `tafel.js` (Regeln und Kapseltext), `tafelseite.js` (Bedienung), `tafel.css` (Formular und Druckblatt), `test/tafel.test.mjs`. Das Kapselformat ist unberührt. Geprüft in Chrome 159: PDF mit genau einer Seite, auch randvoll und mit breiter Ersatzschrift. Der QR-Code daraus ergibt mit zxing wieder genau den Text, auch in Graustufen mit 150 dpi. Dazu 320 px Breite, ohne Netz und die Grenze von 50 m. Auf Papier gedruckt (HP DeskJet Plus 4100, 0,57 mm je Kästchen) ließ sich der Code mit dem Handy scannen. **Offen:** kleinste Kästchen mit 0,5 mm auf Papier, Drucken aus Safari und vom Handy. Firefox siehe Schritt 9.
7. ✅ **Rechenkapsel:** Ein Text kann rechnen und Fristen zeigen, zum Beispiel `Öl = Benzin * 1000 / 50 ml` und `Wartung = 15.05.2026 + 6 Monate`. Die Notfalltafel meldet damit beim Scannen, wenn ihre Prüfung überfällig ist.
   **Erledigt 24.12.2026:** `rechnen.js` (Regeln), `rechenanzeige.js` (Oberfläche), `rechnen.css`, `test/rechnen.test.mjs`. Das Kapselformat ist unberührt. Geprüft in Chrome 159 mit Vorlagen, Schreiben, Lesen ohne Netz und 320 bis 1.200 px Breite. Firefox siehe Schritt 9. **Offen:** Safari, echte Handys.
8. ✅ **Ehrlicher Vergleich** mit LZMA, brotli und zstd an 40 ausgelosten fremden Texten, jeweils allein und mit demselben Vorwissen.
   **Erledigt 24.12.2026:** `vergleich/vergleich.mjs` und `vergleich/ergebnis.json`. Die Textkapsel ist bei allen 40 Texten am kleinsten: 33 % kleiner als brotli allein, 10 % kleiner als LZMA mit demselben Vorwissen (je Text 5 bis 16 %). Öffentlich immer beide Zahlen nennen, sonst klingt der Vorsprung des Verfahrens größer, als er ist.
9. ✅ **Aufkleber, Blitzseite und SMS-Code:** neue Startseite, in zwei Schritten zum Aufkleber.
   **Erledigt 24.12.2026**, siehe die Abschnitte „Oberfläche und Aufkleber“, „Blitzseite“ und „SMS-Code“. Die Schreibseite aus Schritt 3 heißt jetzt „Mehr für Bastler“ (`#mehr`).
   Geprüft in Chrome 159: beide Wege mit beiden Antworten, 320 bis 1.280 px, hell und dunkel, Tastatur, Kontraste ab 4,5, ausgeschalteter Server, alle sieben Codes aus dem Papiertest. 20 Druckblätter als PDF: immer genau eine Seite A4, und jeder Code ergibt mit zxing genau den Text. Vom Papier und mit dem Handy am selben Tag von Luki geprüft, siehe unten. **Offen:** welche Handys und welche Aufklebergrößen Luki gescannt hat.
   **Firefox 162 am PC, geprüft 24.12.2026** (ferngesteuert, ohne sichtbares Fenster): Schreiben mit beiden Antworten, Tastatur, Vorlagen, Notfalltafel mit nachgestelltem Standort, Lesen auf beiden Seiten, Vorlesen (ohne Ton), Kopieren, SVG speichern, Rechnen, ausgeschalteter Server auch nach Neustart des Browsers, 320 bis 1.280 px hell und dunkel. 22 Aufkleberblätter und zwei Notfalltafeln als PDF: eine Seite A4, jeder Code ergibt mit zxing den richtigen Text. Dabei gefunden und behoben: leere Zusatzseiten beim Drucken, siehe „Oberfläche und Aufkleber“. **Offen:** der echte Druckdialog von Firefox und Firefox auf dem Handy.
   **WebKit 27.2 am PC (Technik von Safari), geprüft 24.12.2026** mit Playwright: derselbe Umfang wie in Firefox, der Ablauf zusätzlich als iPhone 15 mit Touch. 22 Aufkleberblätter und fünf Notfalltafeln in der Druckansicht, jeder freigegebene Code ergibt mit zxing den richtigen Text. Dabei gefunden und behoben: Ladebalken über „Weiter“ und Messen in der Druckansicht, siehe „Oberfläche und Aufkleber“. **Offen**, weil dieser WebKit-Bau es nicht kann: Seitenumbruch beim Drucken, Datumsfeld, echtes Vorlesen (hier mit Attrappen geprüft). Dazu ein echtes iPhone und ein echter Mac.

Das Lernen des Vorwissens dauert als C-Programm etwa 1,5 Sekunden, mit `kapsel.js` in Node auf einem PC etwa 0,1 Sekunden. Zweite Fassung auf dem Handy noch messen, einen Ladebalken zeigen und bei Bedarf das Vorwissen kürzen (150 kB kosten nur rund 20 bis 40 Bytes je Text).

## Oberfläche und Aufkleber
- Ansichten stehen in der Tabelle `ANSICHTEN` in `seite.js`: leer (Start), `#geraet` und `#ort` (Schreiben), `#drucken`, `#sms` (Ansicht der SMS), `#tafel`, `#mehr`, `#1…` (große Leseseite), `#2…` (Umleitung auf `l/`).
- `aufkleber.js` (Regeln, mit Tests), `aufkleberseite.js` (Bedienung), `aufkleber.css`, `vorlagen.js`, `wahl.js` (welcher Code, welche Größen). Geteilt: `helfer.js`, `funde.js`, `absaetze.js`.
- Gefragt wird nur nach dem Handyempfang. Die Technik dahinter nie zur Wahl stellen.
- Kontakt-Code, Termin-Code und „Text lesbar aufs Blatt drucken“ hat Luki verworfen. Nicht wieder vorschlagen.
- Drucken geht nur, solange `data-druckbar` am `body` steht. Jede Änderung am Text nimmt es sofort weg, und `codewerk` verwirft Codes, die zu einem älteren Text gehören.
- `page: bogen` und `page: tafel` gehören an den `body`, nie an das Blatt darin. Sonst druckt Firefox ein bis zwei leere Seiten mehr. Chrome zeigt den Fehler nicht. Ein Test in `test/aufkleber.test.mjs` hält das fest.
- `messbar()` wartet auf die Schriften und darauf, dass die Druckansicht vorbei ist. Dort ist ein gesperrtes Blatt ausgeblendet und misst 0 mm. Bis 24.12.2026 wurde so ein zu volles Blatt freigegeben, wenn die Druckansicht während der Berechnung offen war. Nachgestellt in Chrome und WebKit, beim Erzeugen eines PDFs in Chrome trat es nicht auf.
- Der Ladebalken `#laden` liegt fest am unteren Rand, genau dort sitzt auf dem Handy „Weiter“. Er fängt deshalb nie Klicks ab und ist beim Schreiben und Drucken nur eine 6 px hohe Linie. Vorher waren bis zu 85 % des Knopfs verdeckt, solange das große Vorwissen lud.
- Nie Text abschneiden und nie die Schrift unter die Entwurfsgröße drücken. Ist die Überschrift lang, rücken erst die Aufkleber zusammen, dann fällt die mittlere Größe weg, und die Seite sagt es. Höchstens 60 Zeichen Überschrift.
- Lange Wörter trennt der Browser (`hyphens: auto`). Ein frisches Chrome-Profil hat dafür noch kein deutsches Wörterbuch und bricht ohne Strich um, auch beim Prüfen mit Playwright.
- Vorlagen ersetzen eigenen Text erst nach einer Rückfrage auf der Seite. Gespeichert wird nichts.
- Schriften liegen in `schrift/` und kommen nie von fremden Servern. Vor jedem Ausmessen eines Druckblatts `messbar()` abwarten, auch nach einer Wartezeit dazwischen. Die große Leseseite nutzt absichtlich die Systemschrift, sonst teilen sich Schriften und Vorwissen das langsame Netz.
- Gemessen an fremden Texten passen auf den großen Aufkleber 5.450 bis 5.850 Zeichen, auf den mittleren 1.700 bis 2.000, auf den kleinen 950 bis 1.150 (Blitzseite).

## Blitzseite
- `l/index.html` ist eine einzige Datei, gepackt rund 9 kB, erzeugt aus `blitz/` (`anmelden.js` als eigenes kleines Skript im Kopf), `kapsel.js`, `basis43.js`, `link.js`, `stimme.js` und `absaetze.js`. Nie von Hand ändern.
- Reihenfolge nach jeder Änderung: `node blitz-anlegen.mjs`, dann `node dienst-anlegen.mjs`, dann `node --test`.
- `l/` ist ab dem ersten gedruckten Aufkleber eine Adresse für immer. Ordner nie umbenennen.
- `blitz/starttext.txt` (3 kB) ist Teil des Formats, `blitz/pruefwerte.json` hält es fest. Nach dem ersten Druck beides nie mehr ändern.
- Ihr Fach heißt `blitzkapsel-…` und nicht `textkapsel-…`, sonst räumt `dienst.js` es weg.
- Texte mit Formel, Frist oder Ortscode gehen auf die große Leseseite, alle anderen auf die Blitzseite, auch lange.
- Zwölf selbst geschriebene Anleitungen brauchen zusammen 10 % mehr Bytes als mit dem großen Vorwissen, längere Texte 20 bis 25 %.
- Vom Öffnen bis zum Text, Chrome mit gedrosseltem Netz (Verzögerung 500, 300 und 100 ms), gepackt ausgeliefert, ohne Verbindungsaufbau über https, je eine Messung am 24.12.2026:

| Netz | große Leseseite | Blitzseite |
|---|---|---|
| 50 kbit/s | 37,3 s | 2,2 s |
| 200 kbit/s | 10,6 s | 0,8 s |
| 1,5 Mbit/s | 2,3 s | 0,2 s |

- **Handytest 24.12.2026 mit der veröffentlichten Seite, vom Papier:** Über Mobilfunk las Luki den ersten Aufkleber sofort. Ein zweiter im Flugmodus ging erst beim zweiten Versuch. Wahrscheinlich war die Seite beim ersten Mal noch nicht gespeichert, nachgewiesen ist das am Handy nicht.
- Gespeichert ist die Seite erst, wenn im gelben Kasten „Dein Handy kann solche Codes jetzt auch ohne Empfang lesen“ steht. Flugmodus davor: Der nächste Scan scheitert. Beim nächsten Besuch mit Netz holt die Seite es nach.
- **Schneller bereit seit der Fassung nach dem Handytest:** `blitz/anmelden.js` steht ganz oben in der Seite und meldet den Dienst an, während der Rest noch lädt. Der Dienst nimmt die eben geladene Seite aus dem Zwischenspeicher des Browsers (`force-cache`) und holt sie nur dann neu, wenn die Prüfsumme nicht passt. Beides nicht zurückbauen.
- Zeit vom Text bis „gespeichert“, am PC mit gedrosseltem Netz nachgestellt am 24.12.2026 (Median aus 2 bis 3 Läufen). Der Text selbst erscheint praktisch gleich schnell. Am Handy noch nicht gemessen:

| Netz | Chrome vorher | Chrome jetzt | WebKit vorher | WebKit jetzt |
|---|---|---|---|---|
| 50 kbit/s | 1,23 s | 0,16 s | 1,26 s | 0,18 s |
| 200 kbit/s | 0,68 s | 0,04 s | 0,73 s | 0,05 s |
| 1,5 Mbit/s | 0,26 s | 0,03 s | 0,29 s | 0,03 s |

- WebKit ohne festes Profil (ähnlich einem privaten Tab) teilt den Zwischenspeicher nicht mit dem Dienst und lädt die Seite ein zweites Mal: 2,3 s bei 50 kbit/s.
- Im Blockierungsmodus des iPhones geht es gar nicht: WebKit schaltet dort Service Worker, Cache API und Sprachausgabe ab (`disableInLockdownMode` in `UnifiedWebPreferences.yaml`, gelesen am 24.12.2026). Der Satz und der Knopf „Vorlesen“ fehlen dann. Am Gerät nicht geprüft.
- Ohne Netz richtig prüfen: GitHub Pages erlaubt 10 Minuten Zwischenspeicher. So lange öffnet Chrome die Seite auch ohne den Dienst, und ein Test besteht zu Unrecht. Also vorher `Network.clearBrowserCache` und danach `fromServiceWorker()` abfragen.

## SMS-Code
- Aufbau: `SMSTO:0000:<Text>`, Leerzeile, „Nur lesen, nicht senden.“ Die 0000 ist keine echte Nummer. Gesendet wird nichts.
- `HOECHSTENS` in `sms.js` steht auf 1.304 Bytes, das sind rund 1.200 Zeichen Text. Umlaute zählen doppelt.
- **Handytest 24.12.2026:** Luki hat im Flugmodus Codes mit 645, 977 und 1.304 Bytes vom Bildschirm gescannt, alle kamen vollständig an. Längere sind nicht getestet, also die Grenze ohne neuen Test nicht erhöhen. Vom Papier ging am selben Tag ein Code mit 1.258 Bytes (großer Aufkleber, 0,64 mm je Kästchen).
- Je länger die SMS, desto feiner der Code: Ab 426 Bytes fällt der kleine Aufkleber weg, ab 719 auch der mittlere.
- Rechnen und Fristen gehen in der SMS nicht, dafür gibt es eine Meldung.

## Bausteine
- Dateien in `bausteine/` nie hier ändern, sondern im Projekt `patzercode`, dann `node bausteine-holen.mjs` und `node dienst-anlegen.mjs`. Erst `patzercode` veröffentlichen, dann hier, sonst stimmt die Herkunftsangabe nicht.
- Ungenau gemessene Standorte nie einsetzen. Die Grenze steht in `standort.js` (`GRENZE_M`) und darf nicht ohne Grund steigen, denn ein falscher Ort auf einer Notfalltafel ist gefährlich.
- Nichts von selbst ersetzen. Nur wer die Vorlage hat, kann einen Vorschlag bestätigen.
- Kein Fehlalarm ist wichtiger als jeder Treffer. Neue Erkennung nur mit Gegenbeispielen in `test/bausteine.test.mjs`.
- „möglich“ nie als „geprüft“ anzeigen, und nie behaupten, ein Konto gehöre dem richtigen Empfänger.
- Die Quellenangabe der Deutschen Bundesbank muss auf der Seite bleiben.
- Nur ausgedachte IBANs in Tests und Beispielen.
- Ortscodes und Befundcodes zählen nur mit dem Wort davor („Ort“, „Ortscode“, „Standort“, „Treffpunkt“, „Befund“, „Befundcode“), denn jeder Befundcode ist auch ein gültiger Ortscode. Reine Ziffern zählen nur fehlerfrei, sonst würde aus einem Datum ein kaputter Code.
- Technikangaben werden je Absatz geprüft. Stehen Kapazität und Gewicht in verschiedenen Absätzen, bleibt die Seite still.
- Der Standort geht nur über https. Aus dem Testserver im Heimnetz (http) gibt das Handy ihn nicht heraus.
- Die Bankliste gilt bis zum 7.3.2027. Danach im Projekt `patzercode` erneuern, holen und veröffentlichen. Die Seite weist sonst selbst auf die veraltete Liste hin.
- Die Offline-Ablage wächst um rund 190 kB. Geladen werden die Bausteine nur, wenn der Text sie braucht.

## Notfalltafel
- Drucken geht nur, solange `data-druckbar` am `body` steht. Das setzt `tafelseite.js` erst, wenn alle Pflichtfelder stimmen, der Text auf die Seite passt und der QR-Code zu genau diesem Stand gehört. Jede Eingabe nimmt es sofort weg. `tafel.css` sperrt damit auch Strg+P.
- Pflicht sind Name, Ortscode, mindestens ein Schritt der Anfahrt und „Geprüft am“. Das Datum nie vorbelegen, sonst behauptet das Blatt eine Prüfung, die niemand gemacht hat.
- Ein reparierter Ortscode ist nur ein Vorschlag. Erst der Knopf „Ja, … übernehmen“ setzt ihn ein.
- Das Blatt ist in mm gebaut, 296 mm hoch (1 mm Luft gegen eine zweite Seite) und wird für die Vorschau nur verkleinert. So bricht der Text dort wie im Druck um. 8 mm Reserve gibt es nur auf dem Bildschirm.
- Text und QR-Code bleiben oben und seitlich mindestens 5 mm und unten 14 mm vom Papierrand weg. Ein HP DeskJet Plus 4100 druckt die untersten 12,7 mm nicht, und im PDF fällt das nicht auf.
- Reicht der Platz nicht, schaltet `tafelseite.js` die engere Stufe `.eng` ein. Reicht auch die nicht, kommt eine Meldung. Nie abschneiden und die Schrift nie weiter verkleinern.
- QR-Code: 60 mm mit Rand, höchstens 65 mm, mindestens 0,5 mm je Kästchen. Das reicht für etwa 4.000 Zeichen.
- Die Zeile `Nächste Prüfung = TT.MM.JJJJ + 12 Monate` steht immer im QR-Code, das Datum auf dem Papier rechnet `naechstePruefung` mit demselben Code aus. Damit ist jede Tafel eine Rechenkapsel: Änderungen an `rechnen.js` immer auch mit Telefonnummern, Türcodes und Öffnungszeiten im Langtext prüfen.
- Die 112 und die Pflichthinweise stehen fest in `index.html`. Kein Grün, kein weißes Kreuz und keine Nummern wie bei amtlichen Rettungspunkten.
- Eine ausgehängte Tafel ist ein dauerhafter Aushang: Ab dann gelten die Regeln unter „Veröffentlichung“ für Format und Vorwissen.
- Den Weg vom PDF zurück zum Text prüft kein Test im Projekt, weil das einen QR-Leser bräuchte. Nach Änderungen am Blatt in Chrome ein PDF erzeugen und den Code auslesen.

## Rechenkapsel
- Nie `eval` oder etwas Ähnliches. `rechnen.js` kennt nur Zahlen, Namen, Grundrechenarten und Runden.
- Der Rechenweg bleibt beim Lesen immer sichtbar. Bei leerem Feld oder Teilen durch null steht „–“, nie ein alter Wert.
- Gewöhnliche Texte dürfen nie zur Rechenkapsel werden. Neue Schreibweisen nur mit Gegenbeispielen in `test/rechnen.test.mjs`.
- Gerechnet wird nur, wenn der Text eine Eingabe (`5?`) hat. Sonst zählen allein die Fristen. Vorher wurde auf einer Tafel aus „Öffnungszeiten = 9 - 17 Uhr“ der Wert „-8 Uhr“.
- Zahlen mit einer Null davor (`0815`, `05321 / 4711`) sind nie eine Rechnung, und eine Zahl ohne Rechnung bleibt genau so stehen, wie sie geschrieben wurde.
- Der Hinweis „Nicht für Medikamente verwenden“ bleibt stehen, und es gibt keine Vorlagen dafür.
- Die Schreibweise nach dem ersten gedruckten Aufkleber nur noch erweitern, nie ändern. Sonst rechnen gedruckte Aufkleber falsch.
- Einheiten werden nur angezeigt, nicht umgerechnet. Die Frist richtet sich nach der Uhr des Handys und erscheint erst beim Scannen.

## Papiertest
- `papiertest/papiertest.pdf`: zwei Seiten A4 zum Drucken bei 100 % und Ankreuzen, für zwei Handys. Seite 1 prüft, wie klein (A1 bis A4: 0,7 / 0,5 / 0,4 / 0,3 mm je Kästchen) und wie lang (B1 bis B3: 230, 1.899 und 5.100 Zeichen) ein Code sein darf. Seite 2: ohne Netz, wenig Licht, schräg, gebogen, Folie, Schmutz und der Standort im Freien.
- Am 24.12.2026 vom PDF ausgelesen: Alle sieben Codes ergeben den richtigen Text, die Maße stimmen, und `code.js` erzeugt noch dieselben Links. B1 ist eine Rechenkapsel.
- **Offen:** Ausdruck und Ergebnisse. Danach die Grenzen anpassen: `KAESTCHEN_MM` in `code.js`, `tafel.js` und `wahl.js`, `KAESTCHEN_HOECHSTENS` in `aufkleber.js` und `GRENZE_M` in `standort.js`. Kleiner als 0,5 mm nur, wenn A3 auch im Härtetest auf beiden Handys klappt.
- Das Blatt enthält gedruckte Codes. Bei einer neuen Formatversion braucht es ein neues Blatt.

## Vorlesen
- `stimme.js` wählt die beste deutsche Stimme auf dem Gerät und lässt Apples acht blecherne Stimmen (Eddy, Flo, Großmutter …) weg. Bei mehreren gibt es eine Auswahl.
- Stimmen aus dem Internet werden nie benutzt, weil sie den Text an den Anbieter schicken.
- Chrome auf Android meldet nur „Deutsch“, keine einzelnen Stimmen. Dort lässt sich die Stimme nur in den Android-Einstellungen ändern.

## Vorarbeiten
- Itty Bitty (2018): Webseite komplett im Link, gepackt mit LZMA. https://github.com/arfct/itty-bitty
- Sprachmodell als Packer: https://github.com/Sidaartha/llm-text-compression. Packt stärker, braucht aber ein großes Modell auf dem Gerät.
- lpaq/paq von Matt Mahoney: Vorbild für das Verfahren. Dessen Code steht unter GPL, deshalb **nicht kopieren**, sondern selbst schreiben.
- Die Kombination aus kleinem deutschem Vorwissen und QR-Code wurde in einer kurzen Suche nicht gefunden. Das ist kein Beweis für Neuheit. In der README so vorsichtig formulieren.

## Lizenzen
- `vorwissen.txt`: zufällige Auswahl aus `sentence-collector.txt` (Deutsch) von Mozilla Common Voice, laut Projekt CC0. https://github.com/common-voice/common-voice
- `messen.c`, `test/heizung.txt` und `test/stromausfall.txt`: für dieses Projekt geschrieben, wie der übrige Code noch ohne Lizenz.
- `test/fremd/`: gemeinfrei, siehe `test/fremd/QUELLEN.md`.
- `schrift/`: Lexend und Source Sans 3, SIL Open Font License, unverändert von Fontsource, Lizenztexte liegen daneben.
- `bausteine/`: MIT-Lizenz, Bankliste von der Deutschen Bundesbank, siehe `bausteine/HERKUNFT.md`.
- Der Name `textkapsel` war am 23.12.2026 in der GitHub-Suche frei.

## Veröffentlichung
- Seit 23.12.2026 öffentlich unter https://luki424.github.io/textkapsel/. Konto und Projekt nie umbenennen oder löschen, sonst öffnen gedruckte Codes die Seite nicht mehr.
- Eine eigene Domain geht später noch: GitHub Pages leitet die alte Adresse dorthin um. Vor dem Umstieg mit einem echten Code testen.
- Noch ohne Lizenz, also alle Rechte vorbehalten. Offen ist, ob MIT folgt.
- Luki hat am 24.12.2026 entschieden: Der Hinweis „noch nicht für dauerhafte Aushänge“ bleibt vorerst in der README.
- Vor dem ersten dauerhaften Aushang: Papiertest, und danach Format und Vorwissen nie mehr ändern.
