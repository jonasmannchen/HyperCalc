# HyperCalc

Ein schlanker Taschenrechner mit lokalem Datei-Encrypter und -Decryptor. Im Rechner öffnet `5555` den Encrypter, `6161` den Decryptor.

## Verschlüsselung

Dateien beliebiger Art, auch ohne Endung, werden bytegenau mit AES-256-GCM verschlüsselt. Der Schlüssel wird im Browser mit PBKDF2-HMAC-SHA-256 (600.000 Iterationen), einem zufälligen 128-Bit-Salt und AES-GCM mit 128-Bit-Authentifizierungstag abgeleitet. Jede Datei bekommt einen zufälligen 96-Bit-IV. Die vollständigen Header-Bytes sind als Additional Authenticated Data geschützt.

Die Originaldateiendung steht absichtlich im authentifizierten Header. Version 2 speichert den ursprünglichen Dateinamen verschlüsselt zusammen mit den Bildbytes. Der `.edf`-Download selbst erhält einen zufälligen Namen aus sieben unterschiedlichen Buchstaben. Der Decryptor unterstützt außerdem Version-1-Dateien und speichert diese als `wiederhergestellt.<endung>`.

Dateien und Keys werden nur im Browser verarbeitet und nicht zu einem Server hochgeladen. Das Format hat keine Wiederherstellungsfunktion: Ohne den richtigen Key kann der Inhalt nicht entschlüsselt werden. Ein kurzer Key kann trotz starker Verschlüsselung leichter erraten werden; verwende einen langen, einzigartigen Satz und bewahre ihn sicher auf.

## Nutzung

Die Seite ist statisch und benötigt keine Abhängigkeiten oder Build-Schritte. Für die Web Crypto API wird HTTPS benötigt; GitHub Pages stellt die Seite über HTTPS bereit.

## `.edf`-Container Version 2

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

Der entschlüsselte Version-2-Inhalt beginnt mit der 2-Byte-Länge des UTF-8-Dateinamens (Big Endian), gefolgt vom Dateinamen und den ursprünglichen Dateibytes. In Version 1 war der Inhalt direkt die Originaldatei; der Decryptor erkennt das anhand der Versionsnummer.
