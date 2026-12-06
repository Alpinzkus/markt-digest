# 7. Werkzeuge (`tools/`)

Alle Werkzeuge sind Python 3 (Standardbibliothek; `original_from_web.py` braucht zusätzlich BeautifulSoup, `make_icons.py` Chrome headless, `publish.py` für PDFs `pdftoppm`/`pdftotext` aus poppler-utils). Aufruf aus dem Repo-Checkout.

## Veröffentlichen: `tools/publish.py`

```
python3 tools/publish.py <ausgabe.json>              # validieren, Bilder holen, schreiben, Index bauen, commit, push
python3 tools/publish.py <ausgabe.json> --check      # nur validieren, nichts schreiben (+ Doku-Prüfung als Warnung)
python3 tools/publish.py <ausgabe.json> --no-push    # alles ausser Git
python3 tools/publish.py <ausgabe.json> --today YYYY-MM-DD   # Zürcher Datum überschreiben (Tests)
```

**Es gibt kein `--force`, und es wird nie mit `git push --force` repariert.** Schlägt der Push fehl, versucht das Skript einmal `git pull --rebase --autostash` und pusht erneut; danach Abbruch mit «push failed» und Meldung an den Owner.

Was `publish.py` tut (in dieser Reihenfolge):

1. **Validieren** (Abbruch mit `INVALID EDITION: …`, ohne etwas zu ändern ausser Ausgabe und Bilder):
   - Pflichtfelder: `date`, `slot`, `published` (mit Zeitzone), `masthead.line`, `lead`, `items`; `id` = `<date>-<slot>`; `slot` ∈ `morgen`/`abend`/`vorschau`, und `vorschau` genau dann, wenn `unlisted: true`.
   - Items: Pflichtfelder (`id`, `section`, `headline`, `abstract`, `impact`, `byline`, `sources`), URL-sichere eindeutige ID, `section` aus der festen Liste, `impact` mit `stance` und `horizon` aus der festen Liste, mindestens eine Quelle mit `title` und http(s)-`url`, `handle` (ersatzweise aus `byline`).
   - `lead.id` verweist auf ein Item. `cover_lines`: 3–5 Anrisse (3–80 Zeichen), je Item höchstens einmal, nicht die Titelgeschichte (mit Deep Dive erlaubt).
   - `week_review` (Wochenrückblick): Pflicht sonntags; `period` (Montag bis Samstag/Sonntag der Woche), Pflicht-Vorspann `lead` (4–6 Sätze zur Richtung von Welt und Märkten), optionales kurzes `body`, höchstens 5 `trends` mit Status `neu`/`anhaltend`/`verstärkt`/`abgeschwächt`/`gekippt`/`umbruch` und kurzer Einordnung, `references` auf Meldungen oder Kalendertermine veröffentlichter Montag-bis-Samstag-Ausgaben derselben Woche samt Originalquellen-URL (1–2 Belege pro Thema), Zitatmarken `[^r1]`; Vergleich mit gespeicherten Rückblicken in `<Bot-Verzeichnis>/review/` (Warnungen) ([11-wochenrueckblick.md](11-wochenrueckblick.md)).
   - `deep_dive`: Pflicht samstags und sonntags; Felder, Längen, Kurzfassung 120–700 Zeichen und höchstens 3 Sätze, `key_numbers` höchstens 4, Original je Typ (Artikel mindestens 1500 Zeichen und 5 Blöcke, PDF mindestens `%PDF-`, höchstens 25 MB, Video mit 11-stelliger YouTube-ID), **Titelbild muss auflösbar sein**, Dedupe gegen `sent.jsonl`/Pool/andere veröffentlichte Ausgaben (unlisted Vorschauen zählen nicht); ab 7. Dez. 2026 höchstens 3 Meldungen mit primärem Handle `@KobeissiLetter` und höchstens ein Kobeissi-Letter-Deep-Dive pro Wochenende; X-Deep-Dives müssen `source_type` `x-article` sein (kein gewöhnlicher Post oder Thread); Warnung bei Quellen älter als 21 Tage.
   - `week_ahead`: Pflicht Montag bis Samstag; am Sonntag muss es fehlen (dort `week_review`, siehe unten); genau 7 Tage Montag–Sonntag der Ausgabewoche, Termin-Felder, Kategorien, Status, Szenarien/Impact bei `top`, 1–6 `top`-Termine, mindestens 3 Termine, `result` bei `erledigt`, Quoten/Quellen; **Dienstag bis Sonntag (alle Nicht-Montage): Event-ID-Menge muss der kanonischen Wochendatei entsprechen**, sonst Abbruch; Warnung bei Bootstrap und bei `as_of` mehr als 24 h vor `published`.
2. **Bilder** auflösen (`IMAGES:`-Zeilen lesen: `PLACEHOLDER` heisst, es wurde nichts gefunden), Original (Artikelbilder, PDF mit Seitenbildern) ablegen, Deep-Dive-Titelbild auflösen.
3. `editions/<id>.json` schreiben; Wochendatei `week/<Montag>.json` aktualisieren (nicht bei Vorschauen, nicht am Sonntag); am Sonntag den Rückblick nach `<Bot-Verzeichnis>/review/<Sonntag>.json` schreiben (nicht bei Vorschauen).
4. Bei echtem Deep Dive: URL in `sent.jsonl` eintragen und Pool-Eintrag als `verwendet` markieren (nicht bei Vorschauen; ein Fehler dabei ist nur eine Warnung).
5. **Prune** (7 Kalendertage, mindestens 2 Ausgaben bleiben), `index.json` neu bauen.
6. `git pull --rebase --autostash`, `git add -A`, Commit («Ausgabe <id>» bzw. «Vorschau <id>»), Push nach `main`.

Erfolg: Meldung `pushed.`; nach ca. 1 Minute `curl -s <App-URL>index.json | grep <id>`.

### Standardablauf pro Ausgabe


1. Ausgabe wie bisher zusammenstellen (Inhalt, Sektionsreihenfolge, Impact-Zeilen mit Horizont: siehe `card-format.md`; Sprache Deutsch, Schweizer Rechtschreibung).
2. Eine JSON-Datei **ausserhalb des Repos** schreiben, z. B. `<Arbeitsverzeichnis>/editions/<id>.json` (Schema unten, Beispiel: `<Checkout>-example-edition.json`).
3. Veröffentlichen (ein Befehl):
   ```
   python3 tools/publish.py <Arbeitsverzeichnis>/editions/<id>.json
   ```
   Das Skript validiert (bricht bei Fehlern mit `INVALID EDITION: …` ab, ohne etwas zu ändern ausser Ausgabe/Bilder), kopiert/lädt Bilder nach `assets/<id>/`, schreibt `editions/<id>.json`, löscht Ausgaben und Bilder, die älter als 7 Kalendertage sind (Zürcher Datum, heute eingeschlossen; mindestens die 2 neuesten bleiben), baut `index.json` neu, committet (`Ausgabe <id>`), `git pull --rebase` und pusht nach `main`. Nur prüfen: `… publish.py <json> --check`. Ohne Push: `--no-push`.
4. Erfolg prüfen: Skript meldet `pushed.`. Nach ca. 1 Minute: `curl -s https://alpinzkus.github.io/markt-digest/index.json | grep <id>`. Bei Fehler einmal wiederholen und dann melden (nicht mit `git push --force` reparieren).
5. Beim Lesen der Skriptausgabe: Zeilen `IMAGES: … PLACEHOLDER` prüfen, ob wirklich kein Bild existiert (Kandidaten nachliefern und erneut veröffentlichen, sonst so lassen).
6. In der Chat-Nachricht an den Owner nur eine kurze Zusammenfassung und den Direktlink: `https://alpinzkus.github.io/markt-digest/?e=<id>`.

Es gibt **eine Ausgabe pro Tag** (07:00). Die Ausgabe-ID ist `<YYYY-MM-DD>-morgen` (Zürcher Datum; `abend` bleibt technisch erlaubt, wird aber nicht mehr erzeugt). Dieselbe ID erneut veröffentlichen ersetzt die Ausgabe. **Jede Ausgabe von Montag bis Samstag** muss das Objekt `week_ahead` enthalten (Wochenvorschau der laufenden Woche Montag–Sonntag, am Ende der Ausgabe). **Sonntagsausgaben** müssen stattdessen `week_review` enthalten (Wochenrückblick, ganz am Ende) und dürfen kein `week_ahead` tragen. Montags wird der Kalender neu aufgebaut und nach `<Bot-Verzeichnis>/week/<Montag>.json` geschrieben; Dienstag bis Samstag wird genau dieser Kalender übernommen und nur aktualisiert (Ergebnisse, Status, Quoten) — keine neuen Termine.

## Deep-Dive-Pool: `tools/deepdive_pool.py`

Persistente Kandidatenliste für die Wochenend-Deep-Dives (Datei `<Bot-Verzeichnis>/deepdive/pool.json`, Umgebungsvariable `DEEPDIVE_POOL` überschreibt den Pfad). Logik, Formel und Felder: [06-deep-dive.md](06-deep-dive.md).

```
python3 tools/deepdive_pool.py add --url … --source awilkinson --type x_article --title "…" --author "…" \
    --published 2026-11-30 --theme saas-margen --thesis "…" \
    --scores originality=9,data=6,relevance=8,credibility=7,timelessness=8,substance=8 \
    --conflict "…" --image yes [--image-note "…"] [--notes "…"] [--update]
python3 tools/deepdive_pool.py list [--status offen] [--json]
python3 tools/deepdive_pool.py rank [--date YYYY-MM-DD] [--n 10] [--json]
python3 tools/deepdive_pool.py pick [--date YYYY-MM-DD] [--json]       # Samstag + Sonntag (andere Quelle, anderes Thema)
python3 tools/deepdive_pool.py mark-used <id-oder-url> --edition 2026-12-05-morgen
python3 tools/deepdive_pool.py expire [--date YYYY-MM-DD]
python3 tools/deepdive_pool.py reject <id-oder-url> --reason "…"
```

`add` verhindert doppelte URLs (Pool und `sent.jsonl`); Typen `x_article`, `pdf`, `video`, `web`; Status `offen`, `verwendet`, `verworfen`, `abgelaufen`.

## Original-Konverter

- `tools/original_from_x.py <x-antwort.json> [--lang en] > original.json`: X-Artikel (Ergebnis von `get_posts_by_id` mit `post.fields=article`, `expansions=article.cover_media,article.media_entities`) → Reader-Blöcke. X liefert nur Klartext: Überschriften werden per Grossschreibung erkannt, Listen aus kurzen Zeilen, Bilder als Galerie am Ende («Grafiken aus dem Artikel»). Überschriften vor dem Veröffentlichen prüfen.
- `tools/original_from_web.py <url> [--lang de] > original.json`: Web-Artikel, Readability-ähnlich mit BeautifulSoup (wählt unter `article`/`main`/`div`/`section` den engsten Container mit dem meisten Absatztext, nicht einfach das erste `<article>` — z. B. Carnegie-Essays; behält h2/h3, p, blockquote, Listen, Bilder mit Alt und Bildunterschrift; entfernt Navigation, Seitenleisten, Skripte). Bezahlschranken und Skript-Seiten liefern zu wenig Text (publish.py lehnt Artikel unter 1500 Zeichen ab); dann eine andere Quelle wählen.

## Icons: `tools/make_icons.py`

Rastert `icons/icon.svg` und `icons/icon-maskable.svg` mit Chrome headless in alle PNG-Grössen ([01-architektur.md](01-architektur.md)).

## Breaking News veröffentlichen: `tools/publish_breaking.py`

```
python3 tools/publish_breaking.py --headline "…" --what "…" --why "…" --source-url https://… [--image-url … --image-alt "…"] [--hours 24]
python3 tools/publish_breaking.py --entry meldung.json | --list | --remove <id> | --check | --no-push | --test
```

Validiert, dedupliziert (ID/Quell-URL), schreibt `breaking.json` (und optional ein Bild nach `assets/breaking/`), committet und pusht ohne Force. `publish.py` entfernt abgelaufene Meldungen (älter als 7 Tage) mit. Felder, Sichtbarkeit, Test: [10-breaking-und-badge.md](10-breaking-und-badge.md).

## Doku-Prüfung: `tools/check_docs.py`

```
python3 tools/check_docs.py                  # alle Prüfungen, Exit 1 bei Fehlern, Warnungen separat
python3 tools/check_docs.py --record routines/markt-digest-taeglich.md --status wörtlich   # Prompt-Stand festhalten
```

Prüft: (1) SW-Cache-Version steht in der Doku, (2) alle Schema-Schlüssel, Rubriken, Horizonte, Kategorien, Status und Deep-Dive-Typen aus `publish.py` kommen in der Doku vor, (3) jedes Skript in `tools/` ist hier erwähnt, (4) der Prompt-Text jeder Routine in `docs/routines/` stimmt mit dem in `routines/VERSIONS.json` festgehaltenen Hash überein (und warnt, solange der Prompt nur «rekonstruiert» statt «wörtlich» ist), (5) Code neuer als Doku (Git-Zeitstempel), (6) keine E-Mail-Adressen in der Doku. `publish.py --check` ruft die Prüfung auf und gibt nur Warnungen aus; ein Fehler der Doku-Prüfung blockiert **nie** eine Veröffentlichung. Optionaler Git-Hook: `tools/githooks/pre-commit` (warnt nur; Aktivierung `git config core.hooksPath tools/githooks`).


## Scroll-Regression: `tools/test_scroll.mjs`

```
node tools/test_scroll.mjs
```

Braucht Playwright und Chrome. Startet einen lokalen Server (kein Push, keine Änderung an der produktiven `breaking.json`) und prüft im mobilen Viewport (~390×844): Hintergrund-Abruf, neues Breaking-Band, `visibilitychange` und ein Service-Worker-Update setzen die Leseposition nicht an den Anfang; ein Neuladen stellt die gemerkte Position wieder her, sofern nichts Ungesehenes vorliegt; eine ungesehene neue Ausgabe öffnet bei der Titelseite, ungesehenes Breaking nach einer längeren Pause am Band. Der Test öffnet die jeweils neueste Ausgabe aus `index.json` und erkennt die SW-Version `md-shell-vN` selbst (vorher waren Ausgabe vom 3. Dez. und `md-shell-v14` fest eingetragen).

Regeln zur Pflege: [SYNC.md](SYNC.md).

## Nicht im Repo (Betriebsrechner)

`sent.jsonl`, `state.json`, `week/`, `review/` (gespeicherte Sonntags-Wochenrückblicke), `deepdive/pool.json`, Arbeitsdateien für Ausgaben und Bilder sowie ein Hilfsskript, das Deep-Dive-Vorschauen aus der letzten Ausgabe baut. Ihr Aufbau ist in den übrigen Kapiteln beschrieben.
