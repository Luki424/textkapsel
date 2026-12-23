# Textkapsel

Ein QR-Code, der den ganzen Text selbst enthält, statt nur auf eine Webseite zu zeigen.

**Ausprobieren:** https://luki424.github.io/textkapsel/

Gedacht für Anleitungen am Gerät, Tafeln am Wanderweg, Aushänge und Notizen. Der Text steht im Link hinter dem `#`. Diesen Teil schickt der Browser nicht an den Server.

## Stand

Versuch, noch nicht für dauerhafte Aushänge. Das Format kann sich noch ändern, dann werden alte Codes unlesbar. Nach dem ersten Besuch läuft die Seite auf demselben Gerät auch ohne Netz. Der allererste Besuch braucht Netz, und Browser können gespeicherte Seiten wieder löschen, Safari zum Beispiel nach längerer Zeit ohne Besuch.

## Wie es funktioniert

Beide Seiten kennen denselben deutschen Beispieltext (`vorwissen.txt`, 300 kB). Ein Vorhersageverfahren lernt daraus, welches Zeichen wohl als Nächstes kommt, und speichert nur die Überraschungen. Es rechnet nur mit ganzen Zahlen, damit jeder Browser dieselben Bytes liefert.

| Text | Original | brotli | Textkapsel |
|---|---|---|---|
| `test/heizung.txt` | 1.814 Bytes | 924 | 553 |
| `test/stromausfall.txt` | 1.931 Bytes | 979 | 525 |
| 18 Texte in `test/fremd/` | 20.077 Bytes | 10.100 | 5.908 |

Die ersten beiden Texte wurden für dieses Projekt geschrieben, die übrigen sind Gesetze, Märchen und Gedichte. Für andere Textsorten und andere Sprachen sagt die Tabelle wenig aus.

## Entwickeln

Es braucht nur Node, keine Pakete.

```
node --test            # alle Tests
node testserver.mjs    # Seite im Heimnetz ausprobieren
node dienst-anlegen.mjs   # nach jeder Änderung an der Seite, sonst bleibt auf den Geräten die alte Fassung
```

## Vorarbeiten

- [Itty Bitty](https://github.com/arfct/itty-bitty) steckt seit 2018 ganze Webseiten in Links, gepackt mit LZMA.
- Das Verfahren ist mit lpaq von Matt Mahoney verwandt. Der Code hier ist eigenständig geschrieben.

## Herkunft und Rechte

- `vorwissen.txt` ist eine Auswahl aus den deutschen Sätzen des Sentence Collector von [Mozilla Common Voice](https://github.com/common-voice/common-voice), laut Projekt CC0.
- Die Texte in `test/fremd/` sind gemeinfrei, siehe [QUELLEN.md](test/fremd/QUELLEN.md).
- Für alles Übrige gibt es noch keine Lizenz, alle Rechte sind vorbehalten.
