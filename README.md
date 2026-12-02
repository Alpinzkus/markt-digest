# Markt-Digest (PWA)

Zeitungs-App mit den Markt-Digest-Ausgaben der letzten 7 Tage. Statische Seite (HTML/CSS/JS, kein Build), gehostet auf GitHub Pages.

- App: https://alpinzkus.github.io/markt-digest/
- Daten: `index.json` (Liste) und `editions/<YYYY-MM-DD>-<morgen|abend>.json`, Bilder in `assets/<ausgabe-id>/`
- Jede Ausgabe enthält am Ende eine Wochenvorschau (`week_ahead`, Pflicht; kanonische Datei `/home/box/agent-data/news-bot/week/<Montag>.json`, siehe `app-publish.md`)
- Samstag und Sonntag brauchen zusätzlich `deep_dive` (Wochenend-Deep-Dive als Titelseite und erste Rubrik: Kurzfassung plus Original im App-Reader, PDF-Seiten oder Player; die Titelseite braucht immer ein echtes Bild, Schema in `app-publish.md`); Vorschauen mit `"unlisted": true` und Slot `vorschau` erscheinen nicht im Index
- Neue Ausgabe veröffentlichen: `python3 tools/publish.py <ausgabe.json>` (validiert, kopiert Bilder, löscht Ausgaben älter als 7 Tage, baut `index.json`, committet, pusht)
- Deep-Dive-Pool (Wochenend-Auswahl): `python3 tools/deepdive_pool.py` (Kandidaten in `/home/box/agent-data/news-bot/deepdive/pool.json`, nicht in diesem Repo; Doku in `app-publish.md`)
- Inhalte: Einordnungen zu öffentlichen Posts auf X, keine Anlageberatung.
