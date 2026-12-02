# Anti-Drift-Regeln (SYNC)

Ziel: Die Doku beschreibt immer den **tatsächlichen** Stand. Nichts darf nur im Kopf eines Bots, in einem Chat oder in einem Routinen-Prompt existieren.

## Regel

**Jede Änderung an App-Logik, `publish.py` (oder anderen Werkzeugen), Routinen-Prompts, Rubriken, Filterregeln oder Quellen aktualisiert die Doku im selben Commit.**

| Änderung an | Doku, die mitzuändern ist |
| --- | --- |
| `sw.js` (Cache-Version, Shell-Dateien) | [01-architektur.md](01-architektur.md) (Version `md-shell-vN`), Changelog |
| `app.js`, `style.css`, `index.html`, `manifest.json`, Icons | [01-architektur.md](01-architektur.md), [kartenformat.md](kartenformat.md), Changelog |
| Schema, Validierung in `publish.py` | [02-ausgabe-schema.md](02-ausgabe-schema.md), [05](05-wochenvorschau.md) oder [06](06-deep-dive.md), [07-werkzeuge.md](07-werkzeuge.md), Changelog |
| Breaking-Band, `breaking.json`, `publish_breaking.py`, Badge-Logik | [10-breaking-und-badge.md](10-breaking-und-badge.md), [07-werkzeuge.md](07-werkzeuge.md), [routines/black-swan-alarm.md](routines/black-swan-alarm.md), Changelog |
| Rubriken, Filter, Regeln des Owners | [03-inhaltsregeln.md](03-inhaltsregeln.md), betroffene Routine-Prompts, Changelog |
| Quellen (neu, entfernt, nicht freigegeben) | [04-quellen.md](04-quellen.md), Routine-Prompts, Changelog |
| Wochenvorschau-Logik | [05-wochenvorschau.md](05-wochenvorschau.md) |
| Deep-Dive-Pool, Scoring, Bildregel | [06-deep-dive.md](06-deep-dive.md), `deepdive_pool.py`-Abschnitt in 07 |
| **Routine ändern** (Prompt, Zeitplan) | [routines/](routines/) (Prompt-Text 1:1), Hash mit `check_docs.py --record` neu festhalten, [08-routinen.md](08-routinen.md), Changelog |

## Reihenfolge bei einer Änderung

1. Änderung beschliessen (Owner-Wunsch oder Fehlerbehebung).
2. Code/Prompt anpassen **und** Doku anpassen; bei einer Routine zuerst den gespeicherten Prompt ändern, dann den identischen Text nach `docs/routines/…` kopieren.
3. `python3 tools/check_docs.py` ausführen; Fehler beheben.
4. Ein Commit mit Code und Doku, dann pushen (nie `--force`).
5. Changelog-Eintrag mit Datum ([09-changelog.md](09-changelog.md)).

## Kanonische Quellen

- `docs/` im Repo ist kanonisch. Die Arbeitsdateien `sources.md`, `app-publish.md` und `card-format.md` auf dem Betriebsrechner sind **Zeiger bzw. Kopien**; im Konfliktfall gilt `docs/`.
- Der **gespeicherte Prompt der Routine** ist die ausgeführte Wahrheit; `docs/routines/*.md` muss ihn wörtlich spiegeln. Weichen beide ab, ist das Drift: sofort angleichen und im Changelog vermerken.
- Der Zustand der Daten (`sent.jsonl`, `state.json`, `week/`, Pool) ist nicht Teil der Doku, nur sein Aufbau.

## Prüfung

`tools/check_docs.py` (siehe [07-werkzeuge.md](07-werkzeuge.md)) prüft automatisch: SW-Version, Schema-Schlüssel, Werkzeuge, Routinen-Hashes, Code-neuer-als-Doku. `publish.py --check` zeigt die Ergebnisse als Warnungen. Die Prüfung ersetzt kein Lesen: Wer Code ändert, liest die zugehörige Doku-Zeile aus der Tabelle.

## Datenschutz der Doku

Das Repo ist öffentlich. In die Doku gehören keine Namen von Personen ausser öffentlichen Quellenautoren, keine Adressen, Konten, Zugangsdaten, Geräte- oder Kaufangaben und keine Verbindungsnamen von Lese-Zugängen. Auch Routinen-Prompts sind vor dem Ablegen zu verallgemeinern («der Owner», «die Leserin/der Leser»).
