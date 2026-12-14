# LLMwatcher – Datenmodell (`watcher.json`, Schema 1)

Eine Datei, erzeugt von `pipeline\build.mjs`, gelesen von Webseite (`web\data\watcher.js`, gleicher Inhalt als `window.WATCHER=…`) und App (`app-src\assets\watcher.json`). Alle Felder ausser `schema`, `generatedAt`, `models[].id/name/org/open/scores/sources` können `null` sein oder fehlen. Fehlende Werte heissen „nicht gemessen“, niemals 0.

## Wurzel
| Feld | Bedeutung |
|---|---|
| `schema` | immer `1`; die App lehnt andere Werte ab |
| `generatedAt` | ISO-Zeitstempel der Erzeugung |
| `cutoffRelease` | frühestes Veröffentlichungsdatum der gelisteten Modelle (`2025-01-01`) |
| `calibration` | `reference` (Referenzkennzahl, z. B. `aa_ii`), `components[id] = {n, scale, offset}` (Teilwert → Referenzskala: `offset + scale * wert`), `normalization[watcher|watcher_coding] = {lo, hi, n}` (Referenzskala → 0..100: `100*(v-lo)/(hi-lo)`, nie unter 0) |
| `metrics` | Katalog: `id → {label, short, src, group, fmt (Nachkommastellen), unit?, desc?}`; `group` ∈ composite, index, arena, bench, design |
| `sourceLabels` | `src-id → Anzeigename` |
| `sources[]` | `{id, name, url, kind, license, status, fetchedAt, dataDate, records, note}`; `status` ∈ ok, via (über OpenRouter bezogen), stale (Zwischenspeicher), skipped (ohne API-Schlüssel), error |
| `rejectedSources[]` | `{id, name, url, reason}` – geprüft, aber nicht verwendet |
| `hardware[]` | `{id, name, kind, memGb, usableGb, bwGbs, powerW}` Geräte-Voreinstellungen |
| `localModel` | `{efficiency, overheadGb, gbPerB:{q4,q8,bf16}}` Konstanten der Lokal-Schätzung |
| `counts` | Zähler (Modelle, offen, Cloud, nicht zugeordnete Namen) |
| `models[]` | siehe unten, absteigend nach `scores.watcher` |

## Modell
| Feld | Bedeutung |
|---|---|
| `id` | stabiler Slug (Anbieter-Name) |
| `name`, `org`, `country?` | Anzeigename, Anbieter |
| `release?` | ISO-Datum `YYYY-MM-DD` |
| `open` | `true` = offene Gewichte (lokal betreibbar), sonst Cloud |
| `license?`, `licenseKind?` | Lizenztext (HF-Modellkarte); `permissiv` / `eingeschränkt` / `unbekannt` |
| `accessibility?` | Epoch-Einstufung, z. B. „Open weights (unrestricted)“ |
| `context?`, `maxOutput?` | Token |
| `modalities?`, `caps?` | Eingabearten; `{tools, reasoning, structured, vision}` |
| `price?` | USD je 1 Mio. Token: `{in, out, cacheRead?, blended}`; `blended = (3*in + out)/4` |
| `speed?` | `{tps?, ttft?}` nur mit Artificial-Analysis-API-Schlüssel |
| `scores` | `metric-id → Zahl`; enthält auch die berechneten `watcher` und `watcher_coding` (0..100) |
| `composite` | `{watcher: n, watcher_coding: n}` = Anzahl **unabhängiger Quellen** (AA, LMArena, Epoch), aus denen der Wert stammt; **n ≥ 2 = aussagekräftig** („rankable“), n = 1 mit „≈“ kennzeichnen und nicht in „Bestes Modell“-Auswertungen verwenden |
| `arena?` | `{votes, rank}` LMArena Text |
| `local?` | nur offene Modelle mit bekannter Grösse: `{paramsB, weightsB, activeB?, q4Gb, q8Gb, bf16Gb, activeQ4Gb, ollama[{tag,sizeGb,context,pulls,url}], hf?{id,downloads,likes,license}}` |
| `links` | `{openrouter?, hf?, aa?}` |
| `sources` | `src-id`-Liste, aus denen Werte stammen |

## Watcher-Index (Kurzfassung)
Teilwerte Intelligence Index (AA), LMArena-Elo, Epoch ECI werden linear auf die AA-Skala umgerechnet (`calibration.components`), gemittelt – erst je Quelle, dann über die Quellen (bei weniger als zwei Quellen kommen GPQA, SimpleBench, SciCode aus Epoch dazu, sofern Epoch noch nicht beteiligt ist) und mit `calibration.normalization` auf 0..100 gebracht. `watcher_coding` nutzt LMArena Coding, SWE-bench Verified, Terminal-Bench, DeepSWE. Die Zahlen sind nur innerhalb eines Datenstands vergleichbar.

## Lokal-Schätzung (muss in Web und App identisch sein)
```
fit(model, hw, quant):                      // quant ∈ q4 | q8 | bf16
  weights  = local.{q4Gb|q8Gb|bf16Gb}       // fehlt → "Grösse unbekannt"
  need     = weights + localModel.overheadGb
  ok       = need <= hw.usableGb
  activeGb = local.activeB ? local.activeB * gbPerB[quant] : weights
  tps      = min(200, localModel.efficiency * hw.bwGbs / max(activeGb, 0.1))
  usage    = need / hw.usableGb
```
Eigene Hardware: `usableGb = Speicher * 0.9`, Bandbreite frei wählbar, `powerW = 300`.

## Auswertungen der Übersicht
* `rankable(m)` = `scores.watcher != null && composite.watcher >= 2`
* Bestes Modell / bestes Cloud-Modell / bestes offenes Modell = höchster `scores.watcher` unter den rankable Modellen der Gruppe.
* Bestes lokal = bestes offenes rankable Modell mit `fit(...).ok` auf der gewählten Hardware.
* Hardware-Nutzen: je Gerät das beste offene rankable Modell, das passt.
* Verlauf: nach `release` sortiert, jeweils neue Rekorde von Cloud / offen / lokal (Gerät) – Stufenlinie.
* Kostenrechnung: lokal je 1 Mio. erzeugte Token = `(powerW/1000) * (1e6/tps/3600) * Strompreis(€/kWh)`; Cloud = `price.blended * USD→€` (gemischt 3:1).
