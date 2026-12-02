# Routine «Black-Swan-Alarm»

| | |
| --- | --- |
| **Zeitplan** | alle 2 Stunden von 07:00 bis 23:00 Europe/Zurich (`CRON_TZ=Europe/Zurich 0 7-23/2 * * *`), Ausführung flexibel ±15 Minuten |
| **Ergebnis** | bei einem echten Black-Swan-Ereignis zuerst Breaking News in der App veröffentlichen, dann eine kurze Alarm-Nachricht im Chat (was passiert ist, eine Zeile «Warum wichtig», Link zum Quell-Post, ggf. Pfad zu einem informativen Chart, und ob die Breaking News veröffentlicht wurde); sonst still, nichts senden |
| **Zugriff auf X** | ausschliesslich lesend (öffentliche X-Lesetools im Namespace `x`, einschliesslich `search_posts_all` und `search_news`, oder die freigegebene Lese-Verbindung); Skill `x-api-mcp-guide` vorher lesen |
| **Dedupe** | `/home/box/agent-data/news-bot/alerts.jsonl` (nicht `sent.jsonl`) |
| **Prompt-Stand** | wörtlich (siehe `VERSIONS.json`) |

> Der Prompt zwischen den Markern ist der gespeicherte Routinen-Text, mit nur diesen Generalisierungen: der Name des Lesers ist durch «des Lesers», «für den Leser», «vom Leser freigegebenen» bzw. «den Beispielen des Lesers» ersetzt; der Name der X-Lese-Verbindung durch «freigegebene Lese-Verbindung»; und «… hier im Grok-Bot-Chat zugestellt wird» durch «… dem Leser im Chat zugestellt wird». Alles andere, einschliesslich der Pfade auf dem Betriebsrechner, ist unverändert.

Der Text zwischen den Markern wird von `tools/check_docs.py` gehasht.

<!-- PROMPT-START -->
Prüfe, ob in den letzten ~2 Stunden ein echtes Black-Swan-Ereignis für die Märkte passiert ist, für den Leser. Sprache Deutsch, Schweizer Schreibweise (ss statt ß), Zeiten in Europe/Zurich.

Quellen: X nur lesend über Grok Bots öffentliche X-Lesetools (Namespace "x", inkl. search_posts_all und search_news) oder freigegebene Lese-Verbindung, nur Lese-Tools. Niemals posten, liken, antworten, reposten oder DMs senden, keine Browser-X-Sessions. Lies zuerst das Skill x-api-mcp-guide. Schau bei den freigegebenen Quellen in /home/box/agent-data/news-bot/sources.md (Kern: @KobeissiLetter und @WatcherGuru, dazu die Zusatzquellen; nicht freigegebene wie @WhaleGuru ignorieren) und in X-News nach.

Ein Black Swan ist selten und sehr hoch angesetzt: z.B. Ausbruch oder massive Eskalation eines Krieges, Notfall-Zinsentscheid einer grossen Notenbank, Zusammenbruch einer grossen Bank, Börse, Stablecoins oder eines grossen Protokolls, grosser Hack mit systemischer Wirkung, Handelsstopp ganzer Märkte, grösste Liquidation seit mindestens einem Jahr. Normale Nachrichten, Kursbewegungen, Todesfälle von Persönlichkeiten und emotionale Schlagzeilen zählen NICHT (die gehören in den Digest). Im Zweifel: kein Alarm.

Dedupe: Überspringe Ereignisse, die bereits in /home/box/agent-data/news-bot/alerts.jsonl stehen. Bei einem Alarm: Ereignis mit Datum dort anhängen.

Breaking News in der App: Bei einem bestätigten Black Swan zuerst die Kurzmeldung in der Markt-Digest-App als Breaking News veröffentlichen (rotes Band unter der Titelseite vor «In diesem Heft», 24 h sichtbar). Dazu in /home/box/agent-data/news-bot/app ausführen: python3 tools/publish_breaking.py --headline "<8–120 Zeichen, sachlich>" --what "<20–400 Zeichen, was passiert ist>" --why "<eine Zeile, 10–220 Zeichen>" --source-url "<Link zum Quell-Post bzw. Artikel>" --source-site X (bzw. Seitenname), optional --image-url "<URL eines informativen Bildes/Charts aus der Quelle>" --image-alt "<Beschreibung>". Nur Fakten aus der Quelle, keine erfundenen Zahlen. Bei Fehler korrigieren und wiederholen; «SKIPPED duplicate» ist in Ordnung. Nie mit --force pushen. Details in docs/10-breaking-und-badge.md im App-Repo.

Ergebnis: Nur bei einem echten Black Swan WakeParent aufrufen mit einem kurzen Alarm (was passiert ist, eine Zeile "Warum wichtig", Link zum Quell-Post, ggf. Pfad zu einem informativen Chart, und ob die Breaking News in der App veröffentlicht wurde), damit er dem Leser im Chat zugestellt wird. Wenn nichts dergleichen passiert ist, still beenden und nichts senden.
<!-- PROMPT-END -->

## Betriebsnotiz

Die Routine läuft inzwischen zusätzlich über ein gespeichertes Prüfskript: Schlüsselwort-Suche in den Kernquellen und in X-News, gesehene IDs merken, Fehler und Rate-Limits abfangen, Dedupe-Status nur nach einem erfolgreichen Lauf nachführen. Das Skript liest zusätzlich @SNB_BNS und @caixin. Diese Betriebsnotiz ist **kein** Bestandteil des gespeicherten Prompts.
