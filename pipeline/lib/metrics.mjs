/**
 * Katalog aller Kennzahlen. Wird in radar.json mitgeliefert, damit Webseite und App
 * Spalten, Einheiten, Quellen und Erklaerungen aus einer Stelle beziehen.
 * group: composite | index | arena | bench | design
 */
export const METRICS = {
  radar: { label: 'Radar-Index', short: 'Radar', src: 'radar', group: 'composite', fmt: 1, desc: 'Gesamtwert aus Artificial-Analysis-Index, LMArena-Elo und Epoch ECI, auf die AA-Skala kalibriert (nur vorhandene Quellen).' },
  radar_coding: { label: 'Radar-Coding', short: 'Coding', src: 'radar', group: 'composite', fmt: 1, desc: 'Coding-Wert aus LMArena Coding, SWE-bench Verified, Terminal-Bench und DeepSWE, auf die AA-Skala kalibriert.' },

  aa_ii: { label: 'Intelligence Index', short: 'AA Index', src: 'aa', group: 'index', fmt: 0, desc: 'Artificial Analysis Intelligence Index (zusammengesetzter Intelligenzwert).' },
  aa_finance: { label: 'Finanzen & Buchhaltung', short: 'Finanzen', src: 'aa', group: 'index', fmt: 0 },
  aa_strategy: { label: 'Strategie & Betrieb', short: 'Strategie', src: 'aa', group: 'index', fmt: 0 },
  aa_legal: { label: 'Recht', short: 'Recht', src: 'aa', group: 'index', fmt: 0 },
  aa_health: { label: 'Medizin & Gesundheit', short: 'Medizin', src: 'aa', group: 'index', fmt: 0 },
  aa_engineering: { label: 'Ingenieurwesen', short: 'Technik', src: 'aa', group: 'index', fmt: 0 },
  aa_economics: { label: 'Wirtschaft', short: 'Wirtschaft', src: 'aa', group: 'index', fmt: 0 },
  aa_openness: { label: 'Offenheit', short: 'Offenheit', src: 'aa', group: 'index', fmt: 0, desc: 'AA Openness Index: wie offen Gewichte, Daten und Methodik sind.' },

  arena_text: { label: 'Text-Arena', short: 'Arena Elo', src: 'lmarena', group: 'arena', fmt: 0, desc: 'LMArena-Elo aus menschlichen Blindabstimmungen (Text, gesamt).' },
  arena_coding: { label: 'Arena Coding', short: 'Coding Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_math: { label: 'Arena Mathe', short: 'Mathe Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_hard: { label: 'Arena Schwere Prompts', short: 'Hard Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_creative: { label: 'Arena Kreatives Schreiben', short: 'Kreativ Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_instruction: { label: 'Arena Anweisungen befolgen', short: 'Anweisung Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_long: { label: 'Arena Lange Anfragen', short: 'Lang Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_multiturn: { label: 'Arena Mehrere Runden', short: 'Dialog Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_german: { label: 'Arena Deutsch', short: 'Deutsch Elo', src: 'lmarena', group: 'arena', fmt: 0 },

  eci: { label: 'Epoch Capabilities Index', short: 'Epoch ECI', src: 'epoch', group: 'bench', fmt: 0, desc: 'Epoch AI Capabilities Index: ein Fähigkeitswert aus vielen Benchmarks.' },
  gpqa: { label: 'GPQA Diamond', short: 'GPQA', src: 'epoch', group: 'bench', fmt: 1, unit: '%', desc: 'Naturwissenschaftliche Fragen auf Expertenniveau.' },
  hle: { label: 'Humanity\'s Last Exam', short: 'HLE', src: 'epoch', group: 'bench', fmt: 1, unit: '%', desc: 'Sehr schwere Fragen aus vielen Fachgebieten.' },
  swe_verified: { label: 'SWE-bench Verified', short: 'SWE-bench', src: 'epoch', group: 'bench', fmt: 1, unit: '%', desc: 'Echte GitHub-Fehler selbständig beheben.' },
  terminal_bench: { label: 'Terminal-Bench', short: 'Terminal', src: 'epoch', group: 'bench', fmt: 1, unit: '%', desc: 'Aufgaben im Kommandozeilen-Terminal.' },
  frontiermath: { label: 'FrontierMath (Stufe 1-3)', short: 'FrontierMath', src: 'epoch', group: 'bench', fmt: 1, unit: '%' },
  arc_agi2: { label: 'ARC-AGI-2', short: 'ARC-AGI-2', src: 'epoch', group: 'bench', fmt: 1, unit: '%' },
  simplebench: { label: 'SimpleBench', short: 'SimpleBench', src: 'epoch', group: 'bench', fmt: 1, unit: '%' },
  deepswe: { label: 'DeepSWE', short: 'DeepSWE', src: 'epoch', group: 'bench', fmt: 1, unit: '%' },
  scicode: { label: 'SciCode', short: 'SciCode', src: 'epoch', group: 'bench', fmt: 1, unit: '%' },
  apex_agents: { label: 'APEX-Agents', short: 'APEX', src: 'epoch', group: 'bench', fmt: 1, unit: '%' },
  weirdml: { label: 'WeirdML v3', short: 'WeirdML', src: 'epoch', group: 'bench', fmt: 1, unit: '%' },
  metr_horizon: { label: 'METR Zeithorizont', short: 'METR', src: 'epoch', group: 'bench', fmt: 0, unit: ' min', desc: 'Aufgabenlänge (Minuten Menschenarbeit), die das Modell zu 50 % schafft.' },

  design_website: { label: 'Design Arena Website', short: 'Design Web', src: 'designarena', group: 'design', fmt: 0 },
  design_uicomponent: { label: 'Design Arena UI-Komponenten', short: 'Design UI', src: 'designarena', group: 'design', fmt: 0 },
  design_gamedev: { label: 'Design Arena Spiele', short: 'Design Spiele', src: 'designarena', group: 'design', fmt: 0 },
  design_3d: { label: 'Design Arena 3D', short: 'Design 3D', src: 'designarena', group: 'design', fmt: 0 },
  design_fullstack: { label: 'Design Arena Fullstack (Agenten)', short: 'Design Fullstack', src: 'designarena', group: 'design', fmt: 0 },
  design_androidnative: { label: 'Design Arena Android (Agenten)', short: 'Design Android', src: 'designarena', group: 'design', fmt: 0 },
};

// Welche Design-Arena-Kategorien aus OpenRouter uebernommen werden.
export const DESIGN_MAP = {
  'models.website': 'design_website',
  'models.uicomponent': 'design_uicomponent',
  'models.gamedev': 'design_gamedev',
  'models.3d': 'design_3d',
  'agents.fullstack': 'design_fullstack',
  'agents.androidnative': 'design_androidnative',
};

/** Komponenten der zusammengesetzten Werte (alle auf die Referenzskala kalibriert). */
export const COMPOSITES = {
  radar: ['aa_ii', 'arena_text', 'eci'],
  // Ergänzung für Modelle, die in weniger als zwei Hauptquellen vorkommen (v. a. kleine lokale Modelle).
  radar_fallback: ['gpqa', 'simplebench', 'scicode'],
  radar_coding: ['arena_coding', 'swe_verified', 'terminal_bench', 'deepswe'],
};

export const SOURCE_LABELS = {
  aa: 'Artificial Analysis',
  openrouter: 'OpenRouter',
  lmarena: 'LMArena',
  epoch: 'Epoch AI',
  designarena: 'Design Arena',
  huggingface: 'Hugging Face',
  ollama: 'Ollama',
  radar: 'Radar (berechnet)',
};
