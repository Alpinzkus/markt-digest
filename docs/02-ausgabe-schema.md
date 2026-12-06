# 2. Ausgabe-Schema (schema 1)

Konsolidiert aus den Arbeitsdateien `app-publish.md` und `card-format.md`. `tools/publish.py` prüft alles hier Genannte und bricht bei Verstoss mit `INVALID EDITION: …` ab. Das Seiten- und Kartenformat steht in [kartenformat.md](kartenformat.md), die Rubrikenregeln in [03-inhaltsregeln.md](03-inhaltsregeln.md).

## Rubriken (`section`) und ihre feste Reihenfolge

Die App zeigt die Rubriken immer in dieser Reihenfolge; leere Rubriken entfallen von selbst:

0. **Deep Dive** (nur Samstag und Sonntag, goldener Chip, zuerst, vor Makro)
1. `makro`: Makro und Notenbanken
2. `geopolitik`: Geopolitik
3. `aktien`: Aktien und Earnings
4. `tech`: Tech und KI
5. `europa`: Europa (inkl. Russland)
6. `asien`: Asien (China-Schwerpunkt, dazu Indien, Japan, Südkorea, Taiwan, Südostasien)
7. `schweiz`: Schweiz
8. `vietnam`: Vietnam
9. `krypto`: Krypto und DeFi (zuletzt unter den Themen)
10. **Wochenvorschau** (`week_ahead`, Montag bis Samstag ganz am Ende, letzter Chip im Rubrikenband) bzw. am Sonntag **Wochenrückblick** (`week_review`, ganz am Ende statt der Wochenvorschau)

## Grundschema und Karten


```json
{
  "schema": 1,
  "id": "2026-12-03-morgen",
  "date": "2026-12-03",
  "slot": "morgen",
  "published": "2026-12-03T07:00:00+01:00",
  "label": "Morgenausgabe",
  "masthead": { "title": "Markt-Digest", "line": "Morgenausgabe · Donnerstag, 3. Dezember 2026, 07:00 Uhr (Zürich)" },
  "notice": { "title": "Hinweis", "text": "optional, z. B. Testlauf" },
  "lead": { "id": "stellenmarkt-gdpnow", "cover_headline": "optional, kürzere/grössere Titelzeile", "teaser": "1–2 Sätze Vorspann der Titelgeschichte" },
  "cover_lines": [
    { "item": "fed-repos", "text": "Fed-Repos: Die Liquidität wird knapper" },
    { "item": "vix", "text": "VIX im Sturzflug: minus 46 % in sechs Tagen" },
    { "item": "amazon-chip", "text": "Amazon fordert Nvidia heraus" }
  ],
  "items": [
    {
      "id": "stellenmarkt-gdpnow",
      "section": "makro",
      "headline": "…",
      "abstract": "1–2 Sätze inkl. warum es wichtig ist",
      "impact": [
        { "stance": "Bullish", "asset": "US-Zinsen", "horizon": "kurzfristig" },
        { "stance": "Bearish", "asset": "S&P 500", "horizon": "mittelfristig" }
      ],
      "handle": "LizAnnSonders",
      "byline": "Liz Ann Sonders (@LizAnnSonders) und Nick Timiraos (@NickTimiraos)",
      "sources": [ { "title": "JOLTS-Zahlen von @LizAnnSonders", "site": "X", "url": "https://x.com/…/status/…" } ],
      "image": { "url": "https://pbs.twimg.com/media/….jpg", "source": "photo", "alt": "Bildbeschreibung (Pflicht)", "caption": "Chart aus dem Post von @LizAnnSonders" },
      "image_fallbacks": [ { "url": "https://pbs.twimg.com/media/….jpg", "source": "video_preview", "alt": "…" } ],
      "og_url": "https://beispiel.ch/artikel (nur wenn der Post einen externen Link hat)",
      "image_missing_reason": "nur wenn nichts gefunden wurde: kurz warum",
      "tweets": [ { "cite": "@LizAnnSonders", "text": "voller Tweet-Text, Originalsprache" } ],
      "extra_images": [ { "file": "<Arbeitsverzeichnis>/img/…png", "alt": "…", "caption": "…" } ]
    }
  ]
}
```

Regeln (alles wird geprüft):
- `slot`: `morgen` oder `abend`; `label`: `Morgenausgabe` / `Abendausgabe` (oder z. B. `Testausgabe`; Tab zeigt dann `Test`). `published` mit Zeitzone (`+01:00`, im Sommer `+02:00`).
- `section`: genau eines von `makro`, `geopolitik`, `aktien`, `tech`, `europa`, `asien`, `schweiz`, `vietnam`, `krypto`. Die App zeigt sie fix in dieser Reihenfolge (Europa nach Tech und KI, Asien mit China-Schwerpunkt, dann Schweiz, dann Vietnam, Krypto zuletzt unter den Themen; die Wochenvorschau kommt danach). Leere Rubriken entfallen von selbst.
- `lead.id` zeigt auf eine `items[].id` (die marktbewegendste Meldung, möglichst eine mit Bild). Item-IDs: Kleinbuchstaben, Ziffern, `-`, eindeutig.
- `impact`: mindestens ein Bein; `stance` `Bullish`/`Bearish`; `horizon` nur `kurzfristig` / `mittelfristig` / `langfristig` (die App schreibt `(kurzfristig, Tage–Wochen)` etc. selbst). Die App stellt `Einschätzung:` voran, das ist die eigene Einordnung.
- `sources`: mindestens ein Link mit `title` und `url` (http/https). Bei weitergegebenen Daten die geprüfte Originalquelle zuerst nennen, den vermittelnden Account (z. B. @KobeissiLetter) zusätzlich als «via».
- Titelseite: `cover_lines` = 3–5 kurze Anrisse (3–80 Zeichen, **nicht** die volle Überschrift, im Stil einer Zeitschriften-Titelseite) auf **andere** Meldungen als die Titelgeschichte; `item` = deren ID, jede höchstens einmal, Reihenfolge = Gewicht. Die Titelseite zeigt: Hero mit dem Bild der Titelgeschichte, Kopf «MARKT-DIGEST» und Ausgabezeile (aus `masthead.line`), Titelzeile (`lead.cover_headline`, sonst die Überschrift), Vorspann (`lead.teaser`, nur Desktop) und die Anrisse. Eine Liste aller Überschriften gibt es bewusst nicht mehr (die Karten folgen darunter, dazu ein wischbares Rubrikenband).
- `handle`: Hauptquelle ohne `@` (Pflicht, falls kein `@handle` in `byline` steht). Wird für den Platzhalter gebraucht. Ab 7. Dez. 2026: höchstens 3 Meldungen pro Ausgabe mit primärem Handle `@KobeissiLetter`; als stützende Quelle in der Byline («via @KobeissiLetter») zählt die Meldung nicht gegen diese Grenze. Gibt @KobeissiLetter fremde Daten weiter, steht die Originalquelle in `sources` (Link öffnen und die Zahl prüfen) und in der Byline, @KobeissiLetter als «via»; Zahlen nie erfinden oder verändern.
- Bilder: Reihenfolge der Auflösung im Skript, erster Treffer gewinnt: `image` → `image_fallbacks[]` (in der angegebenen Reihenfolge) → `og_url` (og:image/twitter:image dieser Seite) → rubrikfarbiger Platzhalter mit `@handle` (nur wenn wirklich nichts da ist). Jeder Kandidat: `file` (lokaler Pfad) oder `url`, `alt` Pflicht, `caption` optional, `source` eines von `photo`, `video_preview`, `article_cover`, `quoted_photo`, `link_card`, `other`. Das Skript lädt/kopiert, prüft Mindestbreite (200 px) und schreibt `src`/`ratio`; Fehlschläge werden übersprungen und in der Ausgabe `IMAGES: <item>: …` protokolliert (immer lesen: `PLACEHOLDER` heisst, es wurde nichts gefunden). `extra_images[]` (für «+ Mehr») gleich aufgebaut; ein fehlerhaftes Extra-Bild wird nur verworfen.
- **So füllt die Routine die Kandidaten (pro Item/Post, X-Lesen mit Expansions):** `expansions=attachments.media_keys,referenced_posts,article.cover_media,article.media_entities`, `media.fields=type,url,preview_image_url,variants,width,height,alt_text`, `post.fields=entities,attachments,card_uri,article,referenced_posts,note_post`. Dann in dieser Reihenfolge: (1) eigene Medien des Posts, `type=photo` → `url` (`source: photo`; weitere Fotos in `extra_images`); (2) `type=video` oder `animated_gif` → `preview_image_url` (`source: video_preview`); (3) Artikel-Post → `article.cover_media` (`source: article_cover`); (4) zitierter/referenzierter Post → dessen Medien (`source: quoted_photo`, Beschriftung «Bild aus dem zitierten Post von @…»); (5) externer Link im Post (`entities.urls[].expanded_url`, nicht `x.com`/`twitter.com`) → als `og_url` eintragen, das Skript holt das Link-Bild (`source: link_card`); (6) nichts davon vorhanden → kein `image`, dafür `image_missing_reason` (z. B. «reiner Textpost, geprüft: keine Medien, kein Zitat, keine Karte, kein Link»). Bei mehreren Posts je Item alle Posts durchsuchen. **Ein heruntergeladenes Bild nie weglassen**, nur weil es ein Logo ist (so ging das Amazon-Bild der Testausgabe verloren).
- `tweets`/`extra_images` füllen das eingeklappte «+ Mehr».
- Text nur als Klartext (kein HTML/Markdown), Zeilenumbrüche in Tweets als `\n`.


## Weitere Felder (Ergänzungen zum Grundschema)

- `unlisted` (bool) und `slot: "vorschau"` gehören zusammen (Vorschau, nicht im Index).
- `week_ahead` ist in jeder Ausgabe von Montag bis Samstag Pflicht ([05-wochenvorschau.md](05-wochenvorschau.md)).
- `week_review` ist in jeder Ausgabe mit Zürcher Datum Sonntag Pflicht und ersetzt dort `week_ahead` (das fehlen muss); Montag bis Samstag ist `week_review` nicht erlaubt ([11-wochenrueckblick.md](11-wochenrueckblick.md)).
- `deep_dive` ist Pflicht bei Ausgaben mit Zürcher Datum Samstag oder Sonntag, sonst optional ([06-deep-dive.md](06-deep-dive.md)). Mit Deep Dive darf die Titelgeschichte (`lead`) auch in `cover_lines` stehen.
- `items[].og_url` bei Nicht-X-Quellen: URL des Artikels, daraus holt `publish.py` das `og:image`.

## Breaking-News-Meldungen

Eigenes, kleines Schema in `breaking.json`, nicht Teil der Ausgabe: [10-breaking-und-badge.md](10-breaking-und-badge.md).

## Non-X-Quellen (Web)

Das Schema akzeptiert beliebige http(s)-Quellen; `tweets` darf leer bleiben. Die Item-Felder für Web-Meldungen stehen in [04-quellen.md](04-quellen.md) (Abschnitt «Web-Quellen»).

## Wochenvorschau-Schema (`week_ahead`)

Vollständig in [05-wochenvorschau.md](05-wochenvorschau.md).

## Deep-Dive-Schema (`deep_dive`)

Vollständig in [06-deep-dive.md](06-deep-dive.md).

## Wochenrückblick-Schema (`week_review`, nur Sonntag)

Vollständig in [11-wochenrueckblick.md](11-wochenrueckblick.md).
