# gesundheit-app

Private Gesundheits-Web-App (Daten verschlüsselt).

- App: `index.html`, `lib.js`, `app.css`, `app.js`, `coach.js`, `sw.js`
- Daten: `data.enc.json`, alle 4 Stunden aktualisiert durch den Export in `export/`
- Live: https://h4nn4s80.github.io/gesundheit-app/

## Version erhöhen

Bei Änderungen an `app.js`, `app.css`, `coach.js` oder `lib.js` die Versionsnummer **an allen drei Stellen gleich** setzen:

1. `APP_VERSION` in `app.js`
2. `VERSION` in `sw.js`
3. `?v=` in `index.html` (Stylesheet und alle Script-Tags)

Sonst bekommt das iPhone die Änderung nicht (Service-Worker-Cache).
