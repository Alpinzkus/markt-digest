# Markt-Digest (PWA)

Zeitungs-App mit den Markt-Digest-Ausgaben der letzten 7 Tage. Statische Seite (HTML/CSS/JS, kein Build), gehostet auf GitHub Pages.

- App: https://alpinzkus.github.io/markt-digest/
- Daten: `index.json` (Liste) und `editions/<YYYY-MM-DD>-<morgen|abend>.json`, Bilder in `assets/<ausgabe-id>/`
- Montagsausgaben enthalten eine Wochenvorschau (`week_ahead`, Pflicht, siehe `app-publish.md` im Bot-Ordner)
- Neue Ausgabe veröffentlichen: `python3 tools/publish.py <ausgabe.json>` (validiert, kopiert Bilder, löscht Ausgaben älter als 7 Tage, baut `index.json`, committet, pusht)
- Inhalte: Einordnungen zu öffentlichen Posts auf X, keine Anlageberatung.
