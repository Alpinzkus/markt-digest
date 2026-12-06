# Seiten- und Kartenformat

Ursprünglich für die Canvas-Seite entworfen, von der App 1:1 übernommen (Titelseite, Rubrikenband, Karte, Impact-Zeile). Die technischen Details der Canvas-Laufzeit (Palette, `data-grok-keep-colors`, Hell/Dunkel-Schalter über Komponenten-State) gehören zur Canvas-Variante und sind nicht Teil der App; die App setzt Hell/Dunkel über `data-theme` und `localStorage`.

## Seitenaufbau (von oben nach unten)

1. **Kein `<Page>`:** vollflächige Wurzel-`div` mit `data-grok-keep-colors=""`, der Palette und `html`/`body`-Hintergrund per `useEffect` (Canvas-Eigenheit: ohne dieses Attribut schreibt die Host-Laufzeit alle neutralen Farben um). Der Titel steht im Masthead.
2. Schalter **Darstellung · Hell / Dunkel** (Default Hell). Ab hier wechselt die ganze Seite die Palette.
3. **Titelblatt** (`id="titelblatt"`):
   - Masthead: «Markt-Digest», Zeile mit Ausgabe und Datum/Uhrzeit Zürich (z. B. `Testausgabe · Mittwoch, 2. Dezember 2026, 08:30 Uhr (Zürich)`).
   - Optional ein Hinweis (Testlauf o. ä.) als eigenes `div` in den Callout-Farben, nie Kit-`Callout`.
   - **Titelgeschichte:** die marktbewegendste Meldung, grosses Bild (`<Image>`, volle Breite, `ratio` behalten), Kicker `TITELGESCHICHTE · RUBRIK`, Überschrift, ein kurzer Vorspann. Die ganze Fläche ist klickbar und scrollt zur Karte (`scrollToId(story.id)`).
   - **Titelliste** (ohne Überschrift «In dieser Ausgabe», auf Wunsch des Owners entfernt): nur die Titel **aller** Artikel, gruppiert in der Sektionsreihenfolge, je Gruppe eine kleine Rubrikenzeile in Grossbuchstaben (leere Rubriken weglassen). Jeder Titel ist ein `button`, `onClick` → `document.getElementById(id).scrollIntoView({ behavior: "smooth", block: "start" })`. Kartenwurzeln tragen `id={story.id}`.
4. Themenfilter (Pill-Schalter) in derselben Reihenfolge: Alle, dann die vorhandenen Rubriken.
5. Die Karten, rubrikweise in derselben Reihenfolge. Leere Rubriken weglassen.
6. «Nach oben» als palettengestylter `button` im Container, scrollt zu `#titelblatt`. Kein Kit-`BackToTop`.

```ts
function scrollToId(id: string) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}
```

## Sektionsreihenfolge (nach Gewicht)

Immer in dieser Reihenfolge; eine Rubrik nur rendern, wenn sie mindestens eine Meldung hat (Titelblatt, Filter und Kartenblock):

1. Makro und Notenbanken
2. Geopolitik
3. Aktien und Earnings
4. Tech und KI
5. Europa (inkl. Russland)
6. Asien (China-Schwerpunkt, dazu Indien, Japan, Südkorea, Taiwan, Südostasien)
7. Schweiz
8. Vietnam
9. Krypto und DeFi (zuletzt unter den Themen, vor der Wochenvorschau)

Krypto/DeFi bleibt bewusst hinter den Themenrubriken. Europa steht zwischen Tech & KI und Asien (Wunsch des Owners vom 4. Dez. 2026, gilt ab der Ausgabe vom 5. Dez. 2026). Asien steht vor der Schweiz, weil China den globalen Risikoappetit, Schweizer Exporte und Luxusgüter systemisch bewegt. Die Schweiz steht vor Vietnam: SNB, Franken, SMI und die heimische Konjunktur treffen ein Schweizer Portfolio typischerweise unmittelbarer als vietnamesische Nachrichten.

```ts
const rubrics: Rubric[] = [
  { topic: "makro", sectionId: "makro-notenbanken", label: "Makro und Notenbanken", short: "Makro", stories: makro },
  { topic: "geopolitik", sectionId: "geopolitik", label: "Geopolitik", short: "Geopolitik", stories: geopolitik },
  { topic: "aktien", sectionId: "aktien-earnings", label: "Aktien und Earnings", short: "Aktien", stories: aktien },
  { topic: "tech", sectionId: "tech-ki", label: "Tech und KI", short: "Tech", stories: tech },
  { topic: "europa", sectionId: "europa", label: "Europa", short: "Europa", stories: europa },
  { topic: "asien", sectionId: "asien", label: "Asien", short: "Asien", stories: asien },
  { topic: "schweiz", sectionId: "schweiz", label: "Schweiz", short: "Schweiz", stories: schweiz },
  { topic: "vietnam", sectionId: "vietnam", label: "Vietnam", short: "Vietnam", stories: vietnam },
  { topic: "krypto", sectionId: "krypto-defi", label: "Krypto und DeFi", short: "Krypto", stories: krypto },
];

const visibleRubrics = rubrics.filter((rubric) => rubric.stories.length > 0);
```

Die Titelgeschichte ist die marktbewegendste Meldung der Ausgabe (breiteste Wirkung auf Zinsen, Risikoanlagen oder Politik), nicht pauschal die erste Krypto-Story. `LEAD_ID` auf diese Story setzen.

## Karte

Reihenfolge in jeder Karte: Bild (falls vorhanden), Titel, Abstract (1–2 Sätze inkl. warum es wichtig ist), **Impact-Zeile**, Handle/Autor, Quellenlinks, «+ Mehr» (voller Tweet und Extra-Bilder eingeklappt). Gibt @KobeissiLetter fremde Daten weiter, stehen die geprüfte Originalquelle und «via @KobeissiLetter» in Byline und Quellenlinks; als primärer Handle höchstens dreimal pro Ausgabe (ab 7. Dez. 2026). Wurzel ist ein `div` mit `id={story.id}`, Farben aus der Palette (`p.card`, `p.text`, `p.border`).

## Impact-Zeile (Pflicht, mit Zeithorizont)

Direkt unter dem Abstract. Jedes Bein nennt Richtung, Anlage und Horizont, in genau diesem Muster:

```
Bullish: Öl (kurzfristig, Tage–Wochen) · Bearish: S&P 500 (mittelfristig, Monate)
```

Nur diese drei Horizonte, keine anderen Formulierungen:

| Schlüssel        | Anzeige im Text              |
| ---------------- | ---------------------------- |
| `kurzfristig`    | `(kurzfristig, Tage–Wochen)` |
| `mittelfristig`  | `(mittelfristig, Monate)`    |
| `langfristig`    | `(langfristig, Jahre)`       |

Regeln:

- Jedes Bein **muss** den Horizont in Klammern tragen. Nie nur `Bullish: Öl`.
- Richtung auf Englisch: `Bullish` oder `Bearish`.
- Mehrere Beine mit Mittelpunkt ` · ` verbinden (Leerzeichen beiderseits). Ein einziges Bein ist erlaubt, wenn nur eine Seite klar ist.
- Gedankenstrich in `Tage–Wochen` ist ein En-Dash (–), kein Bindestrich.
- Horizont aus der Sache der Meldung ableiten, nicht pauschal setzen.

```ts
type Horizon = "kurzfristig" | "mittelfristig" | "langfristig";

type ImpactLeg = {
  stance: "Bullish" | "Bearish";
  asset: string;
  horizon: Horizon;
};

const horizonSpan: Record<Horizon, string> = {
  kurzfristig: "Tage–Wochen",
  mittelfristig: "Monate",
  langfristig: "Jahre",
};
```

Darstellung zwischen Abstract und Byline, zeilenumbruchfähig. `Bullish` in `p.bullish`, `Bearish` in `p.bearish`, Rest in `p.text`:

```tsx
<div style={{ color: p.text, fontWeight: theme.weight.medium }}>
  {story.impact.map((leg, index) => (
    <span key={`${leg.stance}-${leg.asset}-${leg.horizon}`}>
      {index > 0 ? " · " : null}
      <span
        style={{
          fontWeight: theme.weight.semibold,
          color: leg.stance === "Bullish" ? p.bullish : p.bearish,
        }}
      >
        {leg.stance}:
      </span>
      {` ${leg.asset} (${leg.horizon}, ${horizonSpan[leg.horizon]})`}
    </span>
  ))}
</div>
```


## Feedback (👍/👎)

Zurückgestellt, siehe [03-inhaltsregeln.md](03-inhaltsregeln.md). Eine statische Seite (und die frühere Canvas-Seite im Sandbox-Iframe) kann Eingaben nicht dauerhaft für den Bot speichern; deshalb gibt es bewusst keine Daumen-Knöpfe, die Stimmen nur vortäuschen würden.

## App (PWA) als Auslieferung

Seit 2026-12-02 gibt es zusätzlich die öffentliche App https://alpinzkus.github.io/markt-digest/ (Repo `Alpinzkus/markt-digest`, lokaler Checkout auf dem Betriebsrechner). Sie zeigt dieselbe Zeitung (Titelblatt, Sektionsreihenfolge, Impact-Zeilen mit Horizont, «+ Mehr», Hell/Dunkel) für die letzten 7 Tage. Die Routine veröffentlicht jede Ausgabe als JSON mit `tools/publish.py`: genaue Schritte und Schema in [02-ausgabe-schema.md](02-ausgabe-schema.md). Feld-Zuordnung: `Story.heading` → `headline`, `links` → `sources`, `tweets` → `tweets`, `extras` → `extra_images`, `LEAD_ID` → `lead.id`, `impact` bleibt gleich. In der App steht vor der Impact-Zeile das Label `Einschätzung:`.

## App-Titelseite und Rubrikenband (Stand 2026-12-02, v2)

Die App (nicht die Canvas-Page) hat die Titelseite wie ein Magazin: Vollbild-Hero mit dem Bild der Titelgeschichte, grosser Kopf «MARKT-DIGEST» mit Ausgabezeile (Ausgabe, Datum, Morgen/Abend, Zürcher Zeit), grosse Titelzeile, darunter «In diesem Heft» mit 3–5 **Anrissen** (`cover_lines`, kurze typografische Zeilen zu *anderen* Meldungen, klickbar, springen zur Karte). Es gibt keine Liste aller Überschriften und keine doppelte Wiederholung der Karten mehr. Direkt unter der Titelseite sitzt ein **wischbares, beim Scrollen haftendes Rubrikenband** (Titelseite, Makro & Notenbanken, Geopolitik, Aktien & Earnings, Tech & KI, Europa, Asien, Schweiz, Vietnam, Krypto & DeFi, zuletzt Wochenvorschau; leere Rubriken entfallen; Tippen springt zur Rubrik, die aktuelle Rubrik wird beim Scrollen hervorgehoben). Karten ohne Bild bekommen einen rubrikfarbenen Platzhalter mit `@handle`. Bildauflösung und Felder: [02-ausgabe-schema.md](02-ausgabe-schema.md). Jede Ausgabe braucht `cover_lines` (sonst lehnt `publish.py` ab).


## Wochenvorschau (Montag bis Samstag, ganz am Ende)

Nach der letzten Rubrik «Krypto und DeFi», vor «Nach oben». Im Rubrikenband der letzte Chip. Kein Teaser auf der Titelseite. Inhalt: Kopf mit Wochenspanne und Stand, dann der Kalender Montag bis Sonntag (Handy: Tagesliste; Computer ab 1000 px: Wochenraster). Die wichtigsten Termine (`top: true`) haben eine goldene Kante und einen leisen Schimmer über der Kachel (ohne Bewegung, wenn `prefers-reduced-motion`); das goldene Pill «Wichtig» ersetzt die frühere schwarze «Top 4»-Marke. Ein Antippen (Handy) oder Überfahren bzw. Anklicken (Computer, Popover mit klickbaren Links, Esc schliesst) zeigt Erwartung, Ergebnis falls vorhanden, Warum es zählt, Szenarien, Einschätzung, Quoten und Quellen. Erledigte und abgesagte Termine sind abgeblendet und zeigen in der Kachel eine Ergebniszeile. Kategorie-Farben unverändert (Daten blau, Notenbank violett, Earnings grün, Politik orange, Geopolitik rot, IPO petrol, Feiertag grau). Schema und Recherche: [02-ausgabe-schema.md](02-ausgabe-schema.md).




## Wochenrückblick (Sonntag, ganz am Ende statt der Wochenvorschau)

Am Sonntag steht ganz am Ende statt des Wochenkalenders der Wochenrückblick: eine Karte mit Kopfzeile «Die Woche im Rückblick · <Wochenspanne>», Titel, Vorspann (4–6 Sätze zur Richtung von Welt und Märkten), optionalen kurzen Absätzen, hochgestellten Belegnummern, optionaler Einschätzungs-Zeile, dem Block «Themen der Woche» (höchstens 3–5 Themen, Status-Chips neu, hält, verstärkt, abgeschwächt, gekippt, Umbruch) und der nummerierten Liste «Belege aus den Morgenausgaben der Woche». Beleg-Links springen zur referenzierten Ausgabe und Meldung bzw. zum Kalendertermin (`?e=<ausgabe>&to=<ziel>`). Im Rubrikenband der letzte Chip «Wochenrückblick». Eigene Rubrikfarbe Braun/Bronze. Der Deep Dive bleibt am Sonntag Titel und erste Rubrik. Schema und Ablauf: [11-wochenrueckblick.md](11-wochenrueckblick.md).

## Wochenend-Deep-Dive (Kurzverweis)

Siehe [06-deep-dive.md](06-deep-dive.md).
