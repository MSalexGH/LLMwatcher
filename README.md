# LLM Radar

Vergleichsportal für KI-Sprachmodelle – **Webseite und Android-App** aus denselben Daten. Führt die großen, laufend gepflegten Vergleichsportale zusammen und stellt **Cloud-Modelle und lokal betreibbare (offene) Modelle** nebeneinander: Benchmarks, Preise, Kontext, Speicherbedarf und geschätztes Tempo auf gängiger Hardware.

Privates Projekt. Es wird nichts veröffentlicht, solange Alexander das nicht ausdrücklich freigibt.

## Schnellstart

| Aufgabe | Aufruf |
|---|---|
| Daten neu abrufen und prüfen | `Aktualisieren.cmd` (ruft alle Quellen ab, schreibt `web\data\radar.json` und `radar.js`, startet die Datenprüfung) |
| Webseite ansehen | `Vorschau.cmd` → http://127.0.0.1:8765/ (oder `web\index.html` direkt öffnen) |
| Tests der Datenpipeline | `node --test pipeline/test/pipeline.test.mjs pipeline/test/daten.test.mjs` |
| App prüfen und bauen | `Pruefen-und-Bauen.cmd` (Analyse → Tests → ARM64-APK nach `Ergebnisse\`) |

Voraussetzung für Pipeline und Vorschau ist nur Node.js (keine Pakete). Rohdaten-Zwischenspeicher und Geheimnisse liegen **außerhalb** des Projekts unter `%LOCALAPPDATA%\LLMRadar`.

## Quellen

| Quelle | Liefert | Zugang |
|---|---|---|
| Artificial Analysis | Intelligence Index, Fachindizes, (mit Schlüssel) Tempo | über die OpenRouter-Modelldaten; direkte API nur mit eigenem kostenlosen Schlüssel |
| OpenRouter | Preise, Kontext, Fähigkeiten, „offene Gewichte“, günstigster Anbieter, Design-Arena-Werte | öffentliche API |
| LMArena | Menschliche Blindabstimmung (Text, 9 Kategorien) | öffentlicher Datensatz bei Hugging Face |
| Epoch AI | Capabilities Index, GPQA, SWE-bench Verified, HLE, Terminal-Bench u. a. | CC BY 4.0, ZIP-Download |
| Design Arena | Design-/Frontend-Qualität | über OpenRouter |
| Hugging Face | Parameter, Lizenz, Downloads offener Modelle | öffentliche API |
| Ollama | lokal verfügbare Modelle, Dateigrößen, Beliebtheit | öffentliche Webseite (robots.txt erlaubt `/library`) |

Geprüft, aber nicht verwendet (veraltet, eingestellt oder gesperrt): SWE-bench-Liste, Berkeley Function Calling, Aider Polyglot, HF Open LLM Leaderboard, LocalScore, LiveBench. Gründe stehen in der Webseite unter „Quellen & Methode“.

### Artificial-Analysis-Schlüssel (optional)
Die offizielle API (`/api/v2/language/models/free`) liefert zusätzlich die gemessene Geschwindigkeit. Kostenloser Schlüssel (100 Abrufe/Tag) von artificialanalysis.ai; als Datei `%LOCALAPPDATA%\LLMRadar\aa-api-key.txt` ablegen oder Umgebungsvariable `AA_API_KEY` setzen. Der Abruf ist nach der OpenAPI-Beschreibung geschrieben, aber **ohne Schlüssel nicht live getestet**. Nutzung nur mit Quellenangabe; für eine öffentliche Weitergabe der Werte verlangt Artificial Analysis Rücksprache.

## Aufbau

```
pipeline\    Datenabruf, Zusammenführung, Tests (Node, ohne Pakete)
  sources\   ein Abrufer je Quelle
  merge.mjs  Namenszuordnung, Radar-Index, Lokal-Schätzung
web\         Webseite (reines HTML/CSS/JS), Daten in web\data\
app-src\     Android-App (Flutter), liest dieselbe radar.json
docs\        Datenmodell (docs\DATENMODELL.md)
Ergebnisse\  APK, Bildschirmfotos, Build-Protokolle (nicht im Git)
```

## Radar-Index in Kürze
Teilwerte (Intelligence Index, LMArena-Elo, Epoch ECI) werden linear auf die Skala des Intelligence Index umgerechnet, je Quelle gemittelt und auf 0 bis 100 skaliert. Modelle mit nur einer Quelle sind mit „≈“ gekennzeichnet und fließen nicht in „Bestes Modell“ ein. Details: Webseite → „Quellen & Methode“ und `docs\DATENMODELL.md`.

## Grenzen
* Lokal-Tempo und Speicherbedarf sind **Schätzungen** aus Parameterzahl und Speicherbandbreite, keine Messungen.
* Der Radar-Index ist nur innerhalb eines Datenstands vergleichbar.
* Aktuell gilt der Datenstand der letzten Ausführung von `Aktualisieren.cmd`; es läuft keine automatische Aktualisierung im Hintergrund.
