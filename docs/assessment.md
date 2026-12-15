# Coach-Beurteilung

Die Seite **Befund** zeigt einen automatischen Tagesvergleich und frühere Beurteilungen. Der Tab **Coach** mit eigenem API-Schlüssel bleibt davon unabhängig.

## Tagesablauf

Der Workflow `Tagesbefund` prüft ab 10 Uhr in Europe/Berlin nach dem Datenexport und zusätzlich per Zeitplan den Stand auf `main`. Er verwendet ausschließlich das vorhandene verschlüsselte Paket. Er fragt keine Anbieter oder KI-Dienste ab. `tools/tagesbefund.py` verarbeitet den Klartext im Arbeitsspeicher. Das App-Passwort erhält nur der Verarbeitungsschritt. In Git gelangt nur der neu verschlüsselte und zur Kontrolle wieder geöffnete Umschlag.

Gibt es bereits eine Beurteilung für den heutigen Kalendertag, bleibt sie unverändert, auch bei externer Herkunft. Bei fehlenden aktuellen Messwerten wartet der Lauf auf neue Daten. Fehlen die Nachtwerte, ist ab 14 Uhr ein gekennzeichneter Rückblick auf gestern möglich, sofern das Paket auch heutige Messungen enthält. Ungültige vorhandene Befunde stoppen die Veröffentlichung. Bei parallelen Änderungen scheitert der normale Git-Push und der nächste Lauf prüft den neuen Bestand erneut.

Die neutrale Zusammenfassung vergleicht Schlaf, Ruhepuls und nächtliche HRV mit dem eigenen Durchschnitt der 28 vorherigen Kalendertage. Mindestens sieben Messtage sind nötig. Für Schritte und andere Tagessummen wird der abgeschlossene Vortag verwendet. Die Datei enthält bis zu 30 Beurteilungen. Die Werte dienen zur Selbstbeobachtung. Es gibt keine automatische Diagnose oder Trainingsfreigabe.

Im Beispielmodus (Schaltfläche „Mit Beispieldaten ansehen“) liegt eine erfundene Beurteilung im Skript `assessment.js`. Es wird dabei nichts geladen und nichts gespeichert.

## Datei

| | |
|---|---|
| Name | `assessment.enc.json` |
| Ort | Wurzel des Repos, neben `data.enc.json` |
| Inhalt | nur der Umschlag, nie die Klartext-JSON |

Fehlt die Datei, ist sie kein gültiger Umschlag oder lässt sie sich nicht öffnen, zeigt Befund einen ruhigen Hinweis. Heute, Trends, Sport, Körper, Coach und Mehr laufen weiter.

`data.enc.json` und der Workflow **Daten-Export** schreiben nur das Datenpaket und `export/state/`. Sie fügen `assessment.enc.json` nicht hinzu und löschen sie nicht. Die Beurteilung nicht unter `export/` ablegen.

## Umschlag

Gleiches Format wie `data.enc.json`:

| Feld | Wert |
|---|---|
| `format` | `gesundheit-v1` |
| `algorithm` | `AES-GCM-256` |
| `kdf` | `PBKDF2-SHA256` |
| `iterations` | `600000` |
| `salt` | Base64, 16 Bytes, **bei jedem Siegel neu** |
| `iv` | Base64, 12 Bytes, bei jedem Siegel neu |
| `ciphertext` | Base64, AES-GCM inklusive Prüfsumme |

Schlüsselableitung: PBKDF2-HMAC-SHA256 über das Passwort (UTF-8), Salt und 600000 Runden, 32 Bytes. Danach AES-GCM mit 128-Bit-Tag.

Additional Authenticated Data: die UTF-8-Bytes von `gesundheit-assessment-v1`.

Das ist absichtlich nicht dasselbe AAD wie bei `data.enc.json` (`gesundheit-v1`). Die beiden Dateien lassen sich nicht gegeneinander austauschen. Salt und AAD hängen nicht am Salt des Datenpakets. Ein neues Export-Siegel von `data.enc.json` macht die Beurteilung nicht unlesbar.

Das Passwort ist dasselbe wie für `data.enc.json`. Die App speichert es nicht. Beim Entsperren behält sie den PBKDF2-Basisschlüssel (nicht exportierbar, nur `deriveKey`). Damit leitet sie den AES-Schlüssel der Beurteilung aus deren eigenem Salt ab, auch wenn es vom Salt in `data.enc.json` abweicht. Wer „Auf diesem Gerät angemeldet bleiben“ wählt, behält diesen Basisschlüssel neben dem bisherigen Datenschlüssel in IndexedDB. Nach einem normalen Entsperren gibt es keine zweite Passwortabfrage.

Ein gemerkter Zugang aus einer älteren App-Version hat den Basisschlüssel noch nicht. Dann bittet Befund einmal ruhig darum, sich abzumelden und neu zu entsperren. Danach bleibt die Datei mit dem gemerkten Zugang lesbar.

## Skript

Nur Python-Standardbibliothek und `cryptography` (`tools/requirements.txt`, dasselbe Paket wie der Export).

```bash
pip install -r tools/requirements.txt
export GESUNDHEIT_APP_PASSWORT='…'   # dasselbe Passwort wie für data.enc.json, nicht ins Repo
python3 tools/seal_assessment.py beurteilung.json -o assessment.enc.json
```

Ohne `-o` schreibt das Skript den Umschlag auf die Standardausgabe. `-` als Eingabe liest die Klartext-JSON von der Standardeingabe.

Das Passwort kommt nur aus `GESUNDHEIT_APP_PASSWORT`. Der Export-Workflow nennt dasselbe Geheimnis `HEALTH_APP_PASSWORD`; der Wert ist derselbe, der Name der Variable für dieses Skript ist `GESUNDHEIT_APP_PASSWORT`.

Die Klartext-Datei nicht committen. Keine echten Messwerte, kein Passwort und keinen Schlüssel ins Repo legen.

## Schema `gesundheit-assessment-v1`

Die App kennt keine festen Kennzahlen. Tabellen, Pläne und Diagramme tragen ihre Spalten und Reihen selbst. Unbekannte Zusatzfelder werden ignoriert. Texte werden so angezeigt, wie sie in der Datei stehen (Zahlen in Zellen werden auf Deutsch formatiert). Höchstens 30 Beurteilungen, die neueste oben.

Eine Datei ist entweder **eine** Beurteilung oder ein Umschlag mit einem Array `assessments` (älteste dürfen darin stehen; sortiert wird nach `assessedAt`). Bei einer einzelnen Beurteilung kann `history` ältere Kurzfassungen enthalten.

### Beurteilung

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `schema` | ja, am obersten Objekt | immer `gesundheit-assessment-v1` |
| `assessedAt` | nein | Datum oder Zeitpunkt, ISO-8601, z. B. `2026-12-05T07:30:00+01:00` |
| `source` | nein | kurze Herkunft, z. B. Name des Bots |
| `verdict` | nein | Gesamteinschätzung, siehe unten |
| `tables` | nein | Liste von Tabellen |
| `plan` | nein | eine Tabelle, gedacht als Wochenplan |
| `hints` | nein | Liste kurzer Hinweistexte. `notes` wird genauso gelesen |
| `series` | nein | Zahlenreihen für Diagramme. `charts` wird genauso gelesen |
| `history` | nein | ältere Beurteilungen oder Kurzfassungen, nur wenn nicht `assessments` genutzt wird |

`verdict`

- `neutral` im Feld `level` zeigt den täglichen Vergleich ohne Ampel.

| Feld | Bedeutung |
|---|---|
| `level` | `good` (erholt), `mid` (mittel), `bad` (nicht erholt). Auch `green` / `amber` / `red` und die Wörter `erholt`, `mittel`, `nicht erholt` |
| `label` | kurze Beschriftung der Ampel. Fehlt sie, nimmt die App Erholt, Mittel oder Nicht erholt |
| `text` | ein Absatz Gesamteinschätzung |

### Tabelle

Gilt für Einträge in `tables` und für `plan`.

| Feld | Bedeutung |
|---|---|
| `title` | Überschrift |
| `note` | optionaler Satz unter der Tabelle |
| `columns` | Spalten, in dieser Reihenfolge. Entweder eine Zeichenkette oder `{ "key": "value", "label": "Aktuell" }` |
| `rows` | Zeilen, siehe unten |

Eine Zeile ist ein Array passend zu `columns`, oder ein Objekt:

```json
{ "cells": ["Schlaf (Beispiel)", "6,8 h", "7,4 h", "knapp"], "tone": "mid" }
```

`tone` färbt die letzte Zelle: `good`, `mid` oder `bad`. Bei Spalten mit `key` kann die Zeile auch direkt die Schlüssel tragen: `{ "name": "Schlaf", "value": "6,8 h", "tone": "good" }`.

Empfohlene Spalten einer Kennzahl-Tabelle: Kennzahl, Aktuell, Vergleich, Einordnung. Empfohlene Spalten von `plan`: Tag, Einheit, Dauer, Intensität. Andere Spalten sind erlaubt und brauchen keine Änderung an der App.

### Diagramm

| Feld | Bedeutung |
|---|---|
| `name` | Titel |
| `unit` | Einheit, z. B. `h`, `bpm`, `ms`. `h` wird wie in den übrigen Charts als Stunden:Minuten gezeigt |
| `color` | eine vorhandene Farbe: `red`, `pink`, `orange`, `amber`, `green`, `teal`, `cyan`, `blue`, `indigo`, `violet` |
| `chart` | `line` (Standard) oder `bar` |
| `points` | mindestens zwei Punkte `{ "date": "2026-11-22", "value": 7.2 }`. `date` ist `YYYY-MM-DD` |

Die App zeichnet nur mitgelieferte Punkte. Sie liest dafür nicht `data.enc.json`.

### Kurzfassung in `history`

Entweder eine volle Beurteilung oder nur:

```json
{ "assessedAt": "2026-11-28T08:00:00+01:00", "level": "good", "label": "Erholt", "text": "Beispiel: die erfundene Vorwoche wirkte erholt." }
```

## Beispiel

Alle Zahlen sind erfunden.

```json
{
  "schema": "gesundheit-assessment-v1",
  "assessments": [
    {
      "assessedAt": "2026-12-05T07:30:00+01:00",
      "source": "Beispiel-Coach",
      "verdict": {
        "level": "mid",
        "label": "Mittel",
        "text": "Beispiel, keine echten Werte: ausgeglichene erfundene Woche, Schlaf etwas knapp."
      },
      "tables": [
        {
          "title": "Kennzahlen (Beispiel)",
          "columns": ["Kennzahl", "Aktuell", "Vergleich", "Einordnung"],
          "rows": [
            ["Schlafdauer (Beispiel)", "6,8 h", "7,4 h", "knapp"]
          ]
        }
      ],
      "plan": {
        "title": "Trainingsplan (Beispiel)",
        "columns": ["Tag", "Einheit", "Dauer", "Intensität"],
        "rows": [
          ["Montag", "Lockeres Laufen (Beispiel)", "40 min", "niedrig"]
        ]
      },
      "hints": [
        "Beispielhinweis: erfundener Satz, keine Empfehlung."
      ],
      "series": [
        {
          "name": "Schlaf (Beispiel)",
          "unit": "h",
          "color": "indigo",
          "chart": "bar",
          "points": [
            { "date": "2026-11-22", "value": 7.1 },
            { "date": "2026-11-23", "value": 6.6 }
          ]
        }
      ]
    }
  ]
}
```

## Was die Seite zeigt

1. Zeitpunkt aus `assessedAt` und die Ampel aus `verdict` (erholt, mittel, nicht erholt).
2. Jede Tabelle aus `tables`.
3. Den Plan aus `plan`, falls vorhanden.
4. Ein Diagramm je Reihe in `series`, im Stil der übrigen Charts.
5. Die Hinweise.
6. Ältere Beurteilungen darunter, aufklappbar, höchstens 30 insgesamt.
