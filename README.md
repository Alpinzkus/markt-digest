# Markt-Digest (PWA)

Zeitungs-App mit den Markt-Digest-Ausgaben der letzten 7 Tage. Statische Seite (HTML/CSS/JS, kein Build), gehostet auf GitHub Pages.

- App: https://alpinzkus.github.io/markt-digest/
- Daten: `index.json` (Liste) und `editions/<YYYY-MM-DD>-morgen.json` (eine Ausgabe pro Tag), Bilder in `assets/<ausgabe-id>/`
- Jede Ausgabe enthält am Ende eine Wochenvorschau (`week_ahead`, Pflicht; kanonische Datei `week/<Montag>.json` auf dem Betriebsrechner, siehe `docs/05-wochenvorschau.md`)
- Samstag und Sonntag brauchen zusätzlich `deep_dive` (Wochenend-Deep-Dive als Titelseite und erste Rubrik: Kurzfassung plus Original im App-Reader, PDF-Seiten oder Player; die Titelseite braucht immer ein echtes Bild, Schema in `docs/06-deep-dive.md`); Vorschauen mit `"unlisted": true` und Slot `vorschau` erscheinen nicht im Index
- **Dokumentation (kanonisch, vollständige Logik, Routinen, Quellen, Regeln): [`docs/`](docs/README.md)**; Änderungen an Logik, Werkzeugen, Routinen oder Quellen aktualisieren die Doku im selben Commit ([`docs/SYNC.md`](docs/SYNC.md), Prüfung `python3 tools/check_docs.py`)
- Neue Ausgabe veröffentlichen: `python3 tools/publish.py <ausgabe.json>` (validiert, kopiert Bilder, löscht Ausgaben älter als 7 Tage, baut `index.json`, committet, pusht)
- Breaking-News-Kurzmeldung (Black Swan) sofort veröffentlichen: `python3 tools/publish_breaking.py --headline … --what … --why … --source-url …` (siehe `docs/10-breaking-und-badge.md`)
- Deep-Dive-Pool (Wochenend-Auswahl): `python3 tools/deepdive_pool.py` (Kandidaten in `deepdive/pool.json` auf dem Betriebsrechner, nicht in diesem Repo; Doku in `docs/06-deep-dive.md`)
- Inhalte: Einordnungen zu öffentlichen Posts auf X, keine Anlageberatung.
