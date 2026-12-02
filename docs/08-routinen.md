# 8. Routinen

Zwei geplante Routinen betreiben den Digest. Ihre Prompts liegen als Dateien in [routines/](routines/); der **gespeicherte Prompt im Planer ist die ausgeführte Wahrheit**, die Dateien hier spiegeln ihn wörtlich (nur die in den Dateien vermerkten Generalisierungen). `tools/check_docs.py` hält den Stand per Hash fest (`routines/VERSIONS.json`) und warnt bei Abweichung oder solange ein Prompt nur «rekonstruiert» ist.

| Routine | Zeitplan (Europe/Zurich) | Datei | Zweck |
| --- | --- | --- | --- |
| Markt-Digest täglich | täglich 07:00 (`0 7 * * *`), flexibel ±15 Min. | [routines/markt-digest-taeglich.md](routines/markt-digest-taeglich.md) | Eine Ausgabe pro Tag recherchieren, veröffentlichen, 1–2 Zeilen plus Direktlink senden |
| Black-Swan-Alarm | alle 2 Stunden von 07:00 bis 23:00 (`0 7-23/2 * * *`), flexibel ±15 Min. | [routines/black-swan-alarm.md](routines/black-swan-alarm.md) | Nur bei echten Black-Swan-Ereignissen kurz alarmieren; sonst still |

Bei einem bestätigten Black Swan führt die Alarm-Routine zuerst `tools/publish_breaking.py` aus, damit die Kurzmeldung sofort als Breaking-Band in der App steht ([10-breaking-und-badge.md](10-breaking-und-badge.md)); danach den Alarm im Chat zustellen. Die Tagesroutine muss nichts Neues tun.

## Gemeinsame Regeln

- **X nur lesend:** Nie posten, liken, antworten, reposten oder Direktnachrichten senden; keine Browser-Sitzungen von X. Gelesen wird über öffentliche X-Lesetools (Namespace `x`) oder eine freigegebene Lese-Verbindung (Name der Verbindung bewusst nicht dokumentiert). Vor X-Aufrufen das Skill `x-api-mcp-guide` lesen.
- **Abgrenzung:** Todesfälle von Marktpersönlichkeiten, normale Nachrichten, Kursbewegungen und emotionale Schlagzeilen gehören in den Digest, nicht in den Alarm.
- **Digest ≠ Alarm:** Der Chat-Alarm ist nicht die Tagesausgabe; die Kurzmeldung erscheint aber sofort als Breaking-Band in der App ([10-breaking-und-badge.md](10-breaking-und-badge.md)).
- **Routine ändern:** zuerst den gespeicherten Prompt, dann die Datei hier, dann Hash festhalten ([SYNC.md](SYNC.md)).

## Black-Swan-Kriterien (aus dem gespeicherten Prompt)

Ein Black Swan ist **selten und sehr hoch angesetzt**. Beispiele, die zählen:

- Ausbruch oder massive Eskalation eines Krieges
- Notfall-Zinsentscheid einer grossen Notenbank
- Zusammenbruch einer grossen Bank, Börse, eines Stablecoins oder eines grossen Protokolls
- grosser Hack mit systemischer Wirkung
- Handelsstopp ganzer Märkte
- grösste Liquidation seit mindestens einem Jahr

**Zählen nicht** (gehören in den Digest bzw. nirgends): normale Nachrichten, Kursbewegungen, Todesfälle von Persönlichkeiten, emotionale Schlagzeilen. **Im Zweifel: kein Alarm.**

Dedupe läuft über `alerts.jsonl` auf dem Betriebsrechner (nicht über `sent.jsonl` des Digests). Bei einem Alarm: Ereignis mit Datum dort anhängen; die Nachricht enthält, was passiert ist, eine Zeile «Warum wichtig», den Link zum Quell-Post und gegebenenfalls den Pfad zu einem informativen Chart.

Die Alarm-Routine läuft zusätzlich über ein gespeichertes Prüfskript (Fehler- und Rate-Limit-Behandlung, Dedupe-Status nur nach Erfolg, liest zusätzlich @SNB_BNS und @caixin). Details: [routines/black-swan-alarm.md](routines/black-swan-alarm.md), Abschnitt «Betriebsnotiz».
