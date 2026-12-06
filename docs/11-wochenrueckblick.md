# 11. Wochenrückblick (Sonntag, `week_review`)

Ab Sonntag, 6. Dezember 2026, ersetzt der **Wochenrückblick** in der Sonntagsausgabe (Zürcher Datum) die Wochenvorschau **ganz**. Montag bis Samstag bleiben unverändert: Montag legt den Wochenkalender an, Dienstag bis Samstag führen ihn nur nach. Entscheidung des Owners vom 4. Dez. 2026; Form des Rückblicks am 6. Dez. 2026 nachgeschärft (kurzer Überblick statt Artikelliste).

## Entscheidungen (Kurzfassung)

- **Sonntag:** `week_review` ist Pflicht, `week_ahead` muss fehlen (`publish.py` bricht sonst ab). **Montag bis Samstag:** `week_ahead` ist Pflicht, `week_review` ist nicht erlaubt.
- Der **Deep Dive** bleibt am Sonntag Titelgeschichte und erste Rubrik. Der Rückblick steht **ganz am Ende** der Sonntagsausgabe, dort, wo sonst die Wochenvorschau steht; eigener Chip «Wochenrückblick» ganz rechts im Rubrikenband.
- Inhalt: **ein kurzer, einordnender Überblick**, keine Artikelliste und kein Bericht, der jede Meldung der Woche unterbringt. Zuerst 4–6 Sätze dazu, in welche Richtung sich die Welt und die Märkte bewegen; danach wenige Themen, jeweils als haltend, sich verstärkend, sich abschwächend oder als Umbruch eingeordnet.
- **Quelle sind nur die Morgenausgaben dieser Woche** (die veröffentlichten Ausgaben Montag bis Samstag derselben Woche, ihre Meldungen und die Ergebnisse ihres Wochenkalenders). Keine neuen Fakten von aussen, nie erfundene Zahlen; Zahlen nur so, wie sie in diesen Ausgaben stehen. Eigene Einordnung als «Einschätzung» kennzeichnen; bei Geopolitik ausgewogen bleiben.
- **Ziel:** die Richtung der Woche einordnen und über Wochen hinweg festhalten, welche Themen halten und wo sich Umbrüche ankündigen. Der Rückblick vergleicht mit **allen bisherigen Rückblicken**.
- Die kanonische Wochendatei `week/<Montag>.json` wird am Sonntag **nicht** überschrieben (es gibt kein `week_ahead`); der Montag der Folgewoche nimmt die vorbereitete Datei der neuen Woche.

## Schema `week_review`

```json
"week_review": {
  "title": "Weg von der ungebrochenen Stärke: Arbeitsmarkt, KI-Finanzierung und Krypto-Vertrauen werden geprüft",
  "period": { "from": "2026-11-30", "to": "2026-12-05", "label": "30. November – 6. Dezember 2026" },
  "lead": "Pflicht: 4–6 Sätze Überblick, in welche Richtung sich die Welt und die Märkte bewegen.",
  "body": [],
  "trends": [
    { "id": "us-arbeitsmarkt-fed", "title": "US-Arbeitsmarkt: Das Bild der Stärke bricht am Freitag", "status": "umbruch", "note": "1–2 Sätze Einordnung und warum es längerfristig zählt.[^r1]", "refs": ["r1", "r2"] }
  ],
  "references": [
    { "id": "r1", "edition": "2026-12-05-morgen", "event": "jolts", "url": "https://www.cnbc.com/…", "label": "optional: Kurzbezeichnung" },
    { "id": "r2", "edition": "2026-12-05-morgen", "item": "us-stellenbericht-november", "url": "https://x.com/…/status/…", "label": "optional" }
  ],
  "impact": [ { "stance": "Bullish", "asset": "US-Staatsanleihen", "horizon": "mittelfristig" } ],
  "prior_reviews": [],
  "footnote": "optional: z. B. Grundlage (welche Ausgaben)"
}
```

Regeln (`publish.py` prüft sie, ein Verstoss bricht mit `INVALID EDITION: …` ab):

- `title` Pflicht (höchstens 160 Zeichen). `period.from` = Montag der Woche des Ausgabedatums; `period.to` = Samstag oder Sonntag dieser Woche; `period.label` Pflicht (Anzeigetext der Wochenspanne).
- `lead` Pflicht: kurzer Überblick (etwa 4–6 Sätze, höchstens 1800 Zeichen) zur Richtung von Welt und Märkten. Warnung, wenn der Vorspann kürzer als 400 oder länger als 1600 Zeichen ist. Zitatmarken in `lead` sind erlaubt, aber nicht nötig, wenn die Belege in den Themen stehen.
- `body` optional (Liste, darf leer sein oder fehlen): zusätzliche Absätze `{text, heading?, refs?}`, ein Absatz höchstens 3000 Zeichen. Der Überblick gehört in `lead`; eine Warnung erscheint, wenn `body` zusammen länger als 800 Zeichen ist (kein Artikel-für-Artikel-Bericht).
- **Belege:** Zitatmarken `[^r1]` zeigen auf `references[].id`; `refs[]` am Absatz oder Thema ergänzt Belege ohne Marke im Text. Die App zeigt die Marken als hochgestellte Nummern (Reihenfolge = `references`). Pro Thema nur die 1–2 aussagekräftigsten Belege (Warnung bei mehr).
- `references[]`: `id` (Buchstaben, Ziffern, `-`, `_`, eindeutig), `edition` (ID einer veröffentlichten Ausgabe), **genau eines** von `item` (Meldungs-ID) oder `event` (Termin-ID im Wochenkalender dieser Ausgabe), `url` (Originalquelle), optional `label`.
  - Die Ausgabe muss in `editions/` liegen, darf keine unlisted Vorschau sein und muss ein Datum von Montag bis Samstag **dieser** Woche haben.
  - `item` bzw. `event` muss in dieser Ausgabe existieren. `url` muss ein Quellenlink der referenzierten Meldung bzw. des Termins (inkl. `result.sources`) sein — sonst Abbruch («no outside facts»).
  - Hinweis: Die App hält Ausgaben nur 7 Tage. Am Sonntag ist die Montagsausgabe derselben Woche 6 Tage alt und noch da; in späteren Wochen sind die Ausgaben dieser Woche gelöscht. Der gespeicherte Rückblick bleibt erhalten, die Beleg-Links in der App führen dann nur noch zur Originalquelle.
- `trends[]`: 1 bis **höchstens 5** Themen (lieber weniger). `id` (Kleinbuchstaben, Ziffern, `-`) **stabil über Wochen** (dasselbe Thema behält dieselbe ID), `title`, `status` eines von `neu`, `anhaltend`, `verstärkt`, `abgeschwächt`, `gekippt`, `umbruch`, dazu `note` (1–2 Sätze Einordnung, höchstens 600 Zeichen; Warnung, wenn sie fehlt) und optional `refs`.
  - Bedeutung: `anhaltend` = hält, `verstärkt` = verstärkt sich, `abgeschwächt` = schwächt sich ab, `umbruch` = sich ankündigender oder eingetretener Umbruch, `gekippt` = zuvor festgehaltene Richtung hat sich umgekehrt, `neu` = neues Thema ohne Umbruch-Charakter.
  - Vergleich mit den gespeicherten Rückblicken in `<Bot-Verzeichnis>/review/`: Warnung, wenn `neu`, aber die ID schon früher vorkam; Warnung, wenn `anhaltend`/`verstärkt`/`abgeschwächt`/`gekippt`, aber die ID in keinem früheren Rückblick steht (beim ersten Rückblick entfällt diese Warnung; `umbruch` darf auch bei einer neuen ID stehen); Warnung, wenn frühere Themen nicht weitergeführt werden.
- `prior_reviews`: Sonntagsdaten der früheren Rückblicke, mit denen verglichen wurde. Unbekannte Daten werden abgelehnt; fehlen gespeicherte frühere Rückblicke in der Liste, gibt es eine Warnung.
- `impact` optional (wie bei Meldungen), `footnote` optional. Text als Klartext, Schweizer Rechtschreibung.

## Speicherung der Rückblicke (Betriebsrechner, nicht im Repo)

`<Bot-Verzeichnis>/review/<YYYY-MM-DD>.json` (Dateiname = Sonntagsdatum) enthält den `week_review` der Sonntagsausgabe plus `edition` und `published`. `publish.py` schreibt die Datei bei jeder echten Sonntagsveröffentlichung (nicht bei Vorschauen, nicht bei `--check`). Umgebungsvariable `MD_REVIEW_DIR` überschreibt den Ordner (Tests).

## Ablauf der Routine am Sonntag

1. Die veröffentlichten Morgenausgaben dieser Woche (Montag bis Samstag) aus `editions/` laden: Meldungen und Wochenkalender mit Ergebnissen (`result`, Konsens). Keine Vorschauen.
2. Alle bisherigen Rückblicke aus `<Bot-Verzeichnis>/review/` laden.
3. Den Überblick schreiben: in `lead` 4–6 Sätze zur Richtung von Welt und Märkten; danach höchstens 3–5 Themen mit Status und kurzer Einordnung. Nicht jede Meldung der Woche erwähnen.
4. Themen-IDs aus früheren Rückblicken weiterführen; neue Themen mit neuer, sprechender ID und Status `neu` oder `umbruch`.
5. Nur die 1–2 aussagekräftigsten Belege pro Thema setzen (`references` + `[^rN]` in den Notizen), `prior_reviews` füllen, `publish.py … --check`, dann veröffentlichen. Warnungen zu Themen und Länge lesen.

## Darstellung in der App

- Sektion «Wochenrückblick» ganz am Ende, Karte im Stil der Deep-Dive-Karte (Serifenschrift, ruhige Lesebreite), eigene Rubrikfarbe Braun/Bronze (`#7A4A12` hell, `#E3B27A` dunkel).
- Kopfzeile «Die Woche im Rückblick · <Wochenspanne>», Titel, Vorspann (`lead`), optionale Absätze, hochgestellte Belegnummern.
- «Themen der Woche»: Liste mit Status-Chips (neu blau, hält grün, verstärkt dunkleres Grün, abgeschwächt gold, gekippt rot, Umbruch rostrot) und dem Hinweis, mit wie vielen früheren Rückblicken verglichen wurde. Beim ersten Rückblick steht, dass die Themen ab dem nächsten Sonntag mit diesem Stand verglichen werden (nicht, dass alle «neu» seien).
- «Belege aus den Morgenausgaben der Woche»: nummerierte Liste mit Wochentag der Ausgabe, Art (Meldung/Wochenkalender), Titel, «In der Ausgabe öffnen →» und «Originalquelle ↗».
- Beleg-Links öffnen die referenzierte Ausgabe mit `?e=<ausgabe>&to=<meldungs-id|ev-termin-id>`, scrollen zur Meldung bzw. zum Kalendertermin (Termin wird aufgeklappt) und heben ihn kurz hervor. Ist die Ausgabe nicht mehr in der App, führt der Link zur Originalquelle.
- Ältere Ausgaben ohne `week_review` zeigen weiterhin die Wochenvorschau. Ausgaben mit längerem `body` (älteres Format) werden weiterhin vollständig angezeigt.

Beispiel: [examples/edition-sonntag.json](examples/edition-sonntag.json) (lokale Testausgabe, unlisted, nicht veröffentlicht).
