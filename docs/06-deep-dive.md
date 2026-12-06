# 6. Wochenend-Deep-Dive

Samstag und Sonntag zeigt der Digest je **eine grosse Analyse** («Goldnugget», Vorbild: Deep-Dive-Reports wie Myrmikan Research, lange Videos, X-Artikel von Marktkommentatoren) als **Titelseite** und als **erste Rubrik** (vor Makro). Die tägliche Nachrichtenauswahl bleibt darunter unverändert; `cover_lines` zeigen weiterhin andere Meldungen.

## Ablauf in Kurzform

1. **Werktags sammeln:** Bei jeder Ausgabe jedes geeignete lange Original in den Pool legen (`deepdive_pool.py add`), dazu einmal täglich die Deep-Dive-Quellen prüfen ([04-quellen.md](04-quellen.md)).
2. **Am Wochenende wählen:** `deepdive_pool.py pick`: bester offener Kandidat für den Samstag, bester mit **anderer Quelle und anderem Thema** für den Sonntag.
3. **Ausarbeiten:** Kurzfassung (Deutsch, 2–3 Sätze), Original (Artikel-Reader, PDF-Seiten oder Video), Titelbild, Kennzahlen, Impact-Zeile, Interessenkonflikt-Hinweis.
4. **Veröffentlichen:** `publish.py` validiert, kopiert das Original, markiert den Pool-Eintrag als `verwendet` und trägt die URL in `sent.jsonl` ein.

## Auswahl («Goldnugget»)

Langes Original (Report, echter X-Artikel, Video über 20 Min.) mit eigener These, belegt mit Daten, relevant für Langfristanleger. Von X nur echte X-Artikel (`x.com/i/article` bzw. ein Status mit Artikel-Inhalt, `source_type` `x-article`); `publish.py` lehnt eine X-URL ab, die nicht als `x-article` erfasst ist. Nie gewöhnliche Posts oder Threads. Samstag und Sonntag nehmen verschiedene Quellen und Themen. Ein Kobeissi-Letter-Deep-Dive höchstens einmal pro Wochenende; der andere Tag eine andere freigegebene Quelle (Kobeissi Letter bleibt zugelassen). Interessenkonflikte werden genannt (z. B. Myrmikan führt einen Goldfonds, Kobeissi und Real Vision haben bezahlte Abos). Nur Fakten und Zahlen aus der Quelle; nie eine ungelesene Quelle hoch bewerten, nie eine erfundene Grafik. Original und Kurzfassung: Kurzfassung deutsch, Original in der Originalsprache.

## Kandidatenpool, Scoring und Ranking


Kandidaten liegen dauerhaft in `<Bot-Verzeichnis>/deepdive/pool.json` (nicht im öffentlichen App-Repo, wie `sent.jsonl`). Werkzeug: `python3 tools/deepdive_pool.py` im Repo-Checkout.

**Werktags (bei jeder Ausgabe):** Beim Lesen der üblichen Quellen jedes lange, geeignete Original (eigene These, Daten, Langfrist-Relevanz) mit `add` in den Pool legen — nicht erst am Wochenende suchen. Zusätzlich einmal täglich die Deep-Dive-Quellen in [04-quellen.md](04-quellen.md) prüfen: neue X-Artikel von @awilkinson, @KobeissiLetter, @RaoulGMI und @RayDalio (nur echte X-Artikel, Suche `url:"x.com/i/article"`); RSS von Apricitas, Pettis-Substack und EZB-Blog (beim EZB-Blog nur substanzielle Beiträge); Howard-Marks-Memos über den Oaktree-Podcast-RSS bzw. die Memo-Seite und das freie PDF; GMO-Quartalsbrief und Myrmikan-PDF per Datums- bzw. Quartalsprobe; neue Andrei-Jikh-Videos über ca. 20 Min. `add` verhindert doppelte URLs (Pool und `sent.jsonl`). Pflichtfelder: URL, stabile `source`-Id (z. B. `awilkinson`), Typ (`x_article`/`pdf`/`video`/`web`), Titel, Autor, Datum der Quelle, Themen-Slug, kurze deutsche These, sechs Noten 1–10, Interessenkonflikt, ob ein Titelbild vorhanden ist.

Die sechs Noten (gleich gewichtet, Mittelwert = Qualität): Originalität der These, Datentiefe, Relevanz für Langfristanleger, Glaubwürdigkeit der Quelle, Beständigkeit (wie langsam die These veraltet), Länge und Substanz. Nie eine erfundene Grafik oder eine ungelesene Quelle hoch bewerten.

**Ranking:** `rank_score = Qualität × Frische`. Die Frische fällt mit dem Alter, aber sanft und abhängig von der Beständigkeit: `Halbwertszeit = 8 + 6 × Beständigkeit` Tage (also ca. 20 Tage bei Note 2, 56 Tage bei Note 8), mit einem Boden von 0,60 bis zur Härtegrenze. Deshalb kann ein älteres, stärkeres Stück (z. B. Rang 3 der Vorwoche, unbenutzt) ein frisches, schwächeres (Rang 2 dieser Woche) schlagen. Nachrichtengetriebene Stücke mit tiefer Beständigkeit fallen schneller.

**Härtegrenze:** Offen nur bis rund 6 Wochen (`42` Tage) nach dem Datum der Quelle; älter oder mit von Ereignissen überholter These (`--overtaken`) wird `abgelaufen`. `expire` und `pick` führen das selbst aus. Status: `offen`, `verwendet`, `verworfen`, `abgelaufen`.

**Wochenende:** `python3 tools/deepdive_pool.py pick` (optional `--date YYYY-MM-DD`) liefert den besten offenen Kandidaten für den Samstag und den besten mit **anderer Quelle und anderem Thema** für den Sonntag. Diese beiden ausarbeiten (Kurzfassung, Original, Titelbild) und veröffentlichen. Unlisted Vorschauen zählen nicht als verwendet — der Kandidat bleibt offen.

**Nach dem Veröffentlichen:** `publish.py` ruft bei einer echten Ausgabe (nicht bei Vorschauen) `mark_used` auf. Manuell: `python3 tools/deepdive_pool.py mark-used <url> --edition <id>`. Verwerfen: `reject <id> --reason "…"`.


**Formel (aus `tools/deepdive_pool.py`):**

```
Qualität     = Mittelwert der 6 Noten (1–10)
Halbwertszeit = 8 + 6 × Beständigkeit            (Tage)
Frische      = 0,60 + 0,40 × 2^(−Alter / Halbwertszeit)     (Alter = Tage seit dem Quellendatum, gerechnet bis zum Samstag)
rank_score   = Qualität × Frische
```

Beispiele: Beständigkeit 2 → Halbwertszeit 20 Tage, 5 → 38, 8 → 56. Die Frische fällt nie unter 0,60 (Boden), bis die Härtegrenze greift (42 Tage = 6 Wochen nach Quellendatum oder mit `--overtaken` markiert → `abgelaufen`).

**Wochenübergreifende Logik:** Nicht gezeigte Kandidaten bleiben `offen` und treten am nächsten Wochenende wieder gegen die neuen an. Dadurch kann ein starkes Stück der Vorwoche (z. B. Rang 3, unbenutzt) ein schwächeres frisches (Rang 2 dieser Woche) schlagen. Nachrichtengetriebene Stücke mit tiefer Beständigkeit fallen schneller, zeitlose langsam. Status: `offen`, `verwendet`, `verworfen`, `abgelaufen`. Unlisted Vorschauen zählen nicht als verwendet.

Pool-Datei: `<Bot-Verzeichnis>/deepdive/pool.json` (Betriebsrechner, nicht im Repo). Pflichtfelder je Kandidat: URL, `source`-Id, Typ, Titel, Autor, Quellendatum, Themen-Slug, deutsche These, sechs Noten, Interessenkonflikt, Bildvorhandensein.

## Schema `deep_dive`, Titelbild, Original

### Feld- und Regelreferenz (`deep_dive`, Pflicht Samstag und Sonntag)

Ausgaben mit Zürcher Datum Samstag oder Sonntag brauchen das Objekt `deep_dive` (sonst `INVALID EDITION`); an anderen Tagen ist es optional. In der App ist der Deep Dive die Titelgeschichte (Kicker «Samstags-/Sonntags-Deep-Dive», `cover_lines` bleiben für die anderen Meldungen) und die erste Rubrik vor Makro (goldener Chip im Rubrikenband). `lead` bleibt Pflicht (wichtigste Nachrichtenmeldung), darf in `cover_lines` stehen.

**Prinzip (seit v2):** Der Deep Dive zeigt nur eine **kurze Kurzfassung** (`summary`, 2–3 Sätze, max. 700 Zeichen) plus Einschätzung und Kennzahlen. Das **Original wird in der App gezeigt** (`original`, Pflicht): Artikel im Reader (Vollbild, «Original lesen»), PDF als Seitenbilder mit Seitenzähler und Link zur PDF-Datei, Video als eingebetteter Player mit Transkript. Autor, Datum und Link zum Original stehen oben und unten im Reader. Fällt Einbettung aus, bleibt der Link zum Original.

**Auswahl («Goldnugget»):** langes Original (Report, X-Artikel, Video über 20 Min.) mit eigener These, belegt mit Daten, relevant für Langfristanleger. Nicht jedes Wochenende neu suchen: Kandidaten werden **werktags in den Pool** gelegt und **am Wochenende gerankt** (siehe «Deep-Dive-Pool»). Ein unbenutztes starkes Stück der Vorwoche kann ein schwächeres neues schlagen. Samstag und Sonntag nehmen verschiedene Quellen und Themen. Ein Kobeissi-Letter-Deep-Dive höchstens einmal pro Wochenende; der andere Tag eine andere freigegebene Quelle (Kobeissi Letter bleibt zugelassen). Quellen siehe [04-quellen.md](04-quellen.md) (Deep Dive). Keine Wiederholung: URL (X-Status-ID, YouTube-ID, sonst Host+Pfad) wird gegen den Pool, `sent.jsonl` und veröffentlichte (nicht-unlisted) Ausgaben geprüft; unlisted Vorschauen zählen nicht als verwendet; `publish.py` trägt sie nach dem Veröffentlichen in `sent.jsonl` ein und markiert den Pool-Eintrag als `verwendet`. Nur Fakten und Zahlen aus der Quelle (Kurzfassung deutsch, Original in Originalsprache).

```json
"deep_dive": {
  "headline": "deutsche Titelzeile (max. 120)", "original_title": "Originaltitel",
  "teaser": "1–2 Sätze für die Titelseite (max. 280)",
  "summary": "Kurzfassung auf Deutsch: 2–3 Sätze (120–700 Zeichen)",
  "author": "Name", "source_name": "Herausgeber/Kanal", "source_type": "video | pdf | article | x-article",
  "url": "https://… (Original)", "source_date": "2026-11-30",
  "length": { "kind": "read | watch", "minutes": 11, "detail": "optional, z. B. 4 Seiten" },
  "image": { "url": "…", "alt": "Pflicht", "caption": "…", "source": "article_cover", "treatment": "backdrop (optional, für Charts/PDF-Seiten)" },
  "og_url": "optional, z. B. verwandter Artikel als letzte Bildwahl", "image_fallbacks": [],
  "key_numbers": [ {"value":"-99 %","label":"…"} ],
  "impact": [ {"stance":"Bearish","asset":"…","horizon":"langfristig"} ],
  "note": "optional: Interessenkonflikt (Fonds, Abo)",
  "original": { … siehe unten … }
}
```

**Titelbild (Pflicht):** Jeder Deep Dive braucht ein Hero-Bild für die Titelseite. `publish.py` lehnt eine Ausgabe ohne auflösbares Bild ab (`INVALID EDITION`). Das typografische Gold-Cover in der App ist nur ein Notfall, falls ein bereits veröffentlichtes Bild nicht lädt.

Reihenfolge, wenn die Quelle selbst kein Cover hat (erster Treffer gilt; nie eine erfundene oder selbst gezeichnete Grafik):
1. Eine Grafik oder ein Chart aus dem Artikel (`image` oder ein `img`-Block in `original.blocks`; das Skript nimmt ihn automatisch, wenn kein `image` gesetzt ist).
2. Bei PDFs die erste Seite (automatisch, wenn kein `image` gesetzt ist) oder besser eine wichtige Chart-Seite als `image` mit `treatment: "backdrop"`.
3. Das Videovorschaubild (bei YouTube-URLs holt das Skript es selbst).
4. Ein themenverwandtes Bild aus einem Post des Autors oder der Quelle.
5. Ein reales Foto von einer seriösen, thematisch verwandten Seite (`og_url` / `og:image` dieses Artikels).

**`original` je Typ** (`source_type` → `original.type`: `x-article`/`article` → `article`, `pdf` → `pdf`, `video` → `video`):
- `article`: `{"type":"article","lang":"en","blocks":[{"t":"h","level":2,"text":".."},{"t":"p","text":".."},{"t":"quote","text":".."},{"t":"ul","items":[..]},{"t":"img","url":"https://…","alt":"..","caption":".."}]}`. Der **vollständige** Text (mind. 1500 Zeichen, sonst `INVALID`). Bilder werden beim Veröffentlichen nach `assets/<id>/dd-orig-N` kopiert (Ausfall eines Bildes lässt nur dieses weg).
  - X-Artikel: Ergebnis von `get_posts_by_id` (post.fields `article`; expansions `article.cover_media,article.media_entities`; media.fields `url,type,media_key`) in eine Datei schreiben, dann `python3 tools/original_from_x.py <datei> > original.json`. X liefert nur Klartext: Überschriften werden per Grossschreibung erkannt, Listen aus kurzen Zeilen, Bilder als Galerie am Ende. Überschriften vor dem Veröffentlichen kurz prüfen.
  - Web-Artikel: `python3 tools/original_from_web.py <url> --lang de > original.json` (Readability-ähnlich, BeautifulSoup). Bezahlschranke oder Skript-Seiten liefern zu wenig Text, dann andere Quelle wählen.
  - `original.json` in `deep_dive.original` einsetzen.
- `pdf`: `{"type":"pdf","lang":"en","file":"/pfad/auf/der/box.pdf"}` (max. 25 MB, max. 60 Seiten). `publish.py` kopiert die PDF nach `assets/<id>/original.pdf` und rendert Seitenbilder `dd-page-N.jpg` (1500 px breit, `pdftoppm`), weil PDF inline im iPhone-Safari/-PWA unzuverlässig ist. Die App zeigt die Seiten untereinander mit Seitenzähler («Seite 2 / 4») und Link zur PDF. Als Hero geeignet: eine Seite oder Grafik als `image` mit `treatment: "backdrop"`.
- `video`: `{"type":"video","video_id":"6CN5UBeEwrU","lang":"en","transcript":[{"t":"00:00","text":".."}]}`. Player von `youtube-nocookie.com` (lädt erst nach Tippen auf das Vorschaubild), darunter Link «Auf YouTube öffnen» und das Transkript. Ohne Transkript Warnung und Hinweis «Kein Transkript verfügbar». Vorschaubild wird bei YouTube-URLs automatisch geholt.

Vorschau ohne Listung: `"unlisted": true` und `"slot": "vorschau"` (id `<datum>-vorschau`), erreichbar über `?e=<id>`, nicht im Index, ändert weder Wochenkalender noch `sent.jsonl`, wird nach 7 Tagen entfernt. Das Datum muss in einer Woche mit vorhandenem Wochenkalender liegen (Mittwoch bis Sonntag derselben Woche; ein Montag braucht eine neue `week_ahead`).

## Darstellung in der App

Samstag und Sonntag ist der Deep Dive die Titelseite (Vollbild-Hero immer mit einem echten Bild, goldener Kicker, Titel, Vorspann, Quelle und Lesezeit) und die erste Rubrik «Deep Dive» direkt nach der Titelseite, vor Makro und Notenbanken. Das Titelbild kommt in dieser Reihenfolge: Grafik aus der Quelle, PDF-Seite, Videovorschaubild, themenverwandtes Bild des Autors oder reales Foto einer seriösen verwandten Quelle; nie eine erfundene Grafik. Das typografische Gold-Cover bleibt nur als Notfall in der App, falls das Bild nicht lädt. Die Karte ist kurz: Kopfzeile (Quellentyp, Quelle, Datum, Lese-/Laufzeit), Titel mit Originaltitel, **Kurzfassung (2–3 Sätze)**, Einschätzungs-Zeile, Kennzahlen, Quellenbox mit Link und ein goldener Button **«Original lesen»**. Der Button öffnet das Original in der App (Vollbild-Reader mit «Zurück», Zurück-Taste und Esc schliessen ihn): X-/Web-Artikel als sauberer Lesetext mit allen Bildern und Grafiken, PDFs als Seiten mit Seitenzähler, Videos als Player direkt in der Karte (Transkript darunter). Autor, Datum und Link zum Original stehen oben und unten im Reader. Goldener Akzent wie beim Shine der Wochenvorschau. Felder: siehe Schema oben.

## Beispiele und Vorschauen

Unlisted Vorschauen (`<datum>-vorschau`) zeigen einen Deep Dive, ohne die Tagesausgabe zu verändern. Das Hilfsskript zum Bauen solcher Vorschauen liegt auf dem Betriebsrechner (nicht im Repo); entscheidend ist, dass eine Vorschau dieselben Pflichtfelder erfüllt wie eine echte Ausgabe (inkl. Titelbild und Original).
