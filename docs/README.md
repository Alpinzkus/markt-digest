# Markt-Digest: Dokumentation

Diese Dokumentation beschreibt die **gesamte Logik** des Markt-Digest: die App, das Datenmodell, die Inhaltsregeln, die Quellen, die Wochenvorschau, den Wochenend-Deep-Dive, die Werkzeuge, das Breaking-News-Band mit App-Icon-Badge und die beiden geplanten Routinen. Sie ist so geschrieben, dass eine neue Betreiberin oder ein neuer Bot den Digest allein aus diesem Ordner wieder aufbauen und weiterführen kann.

**Sprache:** Deutsch, Schweizer Rechtschreibung (ss statt ß). **Zeiten:** immer Europe/Zurich, mit Zonenangabe.

## Kanonische Quelle (wichtig gegen Drift)

**Dieser Ordner `docs/` im Repo ist die kanonische Beschreibung.** Die privaten Arbeitsdateien auf dem Betriebsrechner (`sources.md`, `app-publish.md`, `card-format.md`) verweisen nur noch hierher beziehungsweise sind Kopien und dürfen nichts enthalten, was hier fehlt. Bei Widerspruch gilt `docs/`. Änderungen an Logik, Skripten, Routinen oder Quellen müssen im **selben Commit** die Doku anpassen (Regeln: [SYNC.md](SYNC.md); Prüfung: `python3 tools/check_docs.py`).

## Inhalt

| Datei | Thema |
| --- | --- |
| [01-architektur.md](01-architektur.md) | Überblick: statische PWA, Dateien, Service Worker, Icons, Index, Vorschauen, Bilder, Betrieb |
| [02-ausgabe-schema.md](02-ausgabe-schema.md) | Vollständiges Ausgabe-Schema (Titelseite, Rubriken, Karten, Impact-Zeile, Bilder, `week_ahead`, `deep_dive`, `week_review`) |
| [03-inhaltsregeln.md](03-inhaltsregeln.md) | Themen, Rubriken, Rauschfilter, Geopolitik-Filter, Liquidationsregel, Dedupe, Impact-Horizonte |
| [04-quellen.md](04-quellen.md) | Freigegebene X-Konten und Web-Quellen je Rubrik, Deep-Dive-Quellen, nicht freigegebene Konten |
| [05-wochenvorschau.md](05-wochenvorschau.md) | Logik der Wochenvorschau (Montag aufbauen, Dienstag bis Samstag nur nachführen; Sonntag Wochenrückblick) |
| [06-deep-dive.md](06-deep-dive.md) | Wochenend-Deep-Dive, Kandidatenpool, Ranking, Titelbild, Original-Reader |
| [07-werkzeuge.md](07-werkzeuge.md) | `publish.py`, `deepdive_pool.py`, Konverter, Icon-Skript, `check_docs.py` |
| [08-routinen.md](08-routinen.md) und [routines/](routines/) | Die beiden geplanten Routinen mit Zeitplan und Prompts |
| [09-changelog.md](09-changelog.md) | Änderungs- und Entscheidungsprotokoll mit Datum |
| [10-breaking-und-badge.md](10-breaking-und-badge.md) | Breaking-News-Band (Black-Swan-Kurzmeldung), `breaking.json`, `publish_breaking.py`, App-Icon-Badge, Push-Optionen |
| [11-wochenrueckblick.md](11-wochenrueckblick.md) | Sonntags-Wochenrückblick (`week_review`): ersetzt am Sonntag die Wochenvorschau, kurzer Überblick und Themen (hält / verstärkt / abgeschwächt / Umbruch), Belege |
| [kartenformat.md](kartenformat.md) | Seiten- und Kartenformat (Titelseite, Karte, Impact-Zeile; Ursprung der Canvas-Variante) |
| [SYNC.md](SYNC.md) | Anti-Drift-Regeln |

## Sichtbarkeit und Datenschutz

Das Repo ist **öffentlich** (GitHub Pages). In `docs/` stehen deshalb keine Namen, Adressen, Zugangsdaten, Konto-Verbindungen oder privaten Notizen, nur öffentliche Quellenkonten und öffentliche URLs. Nicht im Repo (liegen auf dem Betriebsrechner): `sent.jsonl` und `state.json` (Dedupe), `week/<Montag>.json` (kanonischer Wochenkalender), `deepdive/pool.json` (Kandidatenpool). Ihr Aufbau ist hier beschrieben, ihre Inhalte nicht.

Die App ist eine Einordnung öffentlicher Posts und Artikel, keine Anlageberatung.
