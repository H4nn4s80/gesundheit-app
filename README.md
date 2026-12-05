# gesundheit-app

Private Gesundheits-Web-App (Daten verschlüsselt).

- App: `index.html`, `lib.js`, `app.css`, `app.js`, `coach.js`, `assessment.js`, `sw.js`
- Daten: `data.enc.json`, alle 4 Stunden aktualisiert durch den Export in `export/`
- Befund: optionale Coach-Beurteilung in `assessment.enc.json` (verschlüsselt, Schema in `docs/assessment.md`). Der Export fasst diese Datei nicht an.
- Icons: `apple-touch-icon.png` (iPhone-Homescreen), `icon-192.png` / `icon-512.png`
- Live: https://h4nn4s80.github.io/gesundheit-app/

## Version erhöhen

Bei Änderungen an `app.js`, `app.css`, `coach.js`, `assessment.js` oder `lib.js` die Versionsnummer **an allen drei Stellen gleich** setzen:

1. `APP_VERSION` in `app.js`
2. `VERSION` in `sw.js`
3. `?v=` in `index.html` (Stylesheet, Scripts und Icon-Links)

Sonst bekommt das iPhone die Änderung nicht (Service-Worker-Cache). Neues Homescreen-Icon: App vom Homescreen entfernen und erneut „Zum Home-Bildschirm“ hinzufügen.

## Automatischer Daten-Takt

Der Workflow `Daten-Export` startet stündlich (Minuten 19/39/59 UTC), holt aber nur ab, wenn der letzte Lauf mindestens 3 h 40 min her ist.

**Bekannte Falle:** Wenn ein Bot (z. B. Cursor Agent) `.github/workflows/daten-export.yml` zuletzt geändert hat, lässt GitHub die `schedule`-Starts oft still ausfallen. Abhilfe: den Workflow-PR **selbst** mergen oder die Datei einmal als Mensch auf `main` speichern. Manueller Start unter Actions → Daten-Export → Run workflow bleibt immer möglich.
