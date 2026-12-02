# 8. Routinen

Zwei geplante Routinen betreiben den Digest. Ihre Prompts liegen als Dateien in [routines/](routines/); der **gespeicherte Prompt im Planer ist die ausgeführte Wahrheit**, die Dateien hier müssen ihn wörtlich spiegeln (verallgemeinert). `tools/check_docs.py` hält den Stand per Hash fest (`routines/VERSIONS.json`) und warnt bei Abweichung oder solange ein Prompt nur «rekonstruiert» ist.

| Routine | Zeitplan (Europe/Zurich) | Datei | Zweck |
| --- | --- | --- | --- |
| Markt-Digest täglich | täglich 07:00, flexibel ±15 Min. | [routines/markt-digest-taeglich.md](routines/markt-digest-taeglich.md) | Eine Ausgabe pro Tag recherchieren, veröffentlichen, 1–2 Zeilen plus Direktlink senden |
| Black-Swan-Alarm | alle 2 Stunden von 07:00 bis 23:00 | [routines/black-swan-alarm.md](routines/black-swan-alarm.md) | Nur bei echten Black-Swan-Ereignissen kurz alarmieren; sonst still |

## Gemeinsame Regeln

- **X nur lesend:** Nie posten, liken, antworten, retweeten oder Nachrichten senden, von keinem Konto aus; keine geteilten Browser-Sitzungen von X. Gelesen wird über eine freigegebene Lese-Verbindung oder öffentliche Lese-Werkzeuge (Name der Verbindung bewusst nicht dokumentiert).
- **Dedupe** über `sent.jsonl` und `state.json` ([03-inhaltsregeln.md](03-inhaltsregeln.md)). Die Alarm-Routine und der Digest teilen sich diesen Speicher.
- **Abgrenzung:** Todesfälle von Marktpersönlichkeiten und Liquidationen unter der Jahres-Rekordgrenze gehören in den Digest (bzw. nirgends), nicht in den Alarm.
- **Digest ≠ Alarm:** Der Alarm kommt nicht in die App.
- **Routine ändern:** zuerst den gespeicherten Prompt, dann die Datei hier, dann Hash festhalten ([SYNC.md](SYNC.md)).

## Offene Punkte (Stand 2. Dez. 2026)

- Beide Prompt-Dateien sind **noch nicht wörtlich** übernommen (Status `rekonstruiert` in `VERSIONS.json`). Der wörtliche Text ist nachzutragen.
- Die Alarmkriterien der Black-Swan-Routine (Schwellen, Nachrichtenformat) sind in dieser Doku noch nicht belegt.
