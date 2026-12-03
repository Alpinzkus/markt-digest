# 10. Breaking News und App-Icon-Badge

Stand: 2. Dez. 2026. Zwei Ergänzungen, die zusammengehören: eine **Breaking-News-Kurzmeldung** (Black-Swan-Ereignis) erscheint sofort in der App, ohne die nächste Tagesausgabe um 07:00 abzuwarten, und das **App-Icon** bekommt, wo das technisch möglich ist, eine «1», wenn etwas Neues veröffentlicht wurde.

## 1. Breaking News

### Darstellung

- Ein rotes Band **direkt unter der Titelseite, vor «In diesem Heft»**, nur über der **neuesten** Ausgabe (ältere Ausgaben im Tab-Band zeigen es nicht).
- Zusätzlich ein schmaler roter Streifen ganz oben auf der Titelseite («Breaking News · Titel ↓»); ein Tipp darauf springt zum Band. So ist die Meldung sofort sichtbar, obwohl die Titelseite den ganzen Bildschirm füllt.
- Inhalt des Bands: Pille «Breaking News» (pulsierender Punkt, bei «Bewegung reduzieren» ohne Animation), Zeitstempel in Zürcher Zeit («Mi., 2. Dez., 17:15 Uhr (Zürich)»), Überschrift, **Was passiert ist**, **«Warum wichtig:»**, Knopf «Quelle: <Seite> ↗», optional ein Bild mit Bildunterschrift. Hell und Dunkel, mobil und Desktop; auf Desktop steht ein Bild neben dem Text.
- Mehrere aktive Meldungen stehen untereinander (neueste zuerst, höchstens 3 sichtbar).

### Sichtbarkeitsdauer

- Eine Meldung ist sichtbar von `published` bis `expires`. Standard **24 Stunden** nach `published`, höchstens **48 Stunden** (`--hours`).
- Sie bleibt dabei über der neuesten Ausgabe stehen, auch über der Tagesausgabe um 07:00, falls sie dann noch nicht abgelaufen ist (ein Alarm von 23:00 ist um 07:00 noch sichtbar).
- Danach verschwindet das Band. Abgelaufene Meldungen bleiben noch 7 Tage in `breaking.json` (Nachvollziehbarkeit) und werden dann samt Bild von `publish_breaking.py` und `publish.py` entfernt.
- **Die Tagesausgabe darf die Meldung regulär aufnehmen** (als Karte in der passenden Rubrik, mit Einordnung). Das ist freiwillig; die Tagesroutine muss nichts tun, und es gibt kein Quittieren, das das Band ausblendet. Ein Black-Swan-Ereignis, das in der Tagesausgabe ausführlich steht, verschwindet nach spätestens 24–48 Stunden von selbst aus dem Band.

### Datei `breaking.json` (Repo-Root)

```json
{
  "schema": 1,
  "updated": "2026-12-02T17:15:03+01:00",
  "items": [
    {
      "id": "2026-12-02-1715-kurzer-slug",
      "published": "2026-12-02T17:15:03+01:00",
      "expires": "2026-12-03T17:15:03+01:00",
      "headline": "…",
      "what": "…",
      "why": "…",
      "source": { "title": "…", "url": "https://…", "site": "X" },
      "image": { "src": "assets/breaking/<id>.png", "alt": "…", "caption": "…", "source": "x" },
      "test": false
    }
  ]
}
```

| Feld | Pflicht | Regel |
| --- | --- | --- |
| `id` | ja (automatisch) | `<JJJJ-MM-TT-HHMM>-<slug>`, eindeutig |
| `published` | ja | ISO-Zeit **mit Zeitzone**; Standard: jetzt (Zürich) |
| `expires` | ja (automatisch) | `published` + `--hours` (Standard 24, höchstens 48) |
| `headline` | ja | 8–120 Zeichen; sachlich, keine emotionale Schlagzeile (Regeln: [03-inhaltsregeln.md](03-inhaltsregeln.md)) |
| `what` | ja | 20–400 Zeichen: was passiert ist, mit den harten Fakten |
| `why` | ja | 10–220 Zeichen: **eine** Zeile «Warum wichtig» |
| `source` | ja | `url` (http/https), `title`, `site` (Standard: Host der URL); Link zum Quell-Post |
| `image` | nein | `src` (vom Skript abgelegt unter `assets/breaking/`), `alt` Pflicht, `caption`, `source`; schlägt das Laden fehl, wird nur gewarnt und das Bild weggelassen |
| `test` | nein | `true` = nur mit `?test=1` sichtbar (für Tests) |

### Veröffentlichen: `tools/publish_breaking.py`

```
python3 tools/publish_breaking.py --headline "…" --what "…" --why "…" \
    --source-url https://x.com/<konto>/status/<id> [--source-title "…"] [--source-site X] \
    [--image-url https://…bild.jpg --image-alt "…" [--image-caption "…"]] \
    [--published <ISO-Zeit>] [--hours 24]
python3 tools/publish_breaking.py --entry meldung.json    # dieselben Felder als JSON-Objekt (headline, what, why, source, image, published, hours, id, test)
python3 tools/publish_breaking.py --list                  # Meldungen anzeigen
python3 tools/publish_breaking.py --remove <id>           # Meldung (und Bild) entfernen
```

Zusätze: `--check` (nur validieren), `--no-push` (kein Git), `--test` (Testmeldung).

Das Skript validiert (Längen, URL, Zeitzone, höchstens 48 Stunden), **dedupliziert** (gleiche ID oder gleiche normalisierte Quell-URL: «SKIPPED duplicate», Exit-Code 0), lädt ein optionales Bild, schreibt `breaking.json`, committet mit «Breaking(...)», macht `git pull --rebase --autostash` und pusht (ohne Force, ein Wiederholungsversuch). GitHub Pages braucht danach in der Regel ein bis zwei Minuten; offene Apps holen `breaking.json` alle 3 Minuten, geschlossene beim nächsten Öffnen. Warnung, wenn mehr als 3 echte Meldungen aktiv sind.

**Test:** Mit `--test` veröffentlichte Meldungen liegen öffentlich im Repo, werden aber nur mit `?test=1` an der App-Adresse gezeigt (mit «Test»-Markierung), lösen kein Badge aus und werden anschliessend mit `--remove <id>` entfernt.

### Wiring in die Black-Swan-Routine

Der gespeicherte Prompt der Routine «Black-Swan-Alarm» verlangt bei einem bestätigten Alarm zuerst `publish_breaking.py` (Meldung erscheint sofort in der App), dann die Zustellung im Chat (mit Angabe, ob die Breaking News veröffentlicht wurde). Dedupe bleibt `alerts.jsonl`; `publish_breaking.py` dedupliziert zusätzlich über die Quell-URL. Wortlaut: [routines/black-swan-alarm.md](routines/black-swan-alarm.md).

## 2. App-Icon-Badge «1»

### Was die App tut

Die App merkt sich, was der Leser zuletzt gesehen hat («seen»: neueste Ausgabe und sichtbare Meldungen; `localStorage` `md-seen` und Cache `md-meta`). **Ungelesen** heisst: es gibt eine neuere Ausgabe oder eine aktive Breaking-Meldung, die nicht gesehen wurde. Der Erststart gilt nie als ungelesen.

- Geht die App in den Hintergrund und ist etwas ungelesen, setzt sie `navigator.setAppBadge(1)`; beim Öffnen (und sobald die neueste Ausgabe samt Meldungen gesehen ist) `clearAppBadge()`.
- Während die App offen ist, prüft sie alle 3 Minuten und beim Zurückkehren in den Vordergrund, ob Neues da ist (Hinweis «Neue Ausgabe verfügbar» wie bisher; Breaking erscheint ohne Neuladen). Dieser Abruf darf die Leseposition nicht zurücksetzen und die Ausgabe nicht neu zeichnen: das Breaking-Band und der rote Streifen werden nur eingesetzt, wenn sich die sichtbaren Meldungen wirklich geändert haben, und halten den bereits sichtbaren Text fest. Beim Öffnen und nach mindestens 30 Sekunden im Hintergrund springt die App zu ungesehenem Inhalt (Breaking-Band hat Vorrang vor einer neuen Ausgabe, Landepunkt auf der neuesten Ausgabe); der Inhalt gilt danach als gesehen. Ein kurzer App-Wechsel oder der Abruf während des Lesens springt nicht.
- Ein Knopf «Badge aktivieren» (nur in der installierten App und solange die Benachrichtigungs-Erlaubnis noch offen ist) fragt die Benachrichtigungs-Erlaubnis an. Er ist nötig, weil iOS Badges nur nach dieser Erlaubnis zeigt. Nach Erlaubnis meldet die App zusätzlich einen Periodic Background Sync (`md-check`, mindestens alle 6 Stunden) beim Service Worker an.
- Der Service Worker (`mdCheck()` in `sw.js`) vergleicht im Hintergrund `index.json` und `breaking.json` mit dem «seen»-Stand, setzt wo möglich das Badge und zeigt bei erteilter Erlaubnis eine lautlose lokale Benachrichtigung (ein Tipp öffnet die App).

### Was auf welchem Gerät tatsächlich funktioniert

| Gerät | Ergebnis |
| --- | --- |
| **iPhone/iPad (iOS/iPadOS ≥ 16.4), App zum Home-Bildschirm hinzugefügt** | Badging API vorhanden, aber **nur nach Benachrichtigungs-Erlaubnis** (Knopf «Badge aktivieren», Antippen nötig). Die «1» kommt, wenn die App den Hintergrund betritt, solange sie noch läuft, und verschwindet beim Öffnen. **Ohne Web Push wird das Icon nicht aktualisiert, während die App geschlossen ist.** Safari kennt keinen Periodic Background Sync. Heisst: eine Meldung um 03:00 erzeugt auf einem iPhone **keine** «1», bis ein Push-Server existiert (Abschnitt 3). In Safari-Tabs (nicht installiert) gibt es kein Badge. |
| **Android (Chrome), installierte PWA** | Chrome unterstützt `setAppBadge` auf Android nicht (nur ein Punkt, wenn eine Benachrichtigung aussteht). Der Periodic Background Sync läuft nur bei installierten Apps mit genügend Nutzung und mit unzuverlässigem Zeitpunkt (Stunden); bei erteilter Erlaubnis zeigt er eine lautlose Benachrichtigung, und das Icon erhält den Punkt. Eine zuverlässige «1» ist nicht möglich. |
| **Desktop Chrome/Edge (installiert)** | `setAppBadge` funktioniert, auch aus dem Service Worker im periodischen Sync. |
| **Safari/Firefox im Browser** | kein Badge. |

Alles ist ohne eigenen Server gebaut und ohne personenbezogene Daten im Repo: Der «seen»-Stand liegt nur lokal auf dem Gerät.

## 3. Push-Optionen (nicht gebaut)

Für ein echtes «1» bei geschlossener App braucht es **Web Push** (iOS ≥ 16.4 für Home-Bildschirm-Apps, Android, Desktop): ein Server sendet eine Push-Nachricht an die Push-Adresse (Subscription) des Geräts, der Service Worker setzt das Badge und zeigt die Meldung. Ein reiner statischer Host kann das nicht.

| Option | Aufbau | Aufwand | Haken |
| --- | --- | --- | --- |
| **A. Push direkt vom Betriebsrechner** (empfohlen) | VAPID-Schlüsselpaar und Subscription **nur privat** auf dem Betriebsrechner; die App bekommt nur den **öffentlichen** VAPID-Schlüssel. Knopf «Benachrichtigungen» erzeugt die Subscription; der Owner kopiert sie einmalig an den Bot. `publish_breaking.py` und die Tagesroutine senden nach dem Publizieren per `pywebpush` einen Push (Titel, 1 Zeile, Badge-Zähler). | ca. 2–4 Stunden plus Test auf dem iPhone | `pywebpush` installieren; neue Subscription nach Neuinstallation der App; Subscription ist eine Adresse, sie darf **nicht** ins öffentliche Repo |
| **B. GitHub Actions** | VAPID-Privatschlüssel und Subscription als verschlüsselte Repo-Secrets; ein Workflow sendet bei einem Push auf `breaking.json` bzw. `index.json`. | ca. 0,5 Tag | Secrets müssen von Hand gepflegt werden; Latenz durch den Workflow-Start; mehr bewegliche Teile |
| **C. Externer Dienst** (ntfy, Pushover, Telegram, Cloudflare Worker + KV) | Eigene App oder Konto des Dienstes; Benachrichtigung dort statt am Markt-Digest-Icon. | 1–2 Stunden | neues Konto/neue App, eigenes Icon, **kein** Badge am Markt-Digest-Icon |

Entscheidung offen beim Owner: Option A braucht keine neuen Konten, aber die Subscription des Geräts muss einmal in eine private Datei gelangen. Bis dahin gilt das Verhalten aus Abschnitt 2.

## 4. Technische Einzelheiten

- `sw.js`: `breaking.json` wie `index.json` network-first (kein HTTP-Cache); neuer Cache `md-meta` (Seen-Stand) wird beim Aktivieren **nicht** gelöscht; Handler `periodicsync` (Tag `md-check`) und `notificationclick`. Eine neue Shell (`md-shell-v14`) aktiviert sich nicht mitten im Lesen: Erstinstallation sofort, Updates über den Hinweis «Neue Version bereit» oder beim nächsten Öffnen oben auf der Seite (`postMessage` `md-skip-waiting`).
- `app.js`: Rendering des Bands in `renderBreaking()` (nur bei geändertem Inhalt, Scrollausgleich), Filter `breakingActive()` (nicht abgelaufen, nicht in der Zukunft, Testmeldungen nur mit `?test=1`, höchstens 3), Seen-/Badge-Logik, 3-Minuten-Poll ohne Neuzeichnen der Ausgabe, gemerkte Scrollposition (`md-scroll`), Öffnen/längere Pause bei Ungesehenem am Band oder auf der neuen Titelseite.
- `style.css`: Variable `--brk` (hell `#B3141F`, dunkel `#FF7B72`), Klassen `.bk-*`.
