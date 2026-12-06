# 1. Architektur

## Überblick

Der Markt-Digest ist eine **statische Progressive Web App** (PWA) ohne Build-Schritt und ohne Server. Sie liegt im Repo `markt-digest`, Branch `main`, und wird von **GitHub Pages aus dem Repo-Root** ausgeliefert (öffentliche Adresse: https://alpinzkus.github.io/markt-digest/). Eine geplante Routine recherchiert täglich, schreibt eine Ausgabe als JSON und veröffentlicht sie mit `tools/publish.py` (Validierung, Bilder kopieren, `index.json` bauen, Commit, Push). Die App liest nur JSON und Bilder.

```
Routine (täglich 07:00 Zürich)
  → Ausgabe-JSON ausserhalb des Repos
  → tools/publish.py  (validiert, lädt Bilder, schreibt editions/<id>.json, baut index.json, commit, push)
  → GitHub Pages (≈ 1 Minute)
  → App (PWA, offline lesbar, Hell/Dunkel)
```

Eine Ausgabe pro Tag, ID `<YYYY-MM-DD>-morgen` (Zürcher Datum). `abend` bleibt technisch erlaubt, wird aber nicht mehr erzeugt (bis 1. Dez. 2026 gab es zwei Ausgaben; seit 2. Dez. 2026 nur noch eine, siehe Changelog).

## Dateien im Repo

| Pfad | Zweck |
| --- | --- |
| `index.html` | Shell: Topbar mit Ausgabe-Tabs und Hell/Dunkel-Schalter, Haupt-Container; setzt das Theme vor dem ersten Rendern (Standard Hell, Wahl in `localStorage` unter `md-theme`) |
| `style.css` | Gesamtes Layout: Magazin-Titelseite, haftendes Rubrikenband, Karten, Wochenvorschau-Kalender mit Gold-Shine, Deep-Dive-Titelseite, Reader, Sonntags-Wochenrückblick |
| `app.js` | Rendering aller Ausgaben aus JSON, Routing über `?e=<id>`, Rubrikenband, Wochenvorschau, Sonntags-Wochenrückblick mit Beleg-Sprüngen (`?e=<id>&to=<ziel>`), Deep Dive und Original-Reader, Hinweis «Neue Ausgabe verfügbar», Installieren-Knopf, Breaking-Band, Icon-Badge («Badge aktivieren»-Knopf) |
| `sw.js` | Service Worker (siehe unten) |
| `manifest.json` | Web-App-Manifest (Name, Icons inkl. maskable, `display: standalone`, `lang: de-CH`) |
| `breaking.json` | Breaking-News-Meldungen (von `tools/publish_breaking.py` geschrieben, [10-breaking-und-badge.md](10-breaking-und-badge.md)); `assets/breaking/` enthält deren Bilder |
| `index.json` | Liste der veröffentlichten Ausgaben (von `publish.py` generiert, nicht von Hand ändern) |
| `editions/<id>.json` | Eine Ausgabe (Schema: [02-ausgabe-schema.md](02-ausgabe-schema.md)) |
| `assets/<id>/` | Bilder, PDF-Seiten und Original-Dateien einer Ausgabe (unveränderlich pro Ausgabe) |
| `icons/` | App-Icons (siehe unten) |
| `tools/` | Werkzeuge ([07-werkzeuge.md](07-werkzeuge.md)) |
| `docs/` | Diese Dokumentation |
| `.nojekyll` | Verhindert die Jekyll-Verarbeitung durch GitHub Pages |
| `.gitignore` | Ignoriert `__pycache__/` |

## Service Worker und Cache-Versionierung

Aktuelle Cache-Version der App-Shell: **`md-shell-v17`** (Daten-Cache `md-data-v1`, Meta-Cache `md-meta` für den Gesehen-Stand des Badges).

- **App-Shell** (`./`, `index.html`, `style.css`, `app.js`, `manifest.json`, Icons): wird beim Installieren vorab gecacht und danach **network-first** ausgeliefert (ein Push neuer Dateien erscheint also nach dem nächsten Laden), der Cache dient als Offline-Fallback.
- **`index.json`, `breaking.json` und `editions/*.json`:** network-first mit Umgehung des HTTP-Caches, Cache-Fallback offline.
- **`assets/*` und `icons/*`:** cache-first (Bilder sind pro Ausgabe unveränderlich).
- **Regel:** Ändert sich die Liste der Shell-Dateien (`SHELL_FILES` in `sw.js`) oder muss ein veralteter Cache sicher ersetzt werden, die Version `md-shell-vN` in `sw.js` erhöhen. Alte Caches mit anderem Namen löscht der Service Worker beim Aktivieren selbst.
- **Doku-Pflicht:** Wird die Version erhöht, diese Zahl hier und im Changelog nachführen; `tools/check_docs.py` meldet sonst eine Abweichung.
- Der Service Worker beantwortet zusätzlich den Periodic Background Sync `md-check` (Badge/lokale Benachrichtigung bei Neuem) und Klicks auf diese Benachrichtigung ([10-breaking-und-badge.md](10-breaking-und-badge.md)).
- Offene Apps zeigen «Neue Ausgabe verfügbar», sobald der Index eine neuere Ausgabe nennt.
- **Aktualisieren während des Lesens:** Offene Apps holen `index.json` und `breaking.json` alle 3 Minuten und beim Zurückkehren in den Vordergrund. Dieser Hintergrund-Abruf darf die Ausgabe nicht neu zeichnen und die Scrollposition nicht zurücksetzen. Nur geänderte Teile werden ausgetauscht (Breaking-Band und roter Streifen nur bei neuer oder entfallener Meldung, dabei bleibt derselbe Text unter dem Finger; Ausgabe-Tabs nur bei geändertem Index). Die Ausgabentabs liegen in der wegscrollenden Topbar; ein `scrollIntoView` auf einem Tab würde die Seite an den Anfang ziehen und ist deshalb unzulässig (nur horizontales Verschieben des Tab-Bandes).
- **Scrollposition merken:** Die Position der offenen Ausgabe liegt in `sessionStorage` (`md-scroll`). Nach einem Neuladen oder einem Wiederanlauf der installierten App (häufig auf dem iPhone) stellt die App sie wieder her, **ausser** es gibt ungesehenen Inhalt (derselbe Gesehen-Stand wie beim Badge, `md-seen`): eine ungesehene, noch gültige Breaking-Meldung hat Vorrang und öffnet die neueste Ausgabe direkt am Breaking-Band unter der Titelseite; sonst öffnet eine ungesehene neue Ausgabe bei der Titelseite. Das gilt beim ersten Öffnen und nach mindestens 30 Sekunden im Hintergrund (`visibilitychange` / `pageshow`). Ein kurzer App-Wechsel oder ein Hintergrund-Abruf während des Lesens springt nicht; dort bleiben nur der rote Streifen und der Hinweis «Neue Ausgabe verfügbar». Ein bewusster Wechsel der Ausgabe beginnt oben.
- **Service-Worker-Update:** Eine neue Shell aktiviert sich nicht mitten im Lesen und löst kein automatisches Neuladen aus. Beim ersten Installieren übernimmt der Worker sofort. Ein Update wartet: kommt der Leser am Anfang der Seite neu in die App, wird es einmalig übernommen; liest er gerade, erscheint ein kleiner Hinweis «Neue Version bereit» (Antippen lädt die neue Version).

## Icons

`icons/icon.svg` und `icons/icon-maskable.svg` sind die Vorlagen; `tools/make_icons.py` rastert daraus PNGs (192 und 512 px, normal und maskable, Apple-Touch-Icon 180 px, Favicon 32 px). Gestaltung: Monogramm «MD» in Libre Baskerville Bold, Papierweiss (#F7F5F0) auf Tintenschwarz (#1A1A1A), mit goldenen Linien (#D4AF37) wie ein Zeitungs-Kopf, passend zum Gold-Shine der Wochenvorschau. Die Icons sind **randlos quadratisch ohne eigene Rundung**: Die Form (abgerundet, Kreis) bestimmt das Betriebssystem des Geräts. Maskable-Varianten halten das Zeichen in der zentralen 80-%-Sicherheitszone. Auf dem iPhone bleibt ein altes Icon oft haften; zum Aktualisieren die App vom Home-Bildschirm entfernen und neu hinzufügen (Safari: Teilen → «Zum Home-Bildschirm»).

## Ausgaben-Index, Aufbewahrung, Vorschauen

- **Rollierendes Fenster:** 7 Kalendertage (Zürcher Datum, heute eingeschlossen). `publish.py` löscht ältere Ausgaben samt Bildern, mindestens die 2 neuesten bleiben. Der Git-Verlauf behält gelöschte Ausgaben, der Arbeitsbaum nicht (ca. 1 MB pro Ausgabe mit Bildern).
- **`index.json`:** `schema`, `updated`, `editions[]` mit `id`, `date`, `slot`, `label`, `published`, `count`, `lead` (Titel der Titelgeschichte), `week` (Wochenspanne; am Sonntag die Spanne des Wochenrückblicks, dazu `week_review: true`). Wird bei jedem Veröffentlichen aus `editions/*.json` neu aufgebaut.
- **Unlisted Vorschauen:** `"unlisted": true` und `"slot": "vorschau"` (ID `<datum>-vorschau`). Erreichbar über `?e=<id>`, **nicht** im Index, ändern weder den Wochenkalender noch `sent.jsonl` noch den Kandidatenpool, werden nach 7 Tagen entfernt. Zweck: neue Darstellung oder neue Rubrik dem Owner zeigen, ohne die Tagesausgabe zu verändern. Das Datum muss in einer Woche mit vorhandenem Wochenkalender liegen (Mittwoch bis Sonntag; ein Montag braucht eine neue `week_ahead`).
- Direktlink auf eine Ausgabe: `<App-URL>?e=<id>`.

## Bilder und Assets

- Pro Karte wird ein Bild aufgelöst (Reihenfolge, Kandidaten-Felder und Mindestbreite 200 px: [02-ausgabe-schema.md](02-ausgabe-schema.md), «Bilder»). Fehlt jedes Bild, zeichnet die App einen rubrikfarbenen Platzhalter mit `@handle`.
- Der Deep Dive braucht **immer** ein echtes Titelbild ([06-deep-dive.md](06-deep-dive.md)).
- PDF-Originale werden als `original.pdf` plus Seitenbilder `dd-page-N.jpg` abgelegt, Artikelbilder als `dd-orig-N`.
- Bilder liegen im Daten-Cache des Service Workers (Offline-Lesen); die geöffnete Ausgabe cacht ihre Bilder vorab.

## Betrieb und Hinweise


- Zeitfenster: 7 Kalendertage rollierend (bei einer Ausgabe pro Tag also bis zu 7 Ausgaben). Jede Ausgabe trägt die Wochenvorschau der laufenden Woche am Ende. Git-Verlauf behält gelöschte Ausgaben, die Dateien im Arbeitsbaum nicht; das Repo bleibt klein (ca. 1 MB pro Ausgabe mit Bildern).
- Die App holt `index.json` und Ausgaben immer frisch (network-first im Service Worker), Bilder liegen im Cache für Offline-Lesen. Ein neuer Push ist nach ca. 1 Minute sichtbar; offene Apps zeigen «Neue Ausgabe verfügbar», ohne die Leseposition zu verlieren. Beim Öffnen oder nach einer längeren Pause landet die App bei ungesehenem Inhalt auf der neuen Ausgabe bzw. dem Breaking-Band. Eine neue App-Shell erscheint nach dem nächsten Öffnen oder über den Hinweis «Neue Version bereit».
- App-Code ändern (`index.html`, `style.css`, `app.js`, `sw.js`): direkt im Checkout, dann `git add -A && git commit -m … && git push`. Bei Änderungen an der Shell-Datei-Liste in `sw.js` die Cache-Version (`md-shell-vN`) erhöhen.
- Das Repo ist öffentlich: nur Inhalte veröffentlichen, die öffentlich sein dürfen (keine Zugangsdaten, keine privaten Notizen).
- Dedupe (`sent.jsonl`/`state.json`) und Black-Swan-Alarm sind unverändert und gehören nicht in die App.


## Auslieferung an den Owner

Die Chat-Nachricht der Routine besteht aus 1–2 Zeilen Zusammenfassung plus Direktlink `<App-URL>?e=<id>`. Die Canvas-Seite aus der Anfangszeit (Hell/Dunkel-Schalter, `data-grok-keep-colors`-Eigenheiten der Canvas-Laufzeit) ist nicht mehr Teil der täglichen Auslieferung; ihr Seitenaufbau lebt in [kartenformat.md](kartenformat.md) weiter, weil die App ihn übernommen hat.
