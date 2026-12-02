# Markt-Digest (PWA)

Zeitungs-App mit den Markt-Digest-Ausgaben der letzten 7 Tage. Statische Seite (HTML/CSS/JS, kein Build), gehostet auf GitHub Pages.

- App: https://alpinzkus.github.io/markt-digest/
- Daten: `index.json` (Liste) und `editions/<YYYY-MM-DD>-<morgen|abend>.json`, Bilder in `assets/<ausgabe-id>/`
- Jede Ausgabe enthält am Ende eine Wochenvorschau (`week_ahead`, Pflicht; kanonische Datei `/home/box/agent-data/news-bot/week/<Montag>.json`, siehe `app-publish.md`)
- Neue Ausgabe veröffentlichen: `python3 tools/publish.py <ausgabe.json>` (validiert, kopiert Bilder, löscht Ausgaben älter als 7 Tage, baut `index.json`, committet, pusht)
- Inhalte: Einordnungen zu öffentlichen Posts auf X, keine Anlageberatung.
