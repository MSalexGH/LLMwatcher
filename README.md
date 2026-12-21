# LLMwatcher

Vergleichsportal für KI-Sprachmodelle – **Webseite und Android-App** aus denselben Daten. Führt die großen, laufend gepflegten Vergleichsportale zusammen und stellt **Cloud-Modelle und lokal betreibbare (offene) Modelle** nebeneinander: Benchmarks, Preise, Kontext, Speicherbedarf und geschätztes Tempo auf gängiger Hardware.

Privates Projekt. Es wird nichts veröffentlicht, solange Alexander das nicht ausdrücklich freigibt.

## Schnellstart

| Aufgabe | Aufruf |
|---|---|
| Modelldaten neu abrufen und prüfen | `Aktualisieren.cmd` (ruft die Modellquellen ab, schreibt `web\data\watcher.json` und `watcher.js` sowie das App-Asset, startet die Datenprüfung; veröffentlicht nichts) |
| Webseite ansehen | `Vorschau.cmd` → http://127.0.0.1:8765/ (oder `web\index.html` direkt öffnen) |
| KI-Abos vergleichen | Auf der Webseite **KI-Abos** öffnen oder direkt `web\abos.html` aufrufen |
| Design-Entwürfe ansehen | `Design-Dashboard.cmd` oder `web\design-dashboard.html` öffnen. Zwei Layouts, dieselben interaktiven Diagramme. Entwurf, nicht in die Modellübersicht übernommen. |
| Neuen Abo-Vergleich ausprobieren | Im **Design-Dashboard → KI-Abos** oder `web\design-abos.html`: alle Angebote filtern, bis zu sechs Tarife nebeneinanderstellen, Modelle oder Preis zuerst. Kurzwerte und feinere Datenschutzzeilen sind in `web\data\abo-compare.js` gepflegt; die vollständigen Tarifdaten kommen weiter aus `web\data\abos.js`. |
| Tests der Datenpipeline | `node --test "pipeline/test/*.test.mjs"` |
| App prüfen und bauen | `Pruefen-und-Bauen.cmd` (Analyse → Tests → ARM64-APK nach `Ergebnisse\`) |
| Bildschirmfotos der App | Umgebungsvariable `VORSCHAU_DIR` auf einen privaten Ordner setzen, dann `build-android.ps1 -Mode Test -FlutterArgs test/render_screens_test.dart` |

Voraussetzung für Pipeline und Vorschau ist nur Node.js (keine Pakete). Rohdaten-Zwischenspeicher und Geheimnisse liegen **außerhalb** des Projekts unter `%LOCALAPPDATA%\LLMwatcher`. Flutter, JDK und Android-SDK liegen wie bei den anderen Apps unter `%LOCALAPPDATA%\AndroidAppTools`.

### Private Web-Vorschau auf GitHub

Im privaten Repository auf dem Branch `feature/abo-vergleich-entwurf`: **Code → Codespaces → Create codespace on feature/abo-vergleich-entwurf**. Danach im Tab **Ports** `LLMwatcher Dashboard` (Port `8765`, Sichtbarkeit **Private**) im Browser öffnen. Die URL führt zum Design-Dashboard mit beiden Modellansichten und dem neuen Abo-Direktvergleich. Keine Zugangsdaten im Projekt eintragen und den Port nicht auf **Public** ändern.

Die Vorschau ist nur erreichbar, solange der Codespace läuft und Sie beim zugehörigen GitHub-Konto angemeldet sind. Nach Gebrauch anhalten; GitHub rechnet Laufzeit und Speicher auf das enthaltene Kontingent an, darüber können Kosten entstehen. GitHub Pages bleibt deaktiviert: Eine private Pages-Website erfordert eine Organisation mit GitHub Enterprise Cloud.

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
Teilwerte (Intelligence Index, Text-Arena, Epoch ECI und Vals Index) werden linear angeglichen, je Quelle gemittelt und auf 0 bis 100 skaliert. Modelle mit nur einem Teilwert sind in der Detail-/Vergleichsansicht mit „≈“ gekennzeichnet und fehlen in der Qualitätsrangliste. Details: Webseite → „Quellen & Methode“ und `docs\DATENMODELL.md`.

Auf der Web-Übersicht trennt **Rangliste nach Qualität** den Anwendungsbereich von der konkreten Kennzahl. Die Erklärung und Quelle stehen direkt an der Auswahl; der Vergleich stellt die Bereiche für bis zu vier Modelle nebeneinander. Visuell meint Bild- und Dokumentverständnis; Design & Web bewertet erzeugte Oberflächen. Voice zeigt die Datenlücke und verweist auf getrennte externe Vergleiche für Spracherkennung und Sprachausgabe. Es werden keine Audio-Qualitätswerte aus Modellmerkmalen abgeleitet.

## Grenzen
* Lokal-Tempo und Speicherbedarf sind **Schätzungen** aus Parameterzahl und Speicherbandbreite, keine Messungen.
* Der Watcher-Index ist nur innerhalb eines Datenstands vergleichbar.

## Aktualisierung: Modelle und KI-Abos

- **Modelle:** Die Android-App kann beim Start bzw. Fortsetzen vorhandene Daten aus dem privaten GitHub-Datenzweig `daten` abrufen (bei einem lokalen Stand älter als sechs Stunden und eingerichtetem Zugriff). Das ist kein neuer Abruf bei den Benchmarkportalen. Der tägliche Quellenabruf um **04:17 UTC** ist in `docs\daten-workflow.yml` vorbereitet, aber auf GitHub **nicht aktiv**. Am 21.12.2026 waren keine Actions-Workflows registriert; der GitHub-Snapshot enthielt Daten vom 11.12.2026. Für die Aktivierung muss der Workflow mit Schreibberechtigung für Workflow-Dateien auf den Standardzweig. Erst ein erfolgreicher Lauf mit neuem Datenstand bestätigt die Aktivierung.
- **KI-Abos:** Eigener, auch offline lesbarer Datensatz in `web\data\abos.js`; nicht Bestandteil von `Aktualisieren.cmd`, `watcher.json` oder der Android-App. Die Tabelle hat zwei Ansichten: **Tarife** und **Datenschutz & Europa**. Anbieter, Nutzung und Merkliste filtern beide Ansichten; der Tarifname öffnet die vollständigen Angaben mit öffentlichen Belegen pro Feld. `checkedAt` erst nach Prüfung des gesamten Katalogs ändern und fehlende Angaben ausdrücklich offenlassen. Nach 30 Tagen warnt die Seite; sie zeigt keine Live-Preise.
