/**
 * Katalog aller Kennzahlen. Wird in watcher.json mitgeliefert, damit Webseite und App
 * Spalten, Einheiten, Quellen und Erklaerungen aus einer Stelle beziehen.
 * group: composite | index | arena | arena2 | bench | rebench | eqbench | vals | design
 */
const P = '%';
const bench = (label, short, desc) => ({ label, short, src: 'epoch', group: 'bench', fmt: 1, unit: P, desc });

export const METRICS = {
  watcher: { label: 'Watcher-Index', short: 'Watcher', src: 'watcher', group: 'composite', fmt: 1, desc: 'Gesamtwert aus Artificial-Analysis-Index, LMArena-Elo, Epoch ECI und Vals Index, auf die AA-Skala kalibriert (nur vorhandene Quellen), dann auf 0 bis 100 skaliert.' },
  watcher_coding: { label: 'Watcher-Coding', short: 'Coding', src: 'watcher', group: 'composite', fmt: 1, desc: 'Coding-Wert aus LMArena Coding, SWE-bench Verified, SWE-rebench, Terminal-Bench und DeepSWE, auf die AA-Skala kalibriert.' },

  aa_ii: { label: 'Intelligence Index', short: 'AA Index', src: 'aa', group: 'index', fmt: 0, desc: 'Artificial Analysis Intelligence Index (zusammengesetzter Intelligenzwert).' },
  aa_finance: { label: 'Finanzen & Buchhaltung', short: 'Finanzen', src: 'aa', group: 'index', fmt: 0 },
  aa_strategy: { label: 'Strategie & Betrieb', short: 'Strategie', src: 'aa', group: 'index', fmt: 0 },
  aa_legal: { label: 'Recht', short: 'Recht', src: 'aa', group: 'index', fmt: 0 },
  aa_health: { label: 'Medizin & Gesundheit', short: 'Medizin', src: 'aa', group: 'index', fmt: 0 },
  aa_engineering: { label: 'Ingenieurwesen', short: 'Technik', src: 'aa', group: 'index', fmt: 0 },
  aa_economics: { label: 'Wirtschaft', short: 'Wirtschaft', src: 'aa', group: 'index', fmt: 0 },
  aa_openness: { label: 'Offenheit', short: 'Offenheit', src: 'aa', group: 'index', fmt: 0, desc: 'AA Openness Index: wie offen Gewichte, Daten und Methodik sind.' },

  vals_index: { label: 'Vals Index', short: 'Vals', src: 'vals', group: 'vals', fmt: 1, desc: 'Vals Index: Genauigkeit bei praxisnahen Fach- und Unternehmensaufgaben (Vals AI).' },

  arena_text: { label: 'Text-Arena', short: 'Arena Elo', src: 'lmarena', group: 'arena', fmt: 0, desc: 'LMArena-Elo aus menschlichen Blindabstimmungen (Text, gesamt, mit Stilkontrolle).' },
  arena_coding: { label: 'Arena Coding', short: 'Coding Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_math: { label: 'Arena Mathe', short: 'Mathe Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_hard: { label: 'Arena Schwere Prompts', short: 'Hard Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_creative: { label: 'Arena Kreatives Schreiben', short: 'Kreativ Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_instruction: { label: 'Arena Anweisungen befolgen', short: 'Anweisung Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_long: { label: 'Arena Lange Anfragen', short: 'Lang Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_multiturn: { label: 'Arena Mehrere Runden', short: 'Dialog Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_expert: { label: 'Arena Experten-Fragen', short: 'Experten Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_german: { label: 'Arena Deutsch', short: 'Deutsch Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_english: { label: 'Arena Englisch', short: 'Englisch Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_non_english: { label: 'Arena Nicht-Englisch', short: 'Nicht-Engl. Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_french: { label: 'Arena Französisch', short: 'Franz. Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_spanish: { label: 'Arena Spanisch', short: 'Span. Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_russian: { label: 'Arena Russisch', short: 'Russ. Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_polish: { label: 'Arena Polnisch', short: 'Poln. Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_chinese: { label: 'Arena Chinesisch', short: 'Chin. Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_ind_software: { label: 'Arena Software & IT', short: 'Software Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_ind_science: { label: 'Arena Naturwissenschaft & Sozialwissenschaft', short: 'Wissensch. Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_ind_medicine: { label: 'Arena Medizin & Gesundheit', short: 'Medizin Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_ind_legal: { label: 'Arena Recht & Verwaltung', short: 'Recht Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_ind_business: { label: 'Arena Wirtschaft & Finanzen', short: 'Business Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_ind_media: { label: 'Arena Medien, Unterhaltung & Sport', short: 'Medien Elo', src: 'lmarena', group: 'arena', fmt: 0 },
  arena_ind_writing: { label: 'Arena Schreiben & Literatur', short: 'Schreiben Elo', src: 'lmarena', group: 'arena', fmt: 0 },

  arena_webdev: { label: 'WebDev-Arena', short: 'WebDev Elo', src: 'lmarena', group: 'arena2', fmt: 0, desc: 'Menschliche Abstimmung über erzeugte Webanwendungen.' },
  arena_vision: { label: 'Vision-Arena', short: 'Vision Elo', src: 'lmarena', group: 'arena2', fmt: 0, desc: 'Bilder verstehen (mit Stilkontrolle).' },
  arena_search: { label: 'Such-Arena', short: 'Suche Elo', src: 'lmarena', group: 'arena2', fmt: 0, desc: 'Modelle mit Websuche.' },
  arena_document: { label: 'Dokument-Arena', short: 'Dokument Elo', src: 'lmarena', group: 'arena2', fmt: 0, desc: 'Fragen zu hochgeladenen Dokumenten.' },
  arena_factual: { label: 'Faktentreue-Arena', short: 'Fakten Elo', src: 'lmarena', group: 'arena2', fmt: 0, desc: 'Abstimmung über sachliche Richtigkeit.' },
  arena_agent: { label: 'Agent-Arena', short: 'Agent', src: 'lmarena', group: 'arena2', fmt: 1, unit: P, desc: 'Erfolgswert echter Agenten-Sitzungen (mal 100).' },
  arena_agent_work: { label: 'Agent Arbeit', short: 'Agent Arbeit', src: 'lmarena', group: 'arena2', fmt: 0, desc: 'Agenten-Fähigkeitsindex für Büro- und Wissensarbeit.' },
  arena_agent_code: { label: 'Agent Code', short: 'Agent Code', src: 'lmarena', group: 'arena2', fmt: 0, desc: 'Agenten-Fähigkeitsindex für Programmieraufgaben.' },
  arena_agent_chat: { label: 'Agent Dialog', short: 'Agent Dialog', src: 'lmarena', group: 'arena2', fmt: 0, desc: 'Agenten-Fähigkeitsindex für Gespräche.' },

  eci: { label: 'Epoch Capabilities Index', short: 'Epoch ECI', src: 'epoch', group: 'bench', fmt: 0, desc: 'Epoch AI Capabilities Index: ein Fähigkeitswert aus vielen Benchmarks.' },
  gpqa: bench('GPQA Diamond', 'GPQA', 'Naturwissenschaftliche Fragen auf Expertenniveau.'),
  hle: bench('Humanity\'s Last Exam', 'HLE', 'Sehr schwere Fragen aus vielen Fachgebieten.'),
  simpleqa: bench('SimpleQA Verified', 'SimpleQA', 'Faktenfragen mit eindeutiger Antwort (wenig Halluzination).'),
  aime: bench('AIME-Wettbewerbsmathematik (OTIS Mock)', 'AIME', 'Aufgaben im Stil der AIME-Mathematikwettbewerbe.'),
  frontiermath: bench('FrontierMath (Stufe 1-3)', 'FrontierMath'),
  frontiermath_t4: bench('FrontierMath (Stufe 4)', 'FrontierMath 4', 'Die schwersten FrontierMath-Aufgaben.'),
  proofbench: bench('ProofBench', 'ProofBench', 'Mathematische Beweise schreiben.'),
  critpt: bench('CritPt', 'CritPt', 'Physik-Forschungsaufgaben.'),
  enigmaeval: bench('EnigmaEval', 'EnigmaEval', 'Komplexe Rätselaufgaben.'),
  arc_agi2: bench('ARC-AGI-2', 'ARC-AGI-2'),
  arc_agi1: bench('ARC-AGI-1', 'ARC-AGI-1'),
  simplebench: bench('SimpleBench', 'SimpleBench'),
  chess: bench('Schachaufgaben', 'Schach', 'Schachpuzzles lösen.'),
  mystery: bench('Mystery-Game-Puzzles', 'Mystery', 'Logikrätsel.'),
  vpct: bench('VPCT', 'VPCT', 'Visuell-physikalisches Verständnis.'),
  dtbench: bench('DTBench', 'DTBench', 'Entscheidungstheorie-Aufgaben.'),
  fictionlive: bench('Fiction.LiveBench (120k)', 'Fiction 120k', 'Lange Geschichten verstehen (120.000 Token Kontext).'),
  swe_verified: bench('SWE-bench Verified', 'SWE-bench', 'Echte GitHub-Fehler selbständig beheben.'),
  terminal_bench: bench('Terminal-Bench', 'Terminal', 'Aufgaben im Kommandozeilen-Terminal.'),
  deepswe: bench('DeepSWE', 'DeepSWE'),
  frontierswe: bench('FrontierSWE', 'FrontierSWE', 'Große Software-Entwicklungsaufgaben.'),
  frontiercode: bench('FrontierCode', 'FrontierCode', 'Anspruchsvolle Programmieraufgaben.'),
  cursorbench: bench('CursorBench', 'CursorBench', 'Programmieren im Editor (Cursor).'),
  gso: bench('GSO-Bench', 'GSO', 'Software schneller machen (Optimierung).'),
  mirrorcode: bench('MirrorCode', 'MirrorCode', 'Programme nachbauen.'),
  ebr: bench('EBR-bench', 'EBR', 'Fehlersuche und Reparatur.'),
  scicode: bench('SciCode', 'SciCode'),
  weirdml: bench('WeirdML v3', 'WeirdML'),
  ale: { label: 'ALE-Bench', short: 'ALE', src: 'epoch', group: 'bench', fmt: 0, desc: 'Optimierungsaufgaben im Wettbewerbsstil (Punktzahl).' },
  apex_agents: bench('APEX-Agents', 'APEX'),
  osworld2: bench('OSWorld 2.0', 'OSWorld 2', 'Computer wie ein Mensch bedienen.'),
  osworld: { label: 'OSWorld', short: 'OSWorld', src: 'epoch', group: 'bench', fmt: 1, unit: P, desc: 'Computer wie ein Mensch bedienen (erste Version).' },
  gdpval: bench('GDPval', 'GDPval', 'Anteil der Aufgaben, in denen die Antwort einer Fachkraft mindestens ebenbürtig ist.'),
  rli: bench('Remote Labor Index', 'RLI', 'Bezahlte Freelancer-Aufträge erledigen.'),
  clbench: bench('CL-bench', 'CL-bench', 'Aus langem Kontext neues Wissen anwenden.'),
  deepresearch: bench('DeepResearch Bench', 'DeepResearch', 'Recherchebericht schreiben.'),
  balrog: bench('BALROG', 'BALROG', 'Textspiele und Spielwelten.'),
  posttrainbench: bench('PostTrainBench', 'PostTrain', 'Selbst ein Modell nachtrainieren.'),
  lmca: { label: 'LMCA', short: 'LMCA', src: 'epoch', group: 'bench', fmt: 1, desc: 'LMCA-Wertung (Punkte, höher ist besser).' },
  cybench: bench('Cybench', 'Cybench', 'IT-Sicherheitsaufgaben (CTF).'),
  forecast: { label: 'ForecastBench', short: 'Forecast', src: 'epoch', group: 'bench', fmt: 1, desc: 'Vorhersagen treffen (Punkte, höher ist besser).' },
  vending: { label: 'Vending-Bench 2', short: 'Vending', src: 'epoch', group: 'bench', fmt: 0, unit: ' $', desc: 'Einen Verkaufsautomaten über Monate betreiben (Endvermögen in US-Dollar).' },
  metr_horizon: { label: 'METR Zeithorizont', short: 'METR', src: 'epoch', group: 'bench', fmt: 0, unit: ' min', desc: 'Aufgabenlänge (Minuten Menschenarbeit), die das Modell zu 50 % schafft.' },

  swe_rebench: { label: 'SWE-rebench', short: 'SWE-rebench', src: 'swerebench', group: 'rebench', fmt: 1, unit: P, desc: 'Anteil gelöster Aufgaben auf frischen GitHub-Fehlern, die nicht im Training vorkommen konnten.' },
  eq_elo: { label: 'EQ-Bench 4 (Elo)', short: 'EQ-Bench', src: 'eqbench', group: 'eqbench', fmt: 0, desc: 'Emotionale Intelligenz in schwierigen Gesprächen, Elo aus Paarvergleichen von KI-Richtern.' },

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
  watcher: ['aa_ii', 'arena_text', 'eci', 'vals_index'],
  // Ergänzung für Modelle, die in weniger als zwei Hauptquellen vorkommen (v. a. kleine lokale Modelle).
  watcher_fallback: ['gpqa', 'simplebench', 'scicode'],
  watcher_coding: ['arena_coding', 'swe_verified', 'swe_rebench', 'terminal_bench', 'deepswe'],
};

export const SOURCE_LABELS = {
  aa: 'Artificial Analysis',
  openrouter: 'OpenRouter',
  lmarena: 'LMArena',
  epoch: 'Epoch AI',
  designarena: 'Design Arena',
  swerebench: 'SWE-rebench',
  eqbench: 'EQ-Bench',
  vals: 'Vals AI',
  huggingface: 'Hugging Face',
  ollama: 'Ollama',
  watcher: 'LLMwatcher (berechnet)',
};