# LLMwatcher

Vergleichsportal für KI-Sprachmodelle – **Webseite und Android-App** aus denselben Daten. Führt die großen, laufend gepflegten Vergleichsportale zusammen und stellt **Cloud-Modelle und lokal betreibbare (offene) Modelle** nebeneinander: Benchmarks, Preise, Kontext, Speicherbedarf und geschätztes Tempo auf gängiger Hardware.

Privates Projekt. Es wird nichts veröffentlicht, solange Alexander das nicht ausdrücklich freigibt.

## Schnellstart

| Aufgabe | Aufruf |
|---|---|
| Daten neu abrufen und prüfen | `Aktualisieren.cmd` (ruft alle Quellen ab, schreibt `web\data\watcher.json` und `watcher.js` sowie das App-Asset, startet die Datenprüfung) |
| Webseite ansehen | `Vorschau.cmd` → http://127.0.0.1:8765/ (oder `web\index.html` direkt öffnen) |
| Tests der Datenpipeline | `node --test "pipeline/test/*.test.mjs"` |
| App prüfen und bauen | `Pruefen-und-Bauen.cmd` (Analyse → Tests → ARM64-APK nach `Ergebnisse\`) |
| Bildschirmfotos der App | Umgebungsvariable `VORSCHAU_DIR` auf einen privaten Ordner setzen, dann `build-android.ps1 -Mode Test -FlutterArgs test/render_screens_test.dart` |

Voraussetzung für Pipeline und Vorschau ist nur Node.js (keine Pakete). Rohdaten-Zwischenspeicher und Geheimnisse liegen **außerhalb** des Projekts unter `%LOCALAPPDATA%\LLMwatcher`. Flutter, JDK und Android-SDK liegen wie bei den anderen Apps unter `%LOCALAPPDATA%\AndroidAppTools`.

## Quellen

| Quelle | Liefert | Zugang |
|---|---|---|
| Artificial Analysis | Intelligence Index, Fachindizes, (mit Schlüssel) Tempo | über die OpenRouter-Modelldaten; direkte API nur mit eigenem kostenlosen Schlüssel |
| OpenRouter | Preise (bei offenen Modellen der günstigste Anbieter), Kontext, Fähigkeiten, „offene Gewichte“, Design-Arena-Werte | öffentliche API |
| LMArena | Menschliche Blindabstimmung (Text, 9 Kategorien, Wertung mit Stilkontrolle wie die Webseite) | öffentlicher Datensatz bei Hugging Face |
| Epoch AI | Capabilities Index, GPQA, SWE-bench Verified, HLE, Terminal-Bench u. a. | CC BY 4.0, ZIP-Download |
| Design Arena | Design-/Frontend-Qualität | über OpenRouter |
| Hugging Face | Parameter, Lizenz, Downloads offener Modelle | öffentliche API |
| Ollama | lokal verfügbare Modelle, Dateigrößen, Beliebtheit | öffentliche Webseite (robots.txt erlaubt `/library`) |

Geprüft, aber nicht verwendet (veraltet, eingestellt oder gesperrt): SWE-bench-Liste, Berkeley Function Calling, Aider Polyglot, HF Open LLM Leaderboard, LocalScore, LiveBench. Gründe stehen in der Webseite und der App unter „Quellen & Methode“.

### Artificial-Analysis-Schlüssel (optional)
Die offizielle API (`/api/v2/language/models/free`) liefert zusätzlich die gemessene Geschwindigkeit. Kostenloser Schlüssel (100 Abrufe/Tag) von artificialanalysis.ai; als Datei `%LOCALAPPDATA%\LLMwatcher\aa-api-key.txt` ablegen oder Umgebungsvariable `AA_API_KEY` setzen. Der Abruf ist nach der OpenAPI-Beschreibung geschrieben und gegen einen Testserver geprüft, aber **ohne Schlüssel nicht live getestet**. Nutzung nur mit Quellenangabe; für eine öffentliche Weitergabe der Werte verlangt Artificial Analysis Rücksprache. Die Webseite von Artificial Analysis wird nicht ausgelesen (laut Nutzungsbedingungen untersagt).

## Aufbau

```
pipeline\    Datenabruf, Zusammenführung, Tests (Node, ohne Pakete)
  sources\   ein Abrufer je Quelle
  merge.mjs  Namenszuordnung, Watcher-Index, Lokal-Schätzung
web\         Webseite (reines HTML/CSS/JS), Daten in web\data\
app-src\     Android-App (Flutter), liest dieselbe watcher.json (assets\watcher.json)
docs\        Datenmodell (docs\DATENMODELL.md)
Ergebnisse\  APK, Bildschirmfotos, Build-Protokolle (nicht im Git)
```

## Watcher-Index in Kürze
Teilwerte (Intelligence Index, LMArena-Elo, Epoch ECI) werden linear auf die Skala des Intelligence Index umgerechnet, je Quelle gemittelt und auf 0 bis 100 skaliert. Modelle mit nur einer Quelle sind mit „≈“ gekennzeichnet und fließen nicht in „Bestes Modell“ ein. Details: Webseite/App → „Quellen & Methode“ und `docs\DATENMODELL.md`.

## Grenzen
* Lokal-Tempo und Speicherbedarf sind **Schätzungen** aus Parameterzahl und Speicherbandbreite, keine Messungen.
* Der Watcher-Index ist nur innerhalb eines Datenstands vergleichbar.
* Aktuell gilt der Datenstand der letzten Ausführung von `Aktualisieren.cmd`; es läuft keine automatische Aktualisierung im Hintergrund. Die App enthält ihren Datenstand; eine Aktualisierung aus dem Netz braucht eine später freizugebende https-Adresse.
