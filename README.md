# LLMwatcher

Vergleichsportal für KI-Sprachmodelle – **Webseite und Android-App** aus denselben Daten. Führt die großen, laufend gepflegten Vergleichsportale zusammen und stellt **Cloud-Modelle und frei herunterladbare, lokal betreibbare Modelle** nebeneinander: Benchmarks, Preise, Kontext, Speicherbedarf und geschätztes Tempo auf gängiger Hardware.

Öffentliches Projekt. Die Webseite ist über GitHub Pages erreichbar, die Android-App wird als Pre-release über GitHub Releases verteilt.

## Vorschau

![Vorschau: Übersicht, Modelle, Vergleich, Lokal](docs/vorschau.png)

Am PC gezeichnet, kein Handy-Screenshot.

## Online-Zugang

**Webseite:** https://msalexgh.github.io/LLMwatcher/ — GitHub Pages liefert den Zweig `main` direkt aus, wie bei den anderen Projekten.

Seiten: **Übersicht** (`index.html`: Ranglisten, Preis gegen Qualität, Aufholen, Hardware, Neuzugänge, Modelldetails, Lokal vs. Cloud, Quellen & Methode), **Modelle** (`modelle.html`: Karten und freier Explorer mit beliebig vielen Modellen und Kennzahlen), **Rangliste** (`rangliste.html`: dichte Tabelle mit Filterleiste, Vergleich und CSV-Export) und **KI-Abos** (`abos.html`: Tarife wählen, Kriterien nebeneinander vergleichen, Kostenrechner).

Die Android-App liest ihre Daten standardmäßig von `https://msalexgh.github.io/LLMwatcher/data/watcher.json`, also aus derselben Datei wie die Webseite. Der in der App eingebaute Stand dient offline und als Rückfall. Layout- und Bedienänderungen der App brauchen weiterhin eine neue APK; über die Daten ändern sich nur Inhalte.

## Lokale Vorschau und Entwicklung

Die folgenden Aufrufe sind nur für die lokale Entwicklung im ausgecheckten Projekt gedacht.

| Aufgabe | Aufruf |
|---|---|
| Modelldaten neu abrufen und prüfen | `Aktualisieren.cmd` (ruft die Modellquellen ab, schreibt `data\watcher.json` und `watcher.js` sowie das App-Asset, startet die Datenprüfung; veröffentlicht nichts) |
| Webseite lokal ansehen | `Vorschau.cmd` im Projektordner starten (mit lokalem Live-Abruf der Abo-Preise) |
| Abo-Preise einmal abrufen | `node pipeline\abo-preise.mjs` schreibt `data\abo-preise.json` |
| Tests der Datenpipeline | `node --test "pipeline/test/*.test.mjs"` |
| App prüfen und bauen | `Pruefen-und-Bauen.cmd` (Analyse → Tests → ARM64-APK nach `Ergebnisse\`) |
| Bildschirmfotos der App | Umgebungsvariable `VORSCHAU_DIR` auf einen privaten Ordner setzen, dann `build-android.ps1 -Mode Test -FlutterArgs test/render_screens_test.dart` |

Voraussetzung für Pipeline und Vorschau ist nur Node.js (keine Pakete). Rohdaten-Zwischenspeicher und Geheimnisse liegen **außerhalb** des Projekts unter `%LOCALAPPDATA%\LLMwatcher`. Flutter, JDK und Android-SDK liegen wie bei den anderen Apps unter `%LOCALAPPDATA%\AndroidAppTools`.

## Quellen

| Quelle | Liefert | Zugang |
|---|---|---|
| Artificial Analysis | Intelligence Index, Fachindizes, (mit Schlüssel) Tempo | über die OpenRouter-Modelldaten; direkte API nur mit eigenem kostenlosen Schlüssel |
| OpenRouter | Preise (bei offenen Modellen der günstigste Anbieter), Kontext, Fähigkeiten, frei herunterladbar (Open Weights), Design-Arena-Werte | öffentliche API |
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
index.html, modelle.html, rangliste.html, abos.html   Webseite (reines HTML/CSS/JS)
css\ js\    Aussehen und Programme der Webseite
data\       watcher.json/.js (Modelle), abos.js, abo-compare.js, abo-kriterien.js (KI-Abos), abo-preise.json (täglich)
pipeline\   Datenabruf, Zusammenführung, Tests (Node, ohne Pakete)
  sources\  ein Abrufer je Quelle
  merge.mjs Namenszuordnung, Watcher-Index, Lokal-Schätzung
.github\workflows\daten.yml   täglicher Datenabruf
app-src\     Android-App (Flutter), liest dieselbe watcher.json (assets\watcher.json)
docs\        Datenmodell (docs\DATENMODELL.md)
Ergebnisse\  APK, Bildschirmfotos, Build-Protokolle (nicht im Git)
```

## Watcher-Index in Kürze
Teilwerte (Intelligence Index, Text-Arena, Epoch ECI und Vals Index) werden linear angeglichen, je Quelle gemittelt und auf 0 bis 100 skaliert. Modelle mit nur einem Teilwert sind in der Detail-/Vergleichsansicht mit „≈“ gekennzeichnet und fehlen in der Qualitätsrangliste. Details: Webseite → „Quellen & Methode“ und `docs\DATENMODELL.md`.

Auf der Web-Übersicht trennt **Rangliste nach Qualität** den Anwendungsbereich von der konkreten Kennzahl. Die Erklärung und Quelle stehen direkt an der Auswahl; der Vergleich stellt die Bereiche für bis zu vier Modelle nebeneinander. Visuell meint Bild- und Dokumentverständnis; Design & Web bewertet erzeugte Oberflächen. Voice zeigt die Datenlücke und verweist auf getrennte externe Vergleiche für Spracherkennung und Sprachausgabe. Es werden keine Audio-Qualitätswerte aus Modellmerkmalen abgeleitet.

## Grenzen
* Lokal-Tempo und Speicherbedarf sind **Schätzungen** aus Parameterzahl und Speicherbandbreite, keine Messungen.
* Der Watcher-Index ist nur innerhalb eines Datenstands vergleichbar.

## Aktualisierung: Modelle und KI-Abos

- **Modelle:** `.github/workflows/daten.yml` holt täglich um **04:17 UTC** alle Quellen, prüft das Ergebnis (`pipeline/pruefen.mjs`), führt die Tests aus und legt `data/watcher.json`, `data/watcher.js` und `data/abo-preise.json` auf `main` ab. Die Webseite zeigt den neuen Stand danach über GitHub Pages. Die Android-App holt beim Start bzw. Fortsetzen diesen Stand, wenn ihr lokaler Stand älter als sechs Stunden ist. Eine eigene Adresse lässt sich unter Einstellungen eintragen.
- **KI-Abos, Preise:** Google AI Plus/Pro/Ultra (österreichische Anbieterseite) und Claude Pro/Max/Ultra werden täglich automatisch gelesen (`pipeline/abo-preise.mjs`). Alle übrigen Preise, Limits und Datenschutzangaben sind redaktionell gepflegt (`data/abos.js`, `data/abo-compare.js`, `data/abo-kriterien.js`), jeweils mit Quelle und Datum; Microsoft-, OpenAI- und Langdock-Preise lassen sich nicht zuverlässig automatisch lesen. Langdock und Microsoft 365 Copilot stammen aus einer eigenen Kriterientabelle mit Stand 21.12.2026.

Die lokale Vorschau (`Vorschau.cmd`) kann zusätzlich Folgendes direkt bei den Anbietern nachladen:

- **API-Preise (5 Minuten):** OpenRouter-Katalogpreise in USD pro Million Eingabe-/Ausgabetoken. Nur exakte OpenRouter-Modellvarianten aus dem vorhandenen Benchmark-Datensatz; keine Suche nach dem günstigsten einzelnen API-Anbieter. Bei Ausfall greift die Ansicht auf den klar datierten Preisstand zurück. Benchmarks und Modellprofile behalten ihr eigenes Datum.
- **Abo-Preise (15 Minuten):** Google AI Plus, Pro, Ultra 5× und 20× laut österreichischer Anbieterseite; Claude Pro, Max und Ultra laut deutschsprachiger Anbieterpreisseite in USD. Nur klar zugeordnete Monatslistenpreise, keine persönlichen Checkout-, App-Store- oder Firmenvertragspreise. Ohne eindeutige Zuordnung bleibt der redaktionelle Preis mit Originalquelle verfügbar.
- **Produktinfos (6 Stunden):** Ausgewählte öffentliche Preis-, Modell-, Verbrauchs- und Datenschutzseiten auf geänderten Seitentext prüfen. Der erste Abruf setzt den Vergleichsstand, nicht den Katalogstand. Hinweise ersetzen keine fachliche Prüfung der Preise, Limits oder Vertragsbedingungen. Gespeichert werden nur Fingerabdrücke und Zeitpunkte unter `%LOCALAPPDATA%\LLMwatcher\abo-quellen-v1.json` (bzw. in `LLMWATCHER_STATE`).

Diese Abrufe laufen auf Anfrage über den Vorschau-Server; kein dauerhaft laufender Dienst. Die öffentliche Seite nutzt dafür die täglich erzeugte Datei `data/abo-preise.json`.
