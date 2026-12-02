# 3. Inhaltsregeln

Diese Regeln gelten für jede Ausgabe. Sie stammen aus den Vorgaben des Owners (Stand 2. Dez. 2026); Änderungen werden im [Changelog](09-changelog.md) festgehalten.

## Zweck und Sprache

Marktrelevante Meldungen als Zeitung: nicht Vollständigkeit, sondern **Einordnung**. Jede Karte beantwortet, was passiert ist, warum es den Markt bewegt und in welche Richtung und über welchen Zeitraum. Sprache Deutsch mit Schweizer Rechtschreibung (ss statt ß), Uhrzeiten immer mit Zone («08:30 Uhr (Zürich)»). Text als Klartext, keine erfundenen Zahlen: **jede Zahl stammt aus einer geöffneten Quelle**. Die Impact-Zeile ist die eigene Einordnung, keine Anlageberatung.

## Themen und Rubriken

| Rubrik | Schwerpunkt |
| --- | --- |
| Makro und Notenbanken | Zinsen, Inflation, Arbeitsmarkt, Wachstum, Fed/EZB/SNB/BoJ, Staatsanleihen, Liquidität |
| Geopolitik | Nur Fakten mit Gewicht, die den Status quo ändern (strenger Filter unten) |
| Aktien und Earnings | Zahlen und Ereignisse mit Marktwirkung (Mega-Caps, Banken, KI/Chips); keine blossen Kursbewegungen |
| Tech und KI | Chips, Modelle, Regulierung, Kapitalflüsse, Industrie |
| Asien | **China-Schwerpunkt, ausgewogen**: Makro, Handel, Industrie, Exportkontrollen, EU-China. Keine Propaganda, kein Alarmismus; Singapur-Berichterstattung gilt als ausgewogen. |
| Schweiz | Volksabstimmungen und ihre Wirkung auf die Einwohnerinnen und Einwohner (Steuern, Mieten, AHV, Krankenkassen, Verhältnis zur EU), Wirtschaftsstandort, Neutralität, SNB und Franken |
| Vietnam | Infrastrukturprojekte (Flughafen Long Thanh, Hochgeschwindigkeitsstrecke, Metro, Energie/PDP8), Steuern und Regulierung, Wirtschaftsstandort, ausländische Direktinvestitionen (FDI), Freihandelszonen und Freihandelsabkommen |
| Krypto und DeFi | Marktstruktur, Regulierung, Protokolle, grosse Kapitalflüsse |

Die drei Regionalrubriken (Asien, Schweiz, Vietnam) sind **gleich substanziell** wie die übrigen: Einordnung und Zusammenhang, keine blossen Schlagzeilen. Sie bleiben unsichtbar, wenn sie leer sind.

**Titelgeschichte (`lead`):** die marktbewegendste Meldung der Ausgabe (breiteste Wirkung auf Zinsen, Risikoanlagen oder Politik), nicht pauschal die erste Krypto-Story, möglichst mit Bild. Der Geopolitik-Filter gilt auch für sie.

## Strenger Rauschfilter

Nicht aufnehmen: Unfälle, Verbrechen, Wetter, Sport, Boulevard- und Klatschthemen, Lokalnachrichten, **routinemässige Regierungsgeschäfte** und **Schlagzeilen ohne Kontext**. Keine emotionalen Überschriften und keine blossen Kursbewegungen («X steigt um 3 %») ohne Ursache und Einordnung. **Im Zweifel weglassen.** Diese Regel gilt für alle Rubriken, besonders für Schweiz, Vietnam und Asien.

## Strenger Geopolitik-Filter

Aufnehmen nur **echte Fakten mit Gewicht, die den Status quo verändern.** Prüffrage: *Hat sich die Lage nach dieser Meldung faktisch und dauerhaft verändert? Nur dann aufnehmen.*

**Hinein (Beispiele):**
- Eine unterschriebene Vereinbarung, die in Kraft tritt.
- Der Schiffsverkehr durch Hormus nimmt wieder zu.
- NATO-Mitglieder senden eigene Truppen in die Ukraine.
- Maduro wird gefangen genommen.
- Die USA übernehmen den Panamakanal.

**Nicht hinein (Beispiele):**
- Wiederkehrende Angriffe (z. B. russischer Raketenangriff auf Kiew mit x Toten, der ständig vorkommt).
- Verhandlungen werden abgebrochen.
- «Ein Deal ist um die Ecke» (Hoffnung, Gerüchte, Rhetorik, Drohungen).
- Einzelne Zwischenfälle wie Angriffe auf Öltanker.

Die Regel gilt auch für Geopolitik in den Regionalrubriken und für die Titelgeschichte. Wenn nach dem Filter nichts bleibt, bleibt die Rubrik leer (bei der Neuerstellung der Ausgabe vom 2. Dez. 2026 blieb genau eine Meldung: die Unterzeichnung der US-Aserbaidschan-Strategiecharta mit Inkrafttreten der Aufhebung von Sektion 907).

## Liquidationen und Crashes

Im Digest: Liquidationen, Crashes und ähnliche Marktstress-Meldungen nur, wenn es die **grösste Tages- oder Wochenliquidation seit mindestens einem Jahr** ist oder das Ereignis langfristig für Investoren bedeutsam ist. Sonst weglassen.

## Black-Swan-Alarm (Abgrenzung zum Digest)

Der Alarm (Routine alle 2 Stunden von 07:00 bis 23:00) ist **selten und sehr hoch angesetzt**. Er zählt nur: Ausbruch oder massive Eskalation eines Krieges; Notfall-Zinsentscheid einer grossen Notenbank; Zusammenbruch einer grossen Bank, Börse, eines Stablecoins oder eines grossen Protokolls; grosser Hack mit systemischer Wirkung; Handelsstopp ganzer Märkte; grösste Liquidation seit mindestens einem Jahr. **Nicht in den Alarm** (gehören in den Digest bzw. nirgends): normale Nachrichten, Kursbewegungen, Todesfälle von Persönlichkeiten, emotionale Schlagzeilen. **Im Zweifel: kein Alarm.** Vollständiger Prompt und Betriebsnotiz: [routines/black-swan-alarm.md](routines/black-swan-alarm.md).

## Todesfälle von Marktpersönlichkeiten

Der Tod einer Marktpersönlichkeit (Beispiel: Warren Buffett) gehört **in den Digest, nicht in den Alarm**.

## Dedupe

Jede Meldung wird nur einmal gesendet. Dedupe-Speicher auf dem Betriebsrechner (nicht im Repo):

- `sent.jsonl` (Digest): eine JSON-Zeile je gesendeter Meldung: `{"id": <X-Status-ID oder Artikel-URL>, "handle": …, "date": …}`; Deep Dives zusätzlich `"kind": "deep_dive"` und `"edition"`. **Für Web-Meldungen ist die Artikel-URL die `id`.**
- `state.json` (Digest): `{"last_digest": <ISO-Zeitpunkt der letzten Ausgabe>}`; nur Meldungen seit diesem Zeitpunkt prüfen.
- `alerts.jsonl` (Black-Swan-Alarm, getrennt vom Digest): bereits gemeldete Alarm-Ereignisse; bei einem Alarm Ereignis mit Datum anhängen.
- Vor der Aufnahme in den Digest gegen `sent.jsonl` prüfen, auch der Deep Dive (URL-Normalisierung: X-Status-ID, YouTube-ID, sonst Host+Pfad).

## Impact-Zeile: Anlagen und Horizonte

Jede Karte hat eine Impact-Zeile mit mindestens einem Bein: Richtung (`Bullish`/`Bearish`), Anlage (z. B. US-Zinsen, S&P 500, Öl, Gold, USD, CHF, Bitcoin, einzelne Aktien), Horizont:

| Schlüssel | Anzeige | Bedeutung |
| --- | --- | --- |
| `kurzfristig` | (kurzfristig, Tage–Wochen) | |
| `mittelfristig` | (mittelfristig, Monate) | |
| `langfristig` | (langfristig, Jahre) | |

Der Horizont wird aus der Sache der Meldung abgeleitet, nicht pauschal gesetzt. Mehrere Beine werden mit ` · ` verbunden. In der App steht `Einschätzung:` davor. Darstellung und Regeln: [kartenformat.md](kartenformat.md).

## Feedback und Priorisierung (zurückgestellt)

Daumen-Feedback (👍/👎) ist **zurückgestellt**; eine Priorisierung nach Feedback ist nicht freigegeben. Für später gilt: nur 👎 verfeinert den Filter (wöchentliche Analyse), 👍 bestätigt bloss und darf kein Thema und keine Quelle verstärken. Die App speichert aus technischen Gründen (statische Seite) keine Stimmen; Feedback liefe über den Chat.

## Weitere feste Regeln

- Nur öffentliche Quellen; jede Quelle wird geöffnet und geprüft (HTTP 200, Titel, Datum und Zitat auf der Seite), bevor sie in die Ausgabe kommt.
- Die Routine liest X **ausschliesslich lesend** (siehe [08-routinen.md](08-routinen.md)): nie posten, liken, antworten, retweeten oder Nachrichten senden.
- Das Repo ist öffentlich: keine Zugangsdaten, keine privaten Notizen.
