# 11. Wochenrückblick (Sonntag, `week_review`)

Ab Sonntag, 6. Dezember 2026, ersetzt der **Wochenrückblick** in der Sonntagsausgabe (Zürcher Datum) die Wochenvorschau **ganz**. Montag bis Samstag bleiben unverändert: Montag legt den Wochenkalender an, Dienstag bis Samstag führen ihn nur nach. Entscheidung des Owners vom 4. Dez. 2026.

## Entscheidungen (Kurzfassung)

- **Sonntag:** `week_review` ist Pflicht, `week_ahead` muss fehlen (`publish.py` bricht sonst ab). **Montag bis Samstag:** `week_ahead` ist Pflicht, `week_review` ist nicht erlaubt.
- Der **Deep Dive** bleibt am Sonntag Titelgeschichte und erste Rubrik. Der Rückblick steht **ganz am Ende** der Sonntagsausgabe, dort, wo sonst die Wochenvorschau steht; eigener Chip «Wochenrückblick» ganz rechts im Rubrikenband.
- Inhalt: **ein zusammenhängender Bericht** (keine Kartenliste) darüber, was die Märkte über die vergangene Woche insgesamt am meisten bewegt hat und was die Hauptereignisse waren — über die Kalendertermine und die Meldungen der Woche hinweg.
- **Quelle sind nur die Morgenausgaben dieser Woche** (die veröffentlichten Ausgaben Montag bis Samstag derselben Woche, ihre Meldungen und die Ergebnisse ihres Wochenkalenders), rückblickend eingeordnet und abgeglichen: was erwartet wurde gegenüber dem, was eintrat, welche Einschätzungen sich gehalten haben und welche nicht. Keine neuen Fakten von aussen, nie erfundene Zahlen; Zahlen nur so, wie sie in diesen Ausgaben stehen.
- **Ziel:** eine übergeordnete Einordnung, die über Wochen hinweg Trends und Trendwenden erfasst. Der Rückblick vergleicht mit **allen bisherigen Rückblicken**.
- Die kanonische Wochendatei `week/<Montag>.json` wird am Sonntag **nicht** überschrieben (es gibt kein `week_ahead`); der Montag der Folgewoche nimmt die vorbereitete Datei der neuen Woche.

## Schema `week_review`

```json
"week_review": {
  "title": "Feste Arbeitsmarktdaten, nervöse Krypto-Woche: Die Fed bleibt das Mass der Dinge",
  "period": { "from": "2026-11-30", "to": "2026-12-06", "label": "30. November – 6. Dezember 2026" },
  "lead": "optional: 1–2 Sätze Kernaussage",
  "body": [
    { "heading": "Was die Woche geprägt hat", "text": "Absatz … JOLTS lag klar über dem Konsens.[^r2]", "refs": [] },
    { "text": "weiterer Absatz …" }
  ],
  "trends": [
    { "id": "us-arbeitsmarkt-fed", "title": "Fester US-Arbeitsmarkt stützt Zinserhöhungserwartungen", "status": "neu", "note": "optional: kurze Einordnung gegenüber früheren Rückblicken", "refs": ["r2"] }
  ],
  "references": [
    { "id": "r1", "edition": "2026-12-02-morgen", "item": "stellenmarkt-gdpnow", "url": "https://x.com/…/status/…", "label": "optional: Kurzbezeichnung" },
    { "id": "r2", "edition": "2026-12-04-morgen", "event": "jolts", "url": "https://www.cnbc.com/…", "label": "Kalender: JOLTS, offene Stellen Oktober" }
  ],
  "impact": [ { "stance": "Bullish", "asset": "US-Zinsen", "horizon": "kurzfristig" } ],
  "prior_reviews": [],
  "footnote": "optional: z. B. Grundlage (welche Ausgaben)"
}
```

Regeln (`publish.py` prüft sie, ein Verstoss bricht mit `INVALID EDITION: …` ab):

- `title` Pflicht (höchstens 160 Zeichen). `period.from` = Montag der Woche des Ausgabedatums; `period.to` = Samstag oder Sonntag dieser Woche; `period.label` Pflicht (Anzeigetext der Wochenspanne).
- `body`: Liste von Absätzen `{text, heading?, refs?}`, mindestens einer; ein Absatz höchstens 3000 Zeichen. Optionale Zwischenüberschriften (`heading`) gliedern den Bericht. Warnung, wenn der ganze Bericht kürzer als 1200 Zeichen ist.
- **Belege:** Im Text stehen Zitatmarken `[^r1]`, die auf `references[].id` zeigen; `refs[]` am Absatz oder Trend ergänzt Belege ohne Marke im Text. Die App zeigt die Marken als hochgestellte Nummern (Reihenfolge = `references`).
- `references[]`: `id` (Buchstaben, Ziffern, `-`, `_`, eindeutig), `edition` (ID einer veröffentlichten Ausgabe), **genau eines** von `item` (Meldungs-ID) oder `event` (Termin-ID im Wochenkalender dieser Ausgabe), `url` (Originalquelle), optional `label`.
  - Die Ausgabe muss in `editions/` liegen, darf keine unlisted Vorschau sein und muss ein Datum von Montag bis Samstag **dieser** Woche haben.
  - `item` bzw. `event` muss in dieser Ausgabe existieren. `url` muss ein Quellenlink der referenzierten Meldung bzw. des Termins (inkl. `result.sources`) sein — sonst Abbruch («no outside facts»).
  - Hinweis: Die App hält Ausgaben nur 7 Tage. Am Sonntag ist die Montagsausgabe derselben Woche 6 Tage alt und noch da; in späteren Wochen sind die Ausgaben dieser Woche gelöscht. Der gespeicherte Rückblick bleibt erhalten, die Beleg-Links in der App führen dann nur noch zur Originalquelle.
- `trends[]`: mindestens ein Trend; `id` (Kleinbuchstaben, Ziffern, `-`) **stabil über Wochen** (derselbe Trend behält dieselbe ID), `title`, `status` eines von `neu`, `anhaltend`, `gekippt`, `abgeschwächt`, optional `note`, `refs`.
  - Vergleich mit den gespeicherten Rückblicken in `<Bot-Verzeichnis>/review/`: Warnung, wenn `neu`, aber die ID schon früher vorkam; Warnung, wenn `anhaltend`/`gekippt`/`abgeschwächt`, aber die ID in keinem früheren Rückblick steht; Warnung, wenn frühere Trends nicht weitergeführt werden.
- `prior_reviews`: Sonntagsdaten der früheren Rückblicke, mit denen verglichen wurde. Unbekannte Daten werden abgelehnt; fehlen gespeicherte frühere Rückblicke in der Liste, gibt es eine Warnung.
- `impact` optional (wie bei Meldungen), `footnote` optional. Text als Klartext, Schweizer Rechtschreibung.

## Speicherung der Rückblicke (Betriebsrechner, nicht im Repo)

`<Bot-Verzeichnis>/review/<YYYY-MM-DD>.json` (Dateiname = Sonntagsdatum) enthält den `week_review` der Sonntagsausgabe plus `edition` und `published`. `publish.py` schreibt die Datei bei jeder echten Sonntagsveröffentlichung (nicht bei Vorschauen, nicht bei `--check`). Umgebungsvariable `MD_REVIEW_DIR` überschreibt den Ordner (Tests).

## Ablauf der Routine am Sonntag

1. Die veröffentlichten Morgenausgaben dieser Woche (Montag bis Samstag) aus `editions/` laden: Meldungen und Wochenkalender mit Ergebnissen (`result`, Konsens). Keine Vorschauen.
2. Alle bisherigen Rückblicke aus `<Bot-Verzeichnis>/review/` laden.
3. Den Bericht schreiben: Hauptereignisse und grösste Marktbewegungen der Woche, Erwartung gegenüber Ergebnis, gehaltene und nicht gehaltene Einschätzungen; übergeordnete Einordnung mit Trends und Trendwenden gegenüber allen früheren Rückblicken.
4. Trend-IDs aus früheren Rückblicken weiterführen; neue Trends mit neuer, sprechender ID und Status `neu`.
5. Belege setzen (`references` + `[^rN]`), `prior_reviews` füllen, `publish.py … --check`, dann veröffentlichen. Warnungen zu Trends lesen.

## Darstellung in der App

- Sektion «Wochenrückblick» ganz am Ende, Berichtskarte im Stil der Deep-Dive-Karte (Serifenschrift, ruhige Lesebreite), eigene Rubrikfarbe Braun/Bronze (`#7A4A12` hell, `#E3B27A` dunkel).
- Kopfzeile «Die Woche im Rückblick · <Wochenspanne>», Titel, optionaler Vorspann, Absätze mit Zwischenüberschriften, hochgestellte Belegnummern.
- «Trends über die Wochen»: Liste mit Status-Chips (neu blau, anhaltend grün, gekippt rot, abgeschwächt gold) und dem Hinweis, mit wie vielen früheren Rückblicken verglichen wurde.
- «Belege aus den Morgenausgaben der Woche»: nummerierte Liste mit Wochentag der Ausgabe, Art (Meldung/Wochenkalender), Titel, «In der Ausgabe öffnen →» und «Originalquelle ↗».
- Beleg-Links öffnen die referenzierte Ausgabe mit `?e=<ausgabe>&to=<meldungs-id|ev-termin-id>`, scrollen zur Meldung bzw. zum Kalendertermin (Termin wird aufgeklappt) und heben ihn kurz hervor. Ist die Ausgabe nicht mehr in der App, führt der Link zur Originalquelle.
- Ältere Ausgaben ohne `week_review` zeigen weiterhin die Wochenvorschau.

Beispiel: [examples/edition-sonntag.json](examples/edition-sonntag.json) (lokale Testausgabe, unlisted, nicht veröffentlicht).
