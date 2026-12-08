# LLM Radar

Vergleichsportal fÃ¼r KI-Sprachmodelle â€“ **Webseite und Android-App** aus denselben Daten. FÃ¼hrt die groÃŸen, laufend gepflegten Vergleichsportale zusammen und stellt **Cloud-Modelle und lokal betreibbare (offene) Modelle** nebeneinander: Benchmarks, Preise, Kontext, Speicherbedarf und geschÃ¤tztes Tempo auf gÃ¤ngiger Hardware.

Privates Projekt. Es wird nichts verÃ¶ffentlicht, solange Alexander das nicht ausdrÃ¼cklich freigibt.

## Schnellstart

| Aufgabe | Aufruf |
|---|---|
| Daten neu abrufen und prÃ¼fen | `Aktualisieren.cmd` (ruft alle Quellen ab, schreibt `web\data\radar.json` und `radar.js`, startet die DatenprÃ¼fung) |
| Webseite ansehen | `Vorschau.cmd` â†’ http://127.0.0.1:8765/ (oder `web\index.html` direkt Ã¶ffnen) |
| Tests der Datenpipeline | `node --test "pipeline/test/*.test.mjs"` |
| App prÃ¼fen und bauen | `Pruefen-und-Bauen.cmd` (Analyse â†’ Tests â†’ ARM64-APK nach `Ergebnisse\`) |

Voraussetzung fÃ¼r Pipeline und Vorschau ist nur Node.js (keine Pakete). Rohdaten-Zwischenspeicher und Geheimnisse liegen **auÃŸerhalb** des Projekts unter `%LOCALAPPDATA%\LLMRadar`.

## Quellen

| Quelle | Liefert | Zugang |
|---|---|---|
| Artificial Analysis | Intelligence Index, Fachindizes, (mit SchlÃ¼ssel) Tempo | Ã¼ber die OpenRouter-Modelldaten; direkte API nur mit eigenem kostenlosen SchlÃ¼ssel |
| OpenRouter | Preise, Kontext, FÃ¤higkeiten, â€žoffene Gewichteâ€œ, gÃ¼nstigster Anbieter, Design-Arena-Werte | Ã¶ffentliche API |
| LMArena | Menschliche Blindabstimmung (Text, 9 Kategorien) | Ã¶ffentlicher Datensatz bei Hugging Face |
| Epoch AI | Capabilities Index, GPQA, SWE-bench Verified, HLE, Terminal-Bench u. a. | CC BY 4.0, ZIP-Download |
| Design Arena | Design-/Frontend-QualitÃ¤t | Ã¼ber OpenRouter |
| Hugging Face | Parameter, Lizenz, Downloads offener Modelle | Ã¶ffentliche API |
| Ollama | lokal verfÃ¼gbare Modelle, DateigrÃ¶ÃŸen, Beliebtheit | Ã¶ffentliche Webseite (robots.txt erlaubt `/library`) |

GeprÃ¼ft, aber nicht verwendet (veraltet, eingestellt oder gesperrt): SWE-bench-Liste, Berkeley Function Calling, Aider Polyglot, HF Open LLM Leaderboard, LocalScore, LiveBench. GrÃ¼nde stehen in der Webseite unter â€žQuellen & Methodeâ€œ.

### Artificial-Analysis-SchlÃ¼ssel (optional)
Die offizielle API (`/api/v2/language/models/free`) liefert zusÃ¤tzlich die gemessene Geschwindigkeit. Kostenloser SchlÃ¼ssel (100 Abrufe/Tag) von artificialanalysis.ai; als Datei `%LOCALAPPDATA%\LLMRadar\aa-api-key.txt` ablegen oder Umgebungsvariable `AA_API_KEY` setzen. Der Abruf ist nach der OpenAPI-Beschreibung geschrieben, aber **ohne SchlÃ¼ssel nicht live getestet**. Nutzung nur mit Quellenangabe; fÃ¼r eine Ã¶ffentliche Weitergabe der Werte verlangt Artificial Analysis RÃ¼cksprache.

## Aufbau

```
pipeline\    Datenabruf, ZusammenfÃ¼hrung, Tests (Node, ohne Pakete)
  sources\   ein Abrufer je Quelle
  merge.mjs  Namenszuordnung, Radar-Index, Lokal-SchÃ¤tzung
web\         Webseite (reines HTML/CSS/JS), Daten in web\data\
app-src\     Android-App (Flutter), liest dieselbe radar.json
docs\        Datenmodell (docs\DATENMODELL.md)
Ergebnisse\  APK, Bildschirmfotos, Build-Protokolle (nicht im Git)
```

## Radar-Index in KÃ¼rze
Teilwerte (Intelligence Index, LMArena-Elo, Epoch ECI) werden linear auf die Skala des Intelligence Index umgerechnet, je Quelle gemittelt und auf 0 bis 100 skaliert. Modelle mit nur einer Quelle sind mit â€žâ‰ˆâ€œ gekennzeichnet und flieÃŸen nicht in â€žBestes Modellâ€œ ein. Details: Webseite â†’ â€žQuellen & Methodeâ€œ und `docs\DATENMODELL.md`.

## Grenzen
* Lokal-Tempo und Speicherbedarf sind **SchÃ¤tzungen** aus Parameterzahl und Speicherbandbreite, keine Messungen.
* Der Radar-Index ist nur innerhalb eines Datenstands vergleichbar.
* Aktuell gilt der Datenstand der letzten AusfÃ¼hrung von `Aktualisieren.cmd`; es lÃ¤uft keine automatische Aktualisierung im Hintergrund.

