# 9. Änderungs- und Entscheidungsprotokoll

Neueste Einträge oben. Alle Daten Europe/Zurich. Commit-Hashes aus dem Git-Verlauf des Repos. Vor dem 2. Dez. 2026 existierte der Digest bereits als Canvas-Seite mit zwei Ausgaben pro Tag (07:00 und 19:00); die PWA kam am 2. Dez. 2026 dazu.

## 2026-12-06

**Sechs neue Deep-Dive-Quellen; von X nur echte X-Artikel**
- Vom Owner am 6. Dez. 2026 freigegeben: Howard-Marks-Memos (Oaktree; Podcast-RSS als Signal, Memo-Seite und freies PDF), Apricitas Economics (RSS, nur freie Beiträge), Michael Pettis / China Financial Markets (Carnegie-Seite und Substack-Feed), GMO Quarterly Letter (PDF per Datums-/Quartalsprobe), EZB-Blog (RSS, nur substanzielle Beiträge) und @RayDalio (nur echte X-Artikel). Interessenkonflikte in [04-quellen.md](04-quellen.md).
- Regel: Ein X-Deep-Dive muss ein echter X-Artikel sein (`x.com/i/article` bzw. ein Status mit Artikel-Inhalt, `source_type` `x-article`), nie ein gewöhnlicher Post oder Thread. `publish.py` lehnt eine X-URL ab, die nicht als `x-article` erfasst ist (bestehende Status-URLs mit Artikel-Inhalt bleiben gültig).
- `original_from_web.py` wählt den engsten Container mit dem meisten Absatztext, nicht das erste `<article>` (behebt zu kurze Carnegie-Extrakte).
- Tägliche Pool-Sammlung und Routinen-Prompt «Markt-Digest täglich» um die neuen Quellen und Entdeckungswege ergänzt; Kopie in `docs/routines/markt-digest-taeglich.md`, neuer Hash in `VERSIONS.json`. Die Live-Routine wird separat angeglichen. Doku: [04-quellen.md](04-quellen.md), [06-deep-dive.md](06-deep-dive.md), 07.

**Sonntags-Deep-Dive: Myrmikan «The Gold Cycle Turns» statt Kobeissi Letter**
- Die veröffentlichte Ausgabe `2026-12-06-morgen` trägt jetzt den Myrmikan-Research-Report vom 10. November 2026 («The Gold Cycle Turns», Daniel Oliver) als Deep Dive, so wie er bereits in der unlisted Vorschau `2026-12-04-vorschau` vorbereitet war. Der Kobeissi-Letter-Artikel zu KI und Kryptografie wird in den Pool zurückgelegt (`offen`), damit er an einem anderen Wochenende verwendet werden kann. Meldungen und Wochenrückblick der Ausgabe bleiben unverändert; die Titelseite nennt den Goldzyklus statt der Krypto-Panik.
- Anlass: Der Dedupe-Fehler (unlisted Vorschauen zählten als verwendet) hatte die geplante Veröffentlichung von Myrmikan diese Woche blockiert; die Korrektur in `publish.py` (`08d12ba`) gilt damit bereits für dieses Wochenende.

**@KobeissiLetter: Höchstzahl, Originalquellen, ein Deep Dive pro Wochenende; Vorschauen zählen nicht als verwendet**
- Höchstens 3 Meldungen pro Ausgabe mit @KobeissiLetter als primärem Handle (ab 7. Dez. 2026); die drei stärksten Takes, den restlichen Platz anderen freigegebenen Quellen. Als stützende Quelle in der Byline («via») zählt die Meldung nicht gegen die Grenze. Gibt der Account fremde Daten weiter (z. B. World Gold Council, BLS, Filings), die Originalquelle nennen, den Link öffnen und die Zahl prüfen, @KobeissiLetter als «via» behalten; Zahlen nie erfinden oder verändern.
- Deep Dive: Kobeissi Letter höchstens einmal pro Wochenende (Samstag oder Sonntag); der andere Tag eine andere freigegebene Quelle. Bleibt zugelassene Deep-Dive-Quelle.
- `publish.py` prüft die Höchstzahl und die Wochenend-Regel ab dem 7. Dez. 2026 (ältere Ausgaben bleiben gültig). Die veröffentlichte Ausgabe vom 6. Dez. 2026 wurde nicht geändert.
- Bugfix: Unlisted Vorschauen (z. B. `2026-12-04-vorschau` mit dem Myrmikan-PDF) zählten in `sent_deep_dive_keys` fälschlich als «bereits verwendet» und blockierten die echte Veröffentlichung. Künftig zählen nur `sent.jsonl` und veröffentlichte Ausgaben; `deepdive_pool.py` (`used_elsewhere`) ebenso. Myrmikan bleibt im Pool `offen`.
- Routinen-Prompt «Markt-Digest täglich» und Kopie in `docs/routines/markt-digest-taeglich.md` angepasst, neuer Hash in `VERSIONS.json`. Die Live-Routine wird separat angeglichen. Doku: [04-quellen.md](04-quellen.md), [06-deep-dive.md](06-deep-dive.md), 02, 07, kartenformat.

**Wochenrückblick: kurzer Überblick statt Artikelliste** (`md-shell-v17`)
- Nach der ersten Sonntagsausgabe (6. Dez. 2026): Der Rückblick ist ein kurzer, einordnender Überblick, kein Bericht, der jede Meldung der Woche unterbringt. `lead` (4–6 Sätze) beantwortet, in welche Richtung sich die Welt und die Märkte bewegen; danach höchstens 3–5 Themen, jeweils als haltend (`anhaltend`), sich verstärkend (`verstärkt`), sich abschwächend (`abgeschwächt`) oder als Umbruch (`umbruch`) eingeordnet, mit 1–2 Sätzen Kontext und nur den 1–2 aussagekräftigsten Belegen. Eigene Einordnung als «Einschätzung» kennzeichnen.
- `publish.py`: `lead` Pflicht (max. 1800 Zeichen), `body` darf fehlen oder leer sein (Warnung, wenn es länger als 800 Zeichen wird; die alte 1200-Zeichen-Mindestlänge entfällt), höchstens 5 Themen, neue Status `verstärkt` und `umbruch` neben den bisherigen; beim ersten Rückblick keine Warnung, wenn ein Thema nicht `neu` heisst. Ältere Ausgaben mit langem `body` bleiben gültig.
- App: Überschrift «Themen der Woche», Labels Hält / Verstärkt / Umbruch, angepasster Hinweis im ersten Rückblick. Service Worker `md-shell-v17`.
- Routinen-Prompt «Markt-Digest täglich»: Absatz Wochenrückblick neu formuliert; Kopie in `docs/routines/markt-digest-taeglich.md` gleich geändert, neuer Hash in `VERSIONS.json`. Die Live-Routine wird separat angeglichen. Doku: [11-wochenrueckblick.md](11-wochenrueckblick.md), 07, kartenformat, README, Beispiel `docs/examples/edition-sonntag.json`.

## 2026-12-05

**@benjamincowen für die Rubrik Krypto & DeFi freigegeben**
- @benjamincowen (Benjamin Cowen, Gründer von Into The Cryptoverse) als Extra-Quelle aufgenommen. Fokus: Krypto-Zyklen, Risiko, Makro-zu-Krypto. Strenger Filter: nur substanzielle Takes; keine reinen Kursprognosen, Charts ohne These, Kanalwerbung, Gewinnspiele oder Engagement-Köder. Liste in [04-quellen.md](04-quellen.md).
- Der Routinen-Prompt «Markt-Digest täglich» verweist auf die Quellenliste und bleibt unverändert; die Live-Routine braucht daher keine Prompt-Aktualisierung.

## 2026-12-04

**Impact-Assets: OAT 10J und OAT-Bund-Spread**
- Beispiel-Liste der Impact-Assets im Routinen-Prompt «Markt-Digest täglich» um die französische 10-Jahres-OAT-Rendite (`OAT 10J`) und den OAT-Bund-Spread ergänzt, vor allem für Europa- und EZB-Meldungen. Das Schema erlaubt freie Asset-Namen (`asset` ist ein Textfeld, keine Positivliste); `publish.py` und die App bleiben unverändert, der Service Worker ebenfalls.
- Kopie in `docs/routines/markt-digest-taeglich.md` gleich geändert, neuer Hash in `VERSIONS.json`. Die Live-Routine wird separat angeglichen.

**@fwred für die Rubrik Europa freigegeben**
- @fwred (Frederik Ducrozet, Pictet Wealth Management) von der Vorschlagsliste in die freigegebenen Extra-Quellen verschoben und in der Europa-Sektion vermerkt. Fokus: EZB, Zinspolitik, Eurozone-Spreads/OAT, makroökonomische Einordnung Europas. Hinweis: geringes Volumen. Liste in [04-quellen.md](04-quellen.md).
- Der Routinen-Prompt «Markt-Digest täglich» verweist auf die Quellenliste und bleibt unverändert; die Live-Routine braucht daher keine Prompt-Aktualisierung.

**Drei X-Konten als Ergänzung zu @KobeissiLetter freigegeben**
- Freigegeben: @BobEUnlimited (Makro/Cross-Asset), @JavierBlas (Energie/Rohstoffe), @Schuldensuehner (Daten-Charts Deutschland/Europa, auch für die Rubrik Europa). Liste in [04-quellen.md](04-quellen.md).
- Vorgeschlagen, nicht freigegeben (weiterhin ungenutzt): @fwred, @glassnode, @EricBalchunas, @SqueezeMetrics, @AndreasSteno, @TaviCosta, @GavinSBaker.
- Der Routinen-Prompt «Markt-Digest täglich» verweist auf die Quellenliste und bleibt unverändert; die Live-Routine braucht daher keine Prompt-Aktualisierung.

**Sonntags-Wochenrückblick** (`md-shell-v16`), erster Rückblick am Sonntag, 6. Dez. 2026
- Neuer Schema-Schlüssel `week_review`: **Sonntagsausgaben** (Zürcher Datum) tragen den Wochenrückblick und **kein** `week_ahead`; Montag bis Samstag bleibt `week_ahead` Pflicht und `week_review` ist nicht erlaubt. Der Deep Dive bleibt am Sonntag Titel und erste Rubrik, der Rückblick steht ganz am Ende (Chip «Wochenrückblick»).
- Inhalt: ein zusammenhängender Bericht über die Woche (Kalendertermine und Meldungen), nur aus den Morgenausgaben Montag bis Samstag derselben Woche, rückblickend abgeglichen; Belege (`references` + Zitatmarken `[^r1]`) verweisen auf Ausgabe, Meldung bzw. Kalendertermin und Originalquelle. Trends mit Status `neu`, `anhaltend`, `gekippt`, `abgeschwächt`, verglichen mit allen früheren Rückblicken.
- `publish.py`: Validierung von `week_review` (Periode, Belege auf veröffentlichte Montag-bis-Samstag-Ausgaben der Woche, Quellen-URL muss aus der referenzierten Meldung/dem Termin stammen, Trend-Status, `prior_reviews`); speichert echte Sonntags-Rückblicke nach `<Bot-Verzeichnis>/review/<Sonntag>.json`; die kanonische Wochendatei wird am Sonntag nicht mehr überschrieben. `index.json`: Sonntag trägt `week` = Spanne des Rückblicks und `week_review: true`.
- App: Berichtskarte im Lesestil, Trend-Chips, Belegliste; Beleg-Links öffnen `?e=<ausgabe>&to=<ziel>` und springen zur Meldung bzw. zum Kalendertermin. Ältere Ausgaben rendern unverändert.
- Doku: neues Kapitel [11-wochenrueckblick.md](11-wochenrueckblick.md), Beispiel `docs/examples/edition-sonntag.json`; 01, 02, 05, 07, README, kartenformat angepasst. Routinen-Prompt «Markt-Digest täglich»: Wochenvorschau-Absatz (Montag bis Samstag), neuer Absatz «Wochenrückblick», Inhalt- und Ergebnis-Satz angepasst; Kopie ausserhalb des Repos und `docs/routines/markt-digest-taeglich.md` gleich geändert, neuer Hash in `VERSIONS.json`. Die Live-Routine wird separat angeglichen.
- Hinweis: Die bestehende unlisted Vorschau `2026-12-06-vorschau` enthält noch `week_ahead` und würde bei einem erneuten `--check` abgelehnt; in der App wird sie unverändert angezeigt.


**Neue Rubrik Europa, Asien erweitert** (`md-shell-v15`), gilt ab der Ausgabe vom 5. Dez. 2026
- Neuer Rubrik-Schlüssel `europa` (Label «Europa», inkl. Russland) in `app.js` und in der Validierung von `publish.py`. Reihenfolge: (Sa/So) Deep Dive, Makro & Notenbanken, Geopolitik, Aktien & Earnings, Tech & KI, **Europa**, Asien, Schweiz, Vietnam, Krypto & DeFi, Wochenvorschau. Eigene Rubrikfarbe: Blau `#00609C` (hell) bzw. `#7FC1EE` (dunkel).
- Inhalt Europa: Wirtschaft, Industrie, EU-Politik mit Marktwirkung; bei Russland vor allem Wirtschaft und Ausbau mit China (Handel, Energie, Zahlungsverkehr, Sanktionswirkungen). Rund um die Ukraine ausgewogen und neutral. Zentralbank-Entscheide bleiben in Makro und Notenbanken.
- **Abgrenzung zu Geopolitik:** Reine Kriegs- und Friedens-Statusänderungen (auch Ukraine) bleiben in Geopolitik, wenn sie den strengen Filter erfüllen; Europa nimmt sie nicht zusätzlich auf. Wirtschaftliche Folgen gehören in Europa.
- Asien: China bleibt Hauptfokus; wenn nötig auch Indien, Japan, Südkorea, Taiwan und Südostasien, gleicher Filter, keine Länder-Rubriken; die Zahl der Meldungen darf zunehmen. Vietnam bleibt eigene Rubrik.
- Quellen: Vorschlagsliste «Vorgeschlagen, noch nicht freigegeben» in [04-quellen.md](04-quellen.md); nichts davon wird ohne Freigabe verwendet.
- Routinen-Prompt «Markt-Digest täglich»: Themen-Absatz (Europa, erweitertes Asien), Geopolitik-Filter (Europa, Abgrenzung) und Rubrikreihenfolge angepasst; gespeicherte Kopie ausserhalb des Repos und `docs/routines/markt-digest-taeglich.md` gleich geändert, neuer Hash in `VERSIONS.json`. Die Live-Routine wird separat mit dieser Kopie angeglichen.
- `tools/test_scroll.mjs`: öffnet die neueste Ausgabe und erkennt die SW-Version selbst. Playwright 8/8 bestanden; lokale Testausgabe mit Europa-Karte rendert in der richtigen Reihenfolge (mobil hell, Desktop dunkel).

## 2026-12-03

**Öffnen bei ungesehener Ausgabe oder Breaking News** (`md-shell-v14`)
- Beim Öffnen und nach mindestens 30 Sekunden im Hintergrund prüft die App den Gesehen-Stand (`md-seen`, derselbe wie beim Badge). Eine ungesehene, noch gültige Breaking-Meldung öffnet die neueste Ausgabe am Breaking-Band (auch wenn zugleich eine neue Ausgabe vorliegt); eine ungesehene neue Ausgabe öffnet bei der Titelseite. Danach gilt der Inhalt als gesehen (Badge wird gelöscht). Gibt es nichts Ungesehenes, bleibt die gemerkte Leseposition.
- Während des aktiven Lesens (3-Minuten-Abruf) und bei einem kurzen App-Wechsel kein Sprung, nur roter Streifen bzw. «Neue Ausgabe verfügbar».
- Prüfung in `tools/test_scroll.mjs` um diese Fälle ergänzt.

**Scrollsprung während des Lesens behoben** (`md-shell-v13`)
- Ursache: Die Ausgabentabs sitzen in der Topbar, die beim Lesen wegscrollt. Der Hintergrund-Abruf (alle 3 Minuten und beim Zurückkehren in den Vordergrund) hat die Tabs neu gezeichnet und `scrollIntoView` auf dem aktiven Tab aufgerufen; der Browser hat die Seite daraufhin an den Anfang geholt. Zusätzlich hat ein Wiederanlauf der installierten App (typisch auf dem iPhone) die Ausgabe oben neu geöffnet, weil die Position nicht gemerkt wurde.
- Korrektur: Hintergrund-Abrufe zeichnen die Ausgabe nicht neu und setzen den Scroll nicht zurück; Tabs werden nur noch horizontal im Tab-Band verschoben; das Breaking-Band wird nur bei geänderten Daten eingesetzt und hält den sichtbaren Text fest; die Leseposition wird in `sessionStorage` gehalten und nach einem Neuladen oder Wiederanlauf wiederhergestellt. Ein Service-Worker-Update lädt die Seite nicht mehr automatisch mitten im Lesen (Hinweis «Neue Version bereit», oder Übernahme beim nächsten Öffnen oben auf der Seite).
- Prüfung mit Playwright (mobiles Viewport, `tools/test_scroll.mjs`): nach dem Runterscrollen bleiben Aktualisieren, geänderte `breaking.json`, `visibilitychange` und ein wartender Service Worker ohne Sprung; die gemerkte Position übersteht ein Neuladen.

## 2026-12-02

**Black-Swan-Routine: Breaking News ist aktiv**
- Der gespeicherte Prompt enthält jetzt den Schritt, bei einem bestätigten Alarm zuerst `tools/publish_breaking.py` auszuführen und im Chat mitzuteilen, ob die Breaking News in der App veröffentlicht wurde. Der «geplant»-Hinweis ist entfernt; Status in `VERSIONS.json` bleibt `wörtlich` (neuer Hash).


**Breaking News und App-Icon-Badge** ([10-breaking-und-badge.md](10-breaking-und-badge.md))
- Breaking-News-Band direkt unter der Titelseite, vor «In diesem Heft» (Black-Swan-Kurzmeldung: was passiert ist, «Warum wichtig», Quelle, Zürcher Zeitstempel, optional Bild), plus roter Streifen oben auf der Titelseite. Daten in `breaking.json`, veröffentlicht mit `tools/publish_breaking.py` (Validierung, Dedupe, Commit, Push ohne Force). Sichtbar 24 Stunden (höchstens 48) ab `published`; die Tagesausgabe darf die Meldung regulär aufnehmen, muss aber nichts tun. Testmeldungen nur mit `?test=1`.
- App-Icon-Badge «1» bei Neuem (neue Ausgabe oder Breaking), gelöscht beim Öffnen; Gesehen-Stand lokal. Grenzen ehrlich dokumentiert: iPhone nur nach Benachrichtigungs-Erlaubnis und nur solange die App läuft; Android hat kein `setAppBadge`; ein echtes Badge bei geschlossener App braucht Web Push, das **nicht gebaut** ist (Optionen mit Aufwand in Abschnitt 3 des Dokuments, Entscheidung beim Owner). Service Worker `md-shell-v12` (neuer Cache `md-meta`, `breaking.json` network-first, Periodic Sync `md-check`).
- Routine «Black-Swan-Alarm»: Schritt «`publish_breaking.py` ausführen» als **geplant** dokumentiert, der Owner passt den Prompt selbst an.

**Routinen-Prompts wörtlich nachgetragen**
- Die gespeicherten Prompts der Routinen «Markt-Digest täglich» und «Black-Swan-Alarm» stehen jetzt wörtlich in `docs/routines/` (Status in `VERSIONS.json`: `wörtlich`). Einzige Änderungen am Wortlaut: Name des Lesers und der X-Lese-Verbindung generalisiert (siehe Hinweis in den Dateien).
- Black-Swan-Kriterien, Nachrichtenformat, Zeitplan (`0 7-23/2 * * *`, ±15 Min.) und Dedupe über `alerts.jsonl` mit dem gespeicherten Prompt abgeglichen; Rekonstruktions-Hinweise entfernt. Betriebsnotiz (zusätzliches Prüfskript, liest zusätzlich @SNB_BNS und @caixin) als eigener Abschnitt, nicht Teil des Prompts.

**Dokumentation (dieser Ordner)**
- `docs/` angelegt: Architektur, Schema, Inhaltsregeln, Quellen, Wochenvorschau, Deep Dive, Werkzeuge, Routinen, Changelog, SYNC. `tools/check_docs.py` und Hook in `publish.py --check` (nur Warnung). Entscheidung: `docs/` ist kanonisch, die privaten Arbeitsdateien verweisen darauf. Der Owner wünschte eine vollständige Dokumentation inklusive Routinen, damit über die Zeit nichts driftet oder verloren geht, ohne persönliche Angaben.
- Das Manifest und die Meta-Beschreibung der App sagten noch «zweimal täglich»; auf «einmal täglich» korrigiert.

**Deep Dive und Pool**
- `5aed6b5` Deep-Dive-Pool-Werkzeug (`deepdive_pool.py`): werktags Kandidaten sammeln und bewerten (sechs Noten), am Wochenende ranken; Frische abhängig von der Beständigkeit, Härtegrenze 6 Wochen; nicht gezeigte Kandidaten bleiben für das nächste Wochenende im Pool, damit ein starkes Stück der Vorwoche ein schwächeres frisches schlagen kann. `publish.py` markiert verwendete Kandidaten.
- `175095a` Titelbild-Pflicht für jede Deep-Dive-Titelseite (Reihenfolge: Grafik aus der Quelle, PDF-Seite, Videovorschaubild, themenverwandtes Autorenbild, reales Foto einer seriösen verwandten Seite; nie eine erfundene Grafik); `md-shell-v11`.
- `e03462c` Deep Dive v2: nur Kurzfassung plus **Original in der App** (Reader für X-/Web-Artikel mit Bildern, PDF als Seitenbilder, YouTube-Player mit Transkript); Konverter `original_from_x.py` und `original_from_web.py`; `md-shell-v10`. Entscheidung: Original nur beim Deep Dive einbetten (andere Seiten blockieren Einbettung meist).
- `10e4cef` Wochenend-Deep-Dive: Samstag und Sonntag je eine grosse Analyse als Titelseite und erste Rubrik, Quellen aus den Vorbildern des Owners (Andrei Jikh, Myrmikan Research, Kobeissi Letter, Andrew Wilkinson, Raoul Pal/Real Vision), Interessenkonflikte nennen, Samstag und Sonntag mit verschiedenen Quellen und Themen; unlisted Vorschauen.
- `8463b87` Service-Worker-Cache `md-shell-v8`.

**Icon**
- `6f5fc4a` Homescreen-Icon «MD» im Zeitungsstil (Papierweiss auf Tintenschwarz, goldene Linien). Danach Entscheidung: **randlos quadratisch ohne eigene Rundung**, die Form bestimmt das Gerät.

**Neubau der Ausgabe**
- `2ff5318` Ausgabe `2026-12-02-morgen` vollständig neu gebaut mit allen neuen Rubriken und Filtern, Wochenvorschau und korrigierter Schweizer Kerninflation (BFS: von 0,5 auf 0,6 %, nicht unverändert); Geopolitik nach strengem Filter nur eine Meldung.

**Regionale Rubriken und Filter**
- `8b89757` Rubriken Asien, Schweiz und Vietnam (leere bleiben ausgeblendet); Quellen vom Owner freigegeben (X-Konten und Web-Seiten mit RSS-Prüfung). Schwerpunkte: Asien China-ausgewogen; Schweiz Abstimmungen und Wirkung auf Einwohner, Standort, Neutralität, SNB/CHF; Vietnam Infrastruktur, Steuern, Standort, FDI, Freihandelszonen. Alle drei so substanziell wie die übrigen Rubriken.
- Strenger Rauschfilter für alle Rubriken (keine Unfälle, Verbrechen, Wetter, Sport, Boulevard, Lokales, Routineregierungsgeschäfte, Schlagzeilen ohne Kontext; im Zweifel weglassen).
- **Strenger Geopolitik-Filter:** nur Fakten, die den Status quo faktisch und dauerhaft ändern; Beispiele und Gegenbeispiele des Owners in [03-inhaltsregeln.md](03-inhaltsregeln.md); gilt auch für die Titelgeschichte und für Geopolitik in den Regionalrubriken.

**Wochenvorschau**
- `6f65e13` App v4: Wochenvorschau als **letzte Rubrik jeder Ausgabe**, **kein Top-4-Block**, wichtige Termine mit goldenem Shine; Dienstag bis Sonntag nur nachführen, keine neuen Termine.
- `fad3e42` App v3: Wochenvorschau (Schema `week_ahead`, Validierung, kanonische Wochendatei, Polymarket-Quoten, Primärquellen). Schweizer Abstimmungen nur in der Woche des Abstimmungssonntags.

**Rhythmus und Titelseite**
- **Eine Ausgabe pro Tag um 07:00** statt zwei (07:00 und 19:00).
- `8d92a22` App v2: Magazin-Titelseite mit Vollbild-Hero, `cover_lines`, haftendes wischbares Rubrikenband, Bild-Fallbacks, Platzhalter.
- `d961fd9` Bilder der offenen Ausgabe vorab cachen (Offline-Lesen).
- `3c6d8ab` Erste Version: Markt-Digest-PWA mit App, Datenmodell und Publish-Skript.
- Weitere Ausgaben-Commits (`a2ca8b5`, `8ef811f`) betreffen Testausgaben.

**Regeln, die gleichzeitig galten (Stand 2. Dez. 2026)**
- Keine emotionalen Überschriften, keine blossen Kursbewegungen; Liquidationen/Crashes nur, wenn die grössten seit mindestens einem Jahr; Todesfälle von Marktpersönlichkeiten in den Digest, nicht in den Alarm; Dedupe; keine erfundenen Zahlen.
- Daumen-Feedback und Priorisierung nach Feedback zurückgestellt (nicht freigegeben).
- X nur lesend.
