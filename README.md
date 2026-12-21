# LLMwatcher

Vergleichsportal für KI-Sprachmodelle – **Webseite und Android-App** aus denselben Daten. Führt die großen, laufend gepflegten Vergleichsportale zusammen und stellt **Cloud-Modelle und lokal betreibbare (offene) Modelle** nebeneinander: Benchmarks, Preise, Kontext, Speicherbedarf und geschätztes Tempo auf gängiger Hardware.

Öffentliches Projekt. Die Webseite ist über GitHub Pages erreichbar, die Android-App wird als Pre-release über GitHub Releases verteilt.

## Online-Zugang

**Webseite (Modellvergleich und KI-Abos):** https://msalexgh.github.io/LLMwatcher/ — GitHub Pages liefert den Zweig `main` direkt aus, wie bei den anderen Projekten. Die Design-Entwürfe liegen als `design-dashboard.html` und `design-abos.html` daneben und sind nicht der Einstieg.

Die Android-App liest ihre Daten standardmäßig von `https://msalexgh.github.io/LLMwatcher/data/watcher.json`, also aus derselben Datei wie die Webseite. Der in der App eingebaute Stand dient offline und als Rückfall. Layout- und Bedienänderungen der App brauchen weiterhin eine neue APK; über die Daten ändern sich nur Inhalte.

## Lokale Vorschau und Entwicklung

Die folgenden Aufrufe sind nur für die lokale Entwicklung im ausgecheckten Projekt gedacht.

| Aufgabe | Aufruf |
|---|---|
| Modelldaten neu abrufen und prüfen | `Aktualisieren.cmd` (ruft die Modellquellen ab, schreibt `web\data\watcher.json` und `watcher.js` sowie das App-Asset, startet die Datenprüfung; veröffentlicht nichts) |
| Bestehende Modellübersicht lokal ansehen | `Vorschau.cmd` im Projektordner starten |
| KI-Abos vergleichen | Auf der Webseite **KI-Abos** öffnen oder direkt `web\abos.html` aufrufen |
| Design-Dashboard lokal ansehen | `Design-Dashboard.cmd` im Projektordner starten. Direkt als Datei geöffnet funktionieren die Entwürfe mit dem eingebauten Datenstand, aber ohne Preisabruf. |
| Neuen Abo-Vergleich ausprobieren | Im **Design-Dashboard → KI-Abos** oder `web\design-abos.html`: alle Angebote filtern, bis zu sechs Tarife nebeneinanderstellen, Modelle oder Preis zuerst. Kurzwerte und feinere Datenschutzzeilen sind in `web\data\abo-compare.js` gepflegt; die vollständigen Tarifdaten kommen weiter aus `web\data\abos.js`. |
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
Teilwerte (Intelligence Index, Text-Arena, Epoch ECI und Vals Index) werden linear angeglichen, je Quelle gemittelt und auf 0 bis 100 skaliert. Modelle mit nur einem Teilwert sind in der Detail-/Vergleichsansicht mit „≈“ gekennzeichnet und fehlen in der Qualitätsrangliste. Details: Webseite → „Quellen & Methode“ und `docs\DATENMODELL.md`.

Auf der Web-Übersicht trennt **Rangliste nach Qualität** den Anwendungsbereich von der konkreten Kennzahl. Die Erklärung und Quelle stehen direkt an der Auswahl; der Vergleich stellt die Bereiche für bis zu vier Modelle nebeneinander. Visuell meint Bild- und Dokumentverständnis; Design & Web bewertet erzeugte Oberflächen. Voice zeigt die Datenlücke und verweist auf getrennte externe Vergleiche für Spracherkennung und Sprachausgabe. Es werden keine Audio-Qualitätswerte aus Modellmerkmalen abgeleitet.

## Grenzen
* Lokal-Tempo und Speicherbedarf sind **Schätzungen** aus Parameterzahl und Speicherbandbreite, keine Messungen.
* Der Watcher-Index ist nur innerhalb eines Datenstands vergleichbar.

## Aktualisierung: Modelle und KI-Abos

- **Modelle:** Die Android-App holt beim Start bzw. Fortsetzen den Datenstand der Webseite (`data/watcher.json` über GitHub Pages), wenn ihr lokaler Stand älter als sechs Stunden ist. Das ist kein neuer Abruf bei den Benchmarkportalen, sondern der zuletzt veröffentlichte Stand der Webseite. Eine eigene Adresse lässt sich unter Einstellungen eintragen. Der tägliche Quellenabruf um **04:17 UTC** ist in `docs\daten-workflow.yml` vorbereitet, aber auf GitHub **nicht aktiv**; bis dahin gilt der Stand, der zuletzt mit `Aktualisieren.cmd` erzeugt und veröffentlicht wurde (zuletzt 11.12.2026). Für die Aktivierung braucht GitHub die Berechtigung für Workflow-Dateien.
- **KI-Abos:** Eigener, auch offline lesbarer Datensatz in `web\data\abos.js`; nicht Bestandteil von `Aktualisieren.cmd`, `watcher.json` oder der Android-App. Die Tabelle hat zwei Ansichten: **Tarife** und **Datenschutz & Europa**. Anbieter, Nutzung und Merkliste filtern beide Ansichten; der Tarifname öffnet die vollständigen Angaben mit öffentlichen Belegen pro Feld. `checkedAt` erst nach Prüfung des gesamten Katalogs ändern und fehlende Angaben ausdrücklich offenlassen. Nach 30 Tagen warnt die Seite; sie zeigt keine Live-Preise.

Im **Design-Dashboard** lädt die lokale HTTP-Vorschau beim Öffnen und bei sichtbarer Seite regelmäßig nach:

- **API-Preise (5 Minuten):** OpenRouter-Katalogpreise in USD pro Million Eingabe-/Ausgabetoken. Nur exakte OpenRouter-Modellvarianten aus dem vorhandenen Benchmark-Datensatz; keine Suche nach dem günstigsten einzelnen API-Anbieter. Bei Ausfall greift die Ansicht auf den klar datierten Preisstand zurück. Benchmarks und Modellprofile behalten ihr eigenes Datum.
- **Abo-Preise (15 Minuten):** Google AI Plus, Pro, Ultra 5× und 20× laut österreichischer Anbieterseite; Claude Pro, Max und Ultra laut deutschsprachiger Anbieterpreisseite in USD. Nur klar zugeordnete Monatslistenpreise, keine persönlichen Checkout-, App-Store- oder Firmenvertragspreise. Ohne eindeutige Zuordnung bleibt der redaktionelle Preis mit Originalquelle verfügbar.
- **Produktinfos (6 Stunden):** Ausgewählte öffentliche Preis-, Modell-, Verbrauchs- und Datenschutzseiten auf geänderten Seitentext prüfen. Der erste Abruf setzt den Vergleichsstand, nicht den Katalogstand. Hinweise ersetzen keine fachliche Prüfung der Preise, Limits oder Vertragsbedingungen. Gespeichert werden nur Fingerabdrücke und Zeitpunkte unter `%LOCALAPPDATA%\LLMwatcher\abo-quellen-v1.json` (bzw. in `LLMWATCHER_STATE`).

Diese Abrufe laufen auf Anfrage über den Vorschau-Server; kein dauerhaft laufender Dienst und kein Ersatz für den ausstehenden GitHub-Benchmark-Job.
