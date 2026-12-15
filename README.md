# HyperCalc

Ein schlanker Taschenrechner mit lokalem, passwortbasiertem Bildverschlüssler. Im Rechner öffnet die Eingabe `5555` den Dateibereich.

## Verschlüsselung

Die Bilddatei bleibt bytegenau erhalten. HyperCalc verschlüsselt den Dateiinhalt im Browser mit AES-256-GCM und leitet den Schlüssel mit PBKDF2-HMAC-SHA-256 (600.000 Iterationen) und einem zufälligen 128-Bit-Salt vom selbst gewählten Key ab. Jede Datei bekommt einen zufälligen 96-Bit-IV. Der authentifizierte `.edf`-Header enthält Formatversion, KDF-Parameter und Original-Dateiendung; Dateiname und Bildinhalt sind verschlüsselt. Der Header ist durch AES-GCM mitgeschützt.

Das Format enthält keine Wiederherstellungsfunktion. Ohne den genauen Key lässt sich der Inhalt nicht entschlüsseln. Verwende einen langen, einzigartigen Satz als Key und bewahre ihn sicher auf. Der Browser lädt die Bilddatei nicht auf einen Server hoch.

## Nutzung

Die Seite kann statisch über HTTPS ausgeliefert werden, zum Beispiel mit GitHub Pages. Es gibt keine Build-Schritte oder Abhängigkeiten.

## `.edf`-Container Version 1

| Feld | Länge |
| --- | ---: |
| Magic `HYPEREDF` | 8 Bytes |
| Version | 1 Byte |
| PBKDF2-Iterationen, Big Endian | 4 Bytes |
| Salt | 16 Bytes |
| AES-GCM-IV | 12 Bytes |
| Endungslänge, Big Endian | 2 Bytes |
| UTF-8-Dateiendung | variabel |
| AES-GCM-Ciphertext mit 128-Bit-Tag | variabel |

Die vollständigen Header-Bytes werden als AES-GCM Additional Authenticated Data verwendet. Die Endung bleibt absichtlich lesbar, damit ein künftiger Decryptor den Namenstyp rekonstruieren kann.
