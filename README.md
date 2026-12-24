# Textkapsel

Ein QR-Code, der den ganzen Text selbst enthält, statt nur auf eine Webseite zu zeigen.

**Ausprobieren:** https://luki424.github.io/textkapsel/

Gedacht für Anleitungen am Gerät, Tafeln am Wanderweg, Aushänge und Notizen. Der Text steht im Link hinter dem `#`. Diesen Teil schickt der Browser nicht an den Server.

## Stand

Versuch, noch nicht für dauerhafte Aushänge. Das Format kann sich noch ändern, dann werden alte Codes unlesbar.

## Aufkleber machen

Vorlage wählen oder selbst schreiben, dann drucken. Auf dem Blatt A4 stehen bis zu drei Größen zum Ausschneiden. Die Seite fragt nur: „Gibt es dort Handyempfang?“

- **Ja, auch schwach:** Der Code öffnet eine kleine Leseseite. Sie ist gepackt rund 9 kB groß und lädt auch bei schwachem Netz. In Chrome mit gedrosseltem Netz (50 kbit/s) stand der Text nach gut 2 Sekunden da.
- **Nein oder unsicher:** Der Code öffnet eine vorbereitete SMS, in der der ganze Text steht. Das geht ohne Netz und ohne diese Seite. Sie ist nur zum Lesen da, gesendet wird nichts, solange niemand auf Senden tippt.

Grenzen:

- Der erste Scan einer Leseseite braucht wenigstens schwaches Netz. Danach liest dasselbe Handy solche Codes auch ohne, sobald im gelben Kasten „Dein Handy kann solche Codes jetzt auch ohne Empfang lesen“ steht. Meist steht das sofort da, bei sehr schwachem Netz kann es ein paar Sekunden dauern. Im Blockierungsmodus des iPhones speichert Safari die Seite nicht.
- Safari löscht gespeicherte Seiten laut Berichten, wenn man Safari sieben Tage lang benutzt, ohne die Seite zu besuchen. Dann braucht der nächste Scan wieder Netz. Wo es keins gibt, passt der SMS-Code.
- In die SMS passen rund 1.200 Zeichen. Rechnen und Fristen zeigen kann sie nicht.
- Auf den großen Aufkleber passen etwa 5.000 Zeichen, auf die kleineren weniger. Ist etwas zu lang, sagt die Seite das und schneidet nichts ab.
- Texte mit Formel, Frist oder Ortscode öffnen die große Leseseite. Sie lädt beim ersten Mal deutlich länger, bei 50 kbit/s fast 40 Sekunden.

Den Aufkleber vor dem Aufkleben immer einmal scannen. SVG, Link, Formeln und Ortscode gibt es unter „Mehr für Bastler“.

## Wie es funktioniert

Beide Seiten kennen denselben deutschen Beispieltext (`vorwissen.txt`, 300 kB). Ein Vorhersageverfahren lernt daraus, welches Zeichen wohl als Nächstes kommt, und speichert nur die Überraschungen. Es rechnet nur mit ganzen Zahlen, damit jeder Browser dieselben Bytes liefert.

Verglichen an 40 ausgelosten Texten, 20 Kochrezepten und 20 Ortsbeschreibungen, zusammen 71.289 Bytes:

| Packer | allein | mit demselben Beispieltext |
|---|---|---|
| brotli | 37.180 Bytes | 30.794 |
| LZMA | 38.839 Bytes | 27.929 |
| zstd | 38.878 Bytes | 30.904 |
| **Textkapsel** | | **25.047** |

Die Textkapsel war bei jedem der 40 Texte am kleinsten. Gegenüber brotli allein spart sie ein Drittel. Ein großer Teil davon kommt vom Beispieltext: Bekommt LZMA ihn auch, sind es noch gut 10 %.

- Jeder Text wurde einzeln gepackt, bei den anderen Packern mit starken Einstellungen und ohne Kennung und Prüfsumme.
- LZMA mit Beispieltext ist gerechnet: gemessen wurde, um wie viel die Packung wächst, wenn der Text dahinter steht.
- Nicht verglichen sind Packer derselben Familie wie paq8 und Sprachmodelle. Sie packen vermutlich noch kleiner, brauchen aber mehr Zeit oder Speicher.
- Für andere Textsorten und andere Sprachen sagt die Tabelle wenig aus.

Auswahlregel und Skript zum Nachmessen stehen in [vergleich.mjs](vergleich/vergleich.mjs), die Einzelwerte in [ergebnis.json](vergleich/ergebnis.json). Die Texte stammen aus [Wikibooks](https://de.wikibooks.org) und [Wikivoyage](https://de.wikivoyage.org).

## Was die Seite im Text erkennt

- **Ortscodes**, zum Beispiel `Ort NH3-T2B-SYX`: Beim Lesen erscheinen die Koordinaten zum Durchgeben, auch ohne Netz. Der Knopf „Hier bin ich“ unter „Mehr für Bastler“ und in der Notfalltafel setzt den eigenen Standort ein, aber nur, wenn er auf höchstens 50 m genau gemessen ist.
- **Deutsche IBANs:** Tippfehler fallen auf, bevor der QR-Code gedruckt wird.
- **Akkus, Lampen und Solarmodule:** Angaben, die mit üblicher Technik nicht möglich sind, werden gemeldet. Dazu kommen Befundcodes aus dem Projekt [Patzercode](https://github.com/Luki424/patzercode).

Alles rechnet auf dem Gerät, und ersetzt wird nur auf Knopfdruck.

Grenzen: Orts- und Befundcodes zählen nur mit dem Wort davor. Erkannt werden nur deutsche IBANs und Orte in Deutschland samt Rand der Nachbarländer. Ob ein Konto dem richtigen Empfänger gehört, kann die Seite nicht prüfen. Leitstellen kennen den Ortscode nicht, beim Notruf also die Koordinaten nennen.

## Texte, die rechnen

Steht in einer Zeile ein Name, ein `=` und eine Formel, rechnet die Seite sie beim Lesen aus:

```
Benzin = 5? Liter
Öl = Benzin * 1000 / 50 ml
Säcke = aufrunden(Benzin / 2) Stück
Wartung = 15.05.2026 + 6 Monate
Haltbar = bis 31.03.2028
```

- `5?` ist eine Eingabe. Wer den Code scannt, kann sie ändern, und alles Weitere rechnet sich neu.
- Erlaubt sind `+ - * /`, Klammern, `aufrunden`, `abrunden` und `runden`. Der Rechenweg bleibt sichtbar.
- Fristen gehen mit Tagen, Wochen, Monaten und Jahren. Die Seite zeigt zum Beispiel „in 12 Tagen“ oder „seit 39 Tagen überfällig“.
- Ohne Eingabe rechnet die Seite nur Fristen aus, ohne beides bleibt der Text, wie er ist.

Grenzen: Einheiten werden nur angezeigt, nicht umgerechnet. Ergebnisse sind gerundet, ab 100 auf ganze Zahlen, ein Betrag von 149,97 € erscheint also als 150 €. Die Frist richtet sich nach der Uhr des Handys und erscheint erst beim Scannen, eine Erinnerung gibt es nicht. Prüf jede Formel vor dem Drucken von Hand. Nicht für Medikamente verwenden.

## Notfalltafel

Die Vorlage „Notfalltafel“ unter „Aushang für einen Ort“ macht aus wenigen Angaben eine Seite A4 zum Aushängen, zum Beispiel für ein Vereinsheim, eine Hütte oder ein Ferienhaus. Ohne Handy lesbar sind 112, Name, Koordinaten, Anfahrt und was es vor Ort gibt. Im QR-Code stecken dieselben Angaben und auf Wunsch ein längerer Text, bis etwa 4.000 Zeichen.

- Gedruckt wird nur mit gültigem Ortscode. Findet die Seite darin einen Tippfehler, muss der Vorschlag erst bestätigt werden.
- Auf dem Papier steht auch das Datum der nächsten Prüfung, zwölf Monate nach „Geprüft am“. Ist es vorbei, meldet die Tafel das beim Scannen.
- Passt der Text nicht auf eine Seite oder nicht in den QR-Code, sagt die Seite das und schneidet nichts ab.
- Die Angaben bleiben auf dem Gerät und werden nicht gespeichert.

Die Tafel ist kein amtlicher Rettungspunkt, und die Leitstelle kennt sie nicht. Vor dem Aushängen die Koordinaten auf der Karte prüfen und den gedruckten Code zur Probe scannen. Beim ersten Öffnen einer Kapsel braucht ein Handy Netz.

## Entwickeln

Es braucht nur Node, keine Pakete.

```
node --test            # alle Tests
node testserver.mjs    # Seite im Heimnetz ausprobieren
node vergleich/vergleich.mjs holen  # Texte für den Vergleich laden, danach ohne „holen“ messen
node bausteine-holen.mjs  # neue Fassung aus ../patzercode holen, danach dienst-anlegen.mjs
node blitz-anlegen.mjs    # nach jeder Änderung die kleine Leseseite l/ neu bauen, danach dienst-anlegen.mjs
node dienst-anlegen.mjs   # nach jeder Änderung an der Seite, sonst bleibt auf den Geräten die alte Fassung
```

## Auf Papier prüfen

[papiertest.pdf](papiertest/papiertest.pdf) zeigt, wie klein und wie lang ein Code auf deinem Drucker und mit deinem Handy sein darf. In Originalgröße drucken, jeden Code scannen und ankreuzen. Ergebnisse gibt es hier noch nicht.

## Vorarbeiten

- [Itty Bitty](https://github.com/arfct/itty-bitty) steckt seit 2018 ganze Webseiten in Links, gepackt mit LZMA.
- Das Verfahren ist mit lpaq von Matt Mahoney verwandt. Der Code hier ist eigenständig geschrieben.

## Herkunft und Rechte

- `vorwissen.txt` ist eine Auswahl aus den deutschen Sätzen des Sentence Collector von [Mozilla Common Voice](https://github.com/common-voice/common-voice), laut Projekt CC0.
- Die Texte in `test/fremd/` sind gemeinfrei, siehe [QUELLEN.md](test/fremd/QUELLEN.md).
- Die Dateien in `bausteine/` stammen aus dem Projekt Patzercode (MIT-Lizenz), die Bankliste von der Deutschen Bundesbank. Einzelheiten: [HERKUNFT.md](bausteine/HERKUNFT.md).
- Die Schriften Lexend und Source Sans 3 in `schrift/` stehen unter der SIL Open Font License, die Lizenztexte liegen daneben.
- Für alles Übrige gibt es noch keine Lizenz, alle Rechte sind vorbehalten.
