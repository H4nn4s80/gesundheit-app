# gesundheit-app

Private Gesundheits-Web-App (Daten verschlüsselt).

- App: `index.html`, `lib.js`, `app.css`, `app.js`, `coach.js`, `assessment.js`, `sw.js`
- Messwerte liegen verschlüsselt in `data.enc.json`. Ziel ist ein Abruf alle vier Stunden.
- Der Tagesvergleich liegt verschlüsselt in `assessment.enc.json`. Verfahren und Format sind in [docs/assessment.md](docs/assessment.md) beschrieben.
- Icons: `apple-touch-icon.png` (iPhone-Homescreen), `icon-192.png` / `icon-512.png`
- Live: https://h4nn4s80.github.io/gesundheit-app/

## Version erhöhen

Bei Änderungen an `app.js`, `app.css`, `coach.js`, `assessment.js` oder `lib.js` die Versionsnummer **an allen drei Stellen gleich** setzen:

1. `APP_VERSION` in `app.js`
2. `VERSION` in `sw.js`
3. `?v=` in `index.html` (Stylesheet, Scripts und Icon-Links)

Sonst bekommt das iPhone die Änderung nicht (Service-Worker-Cache). Neues Homescreen-Icon: App vom Homescreen entfernen und erneut „Zum Home-Bildschirm“ hinzufügen.

## Automatischer Daten-Takt

Eine geplante Codex-Aufgabe aktualisiert nur den UTC-Zeitstempel in `zeitgeber.txt` auf dem separaten Branch `codex/zeitgeber`. Dieser Branch wird nie in `main` übernommen. Bei Änderungen der Export-Workflowdatei auf `main` muss auch die Fassung auf dem Zeitgeber-Branch geprüft werden. Der Trigger selbst enthält keine Zugangsdaten.

Der Workflow `Daten-Export` liest den aktuellen Stand von `main` erst nach der Freigabe der gemeinsamen Warteschlange. Der Zeitgeber wartet mindestens 220 Minuten seit dem letzten Abruf. Als Reserve prüft der GitHub-Zeitplan zu den Minuten 19, 39 und 59 mit 240 Minuten Mindestabstand. Beide Auslöser können sich verspäten. Bei unveränderten Messwerten bleibt der Stand im Datenpaket gleich. Den Versuch zeigt `export/state/last_run.txt` an. Ein manueller Start über Actions umgeht die Wartezeit.

Beim Entsperren, bei der Rückkehr zur App und nach Wiederherstellung der Verbindung lädt die App den aktuellen Stand. Im Offline-Fall bleibt der letzte verfügbare Stand sichtbar. Unter „Mehr“ kann man weiterhin „Neue Daten laden“ wählen.
