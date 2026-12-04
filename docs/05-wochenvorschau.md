# 5. Wochenvorschau

Die Wochenvorschau ist die **letzte Rubrik jeder Ausgabe von Montag bis Samstag**. **Am Sonntag** ersetzt der Wochenrückblick (`week_review`) die Wochenvorschau ganz ([11-wochenrueckblick.md](11-wochenrueckblick.md)); Sonntagsausgaben tragen kein `week_ahead`. Sie bildet immer die laufende Woche Montag bis Sonntag ab. Vorbild in Inhalt und Funktion: die Wochenübersicht eines Markt-Recherche-Bots (Kalender mit Konsens, Szenarien und Prognosemarkt-Quoten).

## Entscheidungen (Kurzfassung)

- Eigene Rubrik **ganz am Ende**, in jeder Ausgabe von Montag bis Samstag; kein Teaser auf der Titelseite. Am Sonntag steht dort der Wochenrückblick.
- **Keine separate «Top 4»-Liste.** Die wichtigsten Termine (`top: true`, 1–6 Stück) stehen im Kalender und werden hervorgehoben: goldene Kante, leiser Shine über der Kachel (ohne Bewegung bei `prefers-reduced-motion`), goldenes Pill «Wichtig».
- **Montag:** Kalender neu aufbauen und nach `week/<Montag>.json` schreiben. **Dienstag bis Samstag:** nur nachführen (Ergebnisse, Status, Quoten), **keine neuen Termine**. **Sonntag:** keine Wochenvorschau; die Wochendatei bleibt, wie sie am Samstag geschrieben wurde.
- **Schweizer Volksabstimmungen** (admin.ch) nur in der Woche, in die der Abstimmungssonntag fällt, und nur bei der Montags-Terminsammlung. Nicht unter der Woche nachtragen.
- Darstellung: Handy als Tagesliste, Computer ab 1000 px als Wochenraster; Antippen/Überfahren öffnet Erwartung, Ergebnis, Warum es zählt, Szenarien, Einschätzung, Quoten und Quellen. Erledigte und abgesagte Termine sind abgeblendet und zeigen eine Ergebniszeile. Kategorie-Farben: Daten blau, Notenbank violett, Earnings grün, Politik orange, Geopolitik rot, IPO petrol, Feiertag grau.

## Schema, Regeln und Recherche (`week_ahead`, Pflicht Montag bis Samstag)

Die Sektion **Wochenvorschau** steht **ganz am Ende** der Ausgabe, nach «Krypto und DeFi», mit eigenem Chip ganz rechts im Rubrikenband. Auf der Titelseite gibt es keinen Teaser mehr. Sie bildet immer die **laufende Woche Montag bis Sonntag** ab (die Woche, in die das Ausgabedatum fällt). Es gibt **keine** separate «Top 4»-Liste: die wichtigsten Termine liegen im Kalender und tragen `top: true` (goldener Rahmen und Schimmer; bei `prefers-reduced-motion` nur der statische Goldton). Bereits erschienene Termine sind `erledigt` (abgeblendet, mit Ergebniszeile).

Kanonische Datei der Woche (ausserhalb des öffentlichen Repos, bleibt über Ausgaben hinweg erhalten):

`<Bot-Verzeichnis>/week/<YYYY-MM-DD>.json`

Der Dateiname ist das **Montagsdatum**. `publish.py` schreibt sie bei jedem Veröffentlichen neu (Snapshot der gerade veröffentlichten `week_ahead`). Die Routine liest sie Dienstag–Sonntag als Ausgangspunkt.

Beispiele: [examples/edition-mittwoch.json](examples/edition-mittwoch.json) (mittwochs, mit Updates) und [examples/edition-montag.json](examples/edition-montag.json) (Neuanlage am Montag).

```json
"week_ahead": {
  "range_label": "30. November – 6. Dezember 2026",
  "as_of": "2026-12-03T06:40:00+01:00",
  "intro": "optional: 2 Sätze, was die Woche prägt",
  "days": [
    {
      "date": "2026-11-30",
      "note": "optional: Hinweis zum Tag",
      "events": [
        {
          "id": "us-nfp",
          "time": "14:30",
          "time_note": "optional",
          "category": "Daten",
          "region": "USA",
          "title": "US-Stellenbericht November",
          "top": true,
          "status": "bestätigt",
          "consensus": "Was erwartet wird, mit Quelle und Datum",
          "why": "Warum es den Markt bewegt",
          "scenarios": [
            { "label": "Heisser", "text": "Was dann passiert" },
            { "label": "Kühler", "text": "Was dann passiert" }
          ],
          "impact": [ { "stance": "Bearish", "asset": "Aktien", "horizon": "kurzfristig", "when": "bei heissem Bericht" } ],
          "odds": [ { "label": "Arbeitslosenquote genau 4,1 %", "pct": 35.5, "url": "https://polymarket.com/event/<slug>", "as_of": "2026-12-03T06:40:00+01:00" } ],
          "result": {
            "actual": "nur sobald veröffentlicht: tatsächlicher Wert",
            "vs": "über / im / unter dem Konsens",
            "taken_as": "optional: Wie aufgenommen, nur wenn eine Quelle das sagt",
            "sources": [ { "title": "…", "site": "…", "url": "https://…" } ]
          },
          "sources": [ { "title": "…", "site": "…", "url": "https://…" } ]
        }
      ]
    }
  ],
  "footnote": "optional: z. B. keine Feiertage (kein Ausblick auf die Folgewoche als zusätzliche Termine)"
}
```

Regeln (`publish.py` prüft sie, ein Verstoss bricht mit `INVALID EDITION: …` ab):
- `week_ahead` ist in **jeder** Ausgabe von Montag bis Samstag Pflicht; am Sonntag muss es fehlen. `days` hat genau 7 Einträge, Montag bis Sonntag, lückenlos; `days[0].date` ist der Montag der Woche des Ausgabedatums. Tage ohne Termine bleiben mit `"events": []` (und optional `note`) drin.
- Jeder Termin hat eine stabile `id` (Kleinbuchstaben, Ziffern, `-`, eindeutig in der Woche). Diese IDs bleiben von Montag bis Sonntag unverändert.
- `time` ist `HH:MM` in **Zürcher Zeit** (US-Ostküstenzeit ET + 6 Stunden, ausser in den Umstellungswochen im März und Oktober/November, dann nachrechnen) oder `laufend` / `ganztägig`. `category` genau eines von `Daten`, `Notenbank`, `Earnings`, `Politik`, `Geopolitik`, `IPO`, `Feiertag`. `title` und `why` Pflicht; `consensus`, `region` (Land oder Ticker), `odds` optional. `sources` mindestens 1 Link.
- `top: true` bei 1 bis 6 marktbewegenden Terminen. Diese brauchen 2–4 `scenarios` (typisch heisser/kühler) und `impact` (wie bei Meldungen: `Bullish`/`Bearish`, `asset`, `horizon`, optional `when`). Im Kalender erscheinen sie mit goldener Kante und Schimmer, nicht als eigene Kartenliste.
- `status`: `bestätigt` (Standard), `zu bestätigen`, `verschoben`, `abgesagt` oder `erledigt`. Nicht belegte Zeiten oder Daten: `zu bestätigen`. Entfällt ein Termin: nicht löschen, sondern `abgesagt`. Nach der Veröffentlichung: `erledigt` und Pflichtfeld `result` (`actual` Pflicht; `vs`, `taken_as`, `sources` optional).
- `odds[]`: `label`, `pct` (0–100), `url` (Link auf genau diesen Polymarket-Markt), `as_of` (ISO mit Zone). Nur Märkte, die es wirklich gibt.
- `as_of` (oben) ist der Recherchezeitpunkt. Das Skript warnt, wenn er mehr als 24 h vor `published` liegt (dann Quoten und Ergebnisse neu holen).
- Ein eventuell noch vorhandenes Feld `priorities` wird ignoriert und erzeugt eine Warnung (Inhalt gehört in die Termine mit `top: true`).
- **Dienstag–Samstag:** die Menge der Event-IDs muss mit der kanonischen Datei (`week/<Montag>.json`) oder, falls die noch fehlt, mit der Montagsausgabe übereinstimmen. Zusätzliche IDs werden abgelehnt, fehlende ebenfalls (stattdessen `abgesagt`). Inhalt, Uhrzeit, Status, Quoten und `result` dürfen sich ändern.
- **Bootstrap (kein Wochenfile und keine Montagsausgabe):** das Skript warnt und lässt die Ausgabe zu. Die Routine darf den Kalender der laufenden Woche in diesem Fall **einmal** neu aufbauen (vergangene Tage mit Ergebnissen), schreibt ihn in `week/<Montag>.json` und führt ihn danach unverändert in der IDs-Menge weiter. Das betrifft namentlich die erste tägliche Ausgabe am Donnerstag, 3. Dezember 2026 (Woche 30. November – 6. Dezember; es gab keine Montagsausgabe).
- Text als Klartext, Schweizer Rechtschreibung, keine erfundenen Zahlen. `impact` und `scenarios` sind eigene Einordnung.

### Wie die Routine die Wochenvorschau füllt

Zeitfenster: immer Montag bis Sonntag der **laufenden** Woche (nicht die Folgewoche, ausser am Montag ist das dieselbe). Jeden Termin mit Primärquelle belegen; jeden Link öffnen (HTTP 200) und Datum/Uhrzeit auf der Seite wiederfinden. Das Ergebnis nach `<Bot-Verzeichnis>/week/<Montag>.json` schreiben und als `week_ahead` in die Ausgabe legen, dann `publish.py … --check`.

**Montags (Kalender anlegen):**
1. Wirtschaftsdaten: BLS-Kalender `https://www.bls.gov/schedule/<jahr>/<mm>_sched.htm` (CPI, PPI, Arbeitsmarkt, JOLTS; Zeiten in ET), Census, BEA, ISM/S&P-Global. Ergänzend Wochenkalender per WebSearch, immer gegen die Primärquelle prüfen (Aggregatoren irren sich).
2. Notenbanken: Fed, EZB, SNB, BoE, BoJ, BoC, RBA, RBNZ — Termine von den Amtsseiten, Konsens aus Vorschauen, Marktpreise (CME FedWatch, Polymarket/Kalshi).
3. Earnings: nur titelstarke Zahlen (Mega-Caps, KI/Chips, Banken); Termin von der IR-Seite, Konsens aus MarketBeat o. ä.
4. Politik und Geopolitik: feste Fristen (Wahlen, OPEC+, Waffenruhen, Zollfristen). Ohne feste Frist: `laufend` und bei unsicherer Berichtslage `zu bestätigen`. Schweizer Volksabstimmungen nur dann, wenn der Abstimmungssonntag in **diese** Woche fällt (Vorlagen und Termin: `https://www.admin.ch/de/abstimmungstermine`; nicht unter der Woche nachtragen — siehe «Web-Quellen»).
5. IPOs und Feiertage: nur grosse Börsengänge und Börsenfeiertage/Halbtage; sonst in `footnote` festhalten. Keinen Ausblick mit Terminen der *nächsten* Woche anhängen (keine neuen Einträge «unter der Woche»).
6. Polymarket: `https://gamma-api.polymarket.com/public-search?q=…&events_status=active` und `https://gamma-api.polymarket.com/events?slug=…`; Link `https://polymarket.com/event/<slug>`.
7. 1–6 Termine als `top: true` markieren (Zinsentscheide, CPI/Stellenmarkt, Mega-Cap-Earnings, geopolitische Fristen), mit Szenarien, Einschätzung, Quoten und Links.
8. Qualitätsregeln: nur belegte Fakten; jede Zahl hat eine Quelle; nicht verifizierte Zeiten `zu bestätigen`; Zeiten nach Zürcher Zeit umrechnen.

**Dienstag bis Samstag (nur aktualisieren, nichts hinzufügen):**
1. Die Datei `<Bot-Verzeichnis>/week/<Montag>.json` laden (oder `week_ahead` der neuesten Ausgabe derselben Woche). Dieselbe Event-Menge behalten.
2. Für Termine, deren Zahl oder Entscheid veröffentlicht ist: `status: "erledigt"` und `result` mit tatsächlichem Wert, Vergleich zum Konsens und — nur wenn eine Quelle das sagt — «Wie aufgenommen», plus Quellenlink. Quoten dieses Termins nicht mehr aktualisieren.
3. Uhrzeit- oder Statusänderungen: `verschoben` (neue Uhrzeit in `time` / `time_note`) oder `abgesagt`. `zu bestätigen` auf `bestätigt` setzen, sobald eine Primärquelle vorliegt.
4. Für noch ausstehende Termine: Polymarket-Quoten und Konsens auffrischen, `as_of` setzen.
5. Keine neuen Termine, auch nicht in der `footnote` als heimliche Liste und auch keine später bekannt gewordenen Schweizer Urnengänge oder Vietnam-Infrastrukturtermine, die am Montag noch fehlten. Die `intro` darf den Stand in ein, zwei Sätzen spiegeln.
6. Datei und Ausgabe schreiben, `publish.py … --check` (prüft die ID-Menge gegen das Wochenfile).

**Bootstrap, falls `week/<Montag>.json` und die Montagsausgabe fehlen:** einmal den Kalender der laufenden Woche recherchieren (vergangene Tage mit `result`), als Wochenfile speichern, danach die Dienstag–Sonntag-Regel einhalten.

## Kanonische Wochendatei (Betriebsrechner, nicht im Repo)

`<Bot-Verzeichnis>/week/<YYYY-MM-DD>.json` (Dateiname = Montagsdatum) enthält den Snapshot der zuletzt veröffentlichten `week_ahead` der Woche. `publish.py` schreibt sie bei jeder echten Veröffentlichung mit `week_ahead` neu (Montag bis Samstag; nicht bei Vorschauen, nicht am Sonntag) und prüft mittwochs bis sonntags die Event-ID-Menge dagegen. Geht sie verloren, gilt der Bootstrap-Fall oben (einmal neu aufbauen, danach ID-Menge unverändert führen).
