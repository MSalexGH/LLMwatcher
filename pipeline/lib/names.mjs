/**
 * Namensnormalisierung: dasselbe Modell heisst in jeder Quelle anders
 * ("anthropic/claude-opus-4.5", "Claude Opus 4.5 (High)", "claude-opus-4-5-20251101_max").
 * Es entstehen zwei Schluessel:
 *   strict  - Reihenfolge bleibt, Datum/Aufwand/Rauschen entfernt
 *   loose   - zusaetzlich ohne "thinking"/"reasoning", Tokens sortiert
 */
const EFFORT = new Set(['low', 'medium', 'high', 'xhigh', 'max', 'minimal', 'none', 'unknown', 'default', 'auto', 'extended', 'promax']);
const NOISE = new Set([
  'latest', 'preview', 'exp', 'experimental', 'instruct', 'it', 'chat', 'fp8', 'fp4', 'bf16', 'int4', 'int8',
  'awq', 'gptq', 'gguf', 'free', 'batch', 'nitro', 'tee', 'online', 'beta', 'new', 'official', 'api', 'vllm',
  'fallback', 'pre', 'release', 'together', 'fireworks',
]);
const LOOSE_DROP = new Set(['thinking', 'think', 'reasoning', 'reasoner', 'non']);

function fold(raw) {
  return String(raw ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function tokenize(raw) {
  let s = fold(raw).replace(/_/g, ' ');
  s = s.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ');
  if (s.includes('/')) s = s.slice(s.lastIndexOf('/') + 1);
  s = s.replace(/^[^:]{2,30}:\s+/, '');
  s = s.replace(/:[a-z0-9._-]+$/, '');
  s = s.replace(/\b20\d{2}-\d{2}-\d{2}\b/g, ' ').replace(/\b20\d{6}\b/g, ' ');
  s = s.replace(/\bpro(xhigh|unknown|medium|high|low|max)\b/g, 'pro $1');
  s = s.replace(/(^|\s)\d+k(?=\s|$)/g, ' ');
  s = s.replace(/(\d)p(\d)/g, '$1-$2');
  s = s.replace(/(\d)\.(\d)/g, '$1-$2');
  s = s.replace(/[^a-z0-9]+/g, ' ');
  s = s.replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2');
  const raw2 = s.split(' ').filter(Boolean);
  return raw2.filter((t) => !EFFORT.has(t) && !NOISE.has(t) && !/^2[4-6](0[1-9]|1[0-2])$/.test(t) && !/^2[4-6](0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(t));
}

/** Aus Kennungen wie "qwen3-4b-instruct-2507_none" einen lesbaren Anzeigenamen machen. */
export function prettyName(raw) {
  const t = String(raw)
    .replace(/^.*\//, '')
    .replace(/_/g, ' ')
    .replace(/(^|\s)\d+k(?=\s|$)/gi, ' ')
    .split(/[\s-]+/)
    .filter((x) => x && !EFFORT.has(x.toLowerCase()) && !['fallback', 'pre', 'release'].includes(x.toLowerCase()) && !/^\d{6,8}$/.test(x));
  return t
    .map((x, i) => {
      const l = x.toLowerCase();
      if (['gpt', 'glm', 'oss', 'vl', 'ai'].includes(l)) return l.toUpperCase();
      if (/^\d+(\.\d+)?[bm]$/i.test(x)) return x.toUpperCase();
      if (/^a\d+(\.\d+)?b$/i.test(x)) return x.toUpperCase();
      if (/^\d/.test(x)) return x;
      return x[0].toUpperCase() + x.slice(1);
    })
    .join(' ')
    .replace(/(\d) (\d)\b/g, '$1.$2');
}

export const looksLikeSlug = (n) => !/\s/.test(n) && /[-_]/.test(n);

const SAFE_ORG_TOKENS = new Set(['anthropic', 'openai', 'google', 'amazon', 'microsoft', 'nvidia', 'meta', 'ibm', 'cohere', 'xai', 'baidu', 'tencent', 'xiaomi', 'bytedance', 'moonshot', 'alibaba', 'zhipu', 'deepmind']);

export function keysOf(raw) {
  const t = tokenize(raw);
  const strict = t.join('-');
  const loose = t.filter((x) => !LOOSE_DROP.has(x)).sort().join('-');
  let b = t.filter((x) => !LOOSE_DROP.has(x) && !SAFE_ORG_TOKENS.has(x));
  if (b.length > 2 && b.at(-2) === '1' && b.at(-1) === '0') b = b.slice(0, -2);
  const bare = b.sort().join('-');
  return { strict, loose, bare };
}

/** Parameter aus dem Namen: "35B-A3B" -> {total: 35, active: 3}; "7b" -> {total: 7}. */
export function paramsFromName(raw) {
  const s = fold(raw).replace(/(\d),(\d)/g, '$1.$2');
  const totals = [...s.matchAll(/(?<![a-z0-9.])(\d+(?:\.\d+)?)\s*([bm])(?![a-z0-9])/g)]
    .map((m) => (m[2] === 'm' ? { v: Number(m[1]) / 1000, small: Number(m[1]) < 50 } : { v: Number(m[1]), small: false }))
    .filter((x) => !x.small && x.v > 0);
  const active = s.match(/(?<![a-z0-9])a(\d+(?:\.\d+)?)b(?![a-z0-9])/);
  const out = {};
  if (totals.length) out.total = totals[0].v;
  if (active) out.active = Number(active[1]);
  return out.total || out.active ? out : null;
}

const ORG_PRETTY = {
  anthropic: 'Anthropic', openai: 'OpenAI', google: 'Google', 'meta-llama': 'Meta', meta: 'Meta', qwen: 'Alibaba (Qwen)',
  alibaba: 'Alibaba (Qwen)', deepseek: 'DeepSeek', 'deepseek-ai': 'DeepSeek', mistralai: 'Mistral AI', mistral: 'Mistral AI',
  'x-ai': 'xAI', xai: 'xAI', 'z-ai': 'Z.ai', zai: 'Z.ai', moonshotai: 'Moonshot AI', moonshot: 'Moonshot AI', minimax: 'MiniMax',
  microsoft: 'Microsoft', nvidia: 'NVIDIA', amazon: 'Amazon', cohere: 'Cohere', 'ai21': 'AI21', perplexity: 'Perplexity',
  baidu: 'Baidu', tencent: 'Tencent', bytedance: 'ByteDance', 'bytedance-seed': 'ByteDance', stepfun: 'StepFun', 'inclusionai': 'inclusionAI',
  ibm: 'IBM', 'ibm-granite': 'IBM', xiaomi: 'Xiaomi', allenai: 'Ai2', liquid: 'Liquid AI', nousresearch: 'Nous Research', thudm: 'Z.ai',
};

export function prettyOrg(raw) {
  if (!raw) return null;
  const k = fold(raw).trim();
  if (ORG_PRETTY[k]) return ORG_PRETTY[k];
  const first = k.replace(/\(.*?\)/g, '').split(/[,/]/)[0].trim();
  if (ORG_PRETTY[first]) return ORG_PRETTY[first];
  if (/zhipu|z\.ai/.test(k)) return 'Z.ai';
  if (/alibaba|qwen/.test(k)) return 'Alibaba (Qwen)';
  if (/google|deepmind/.test(k)) return 'Google';
  if (/meta/.test(k)) return 'Meta';
  if (/moonshot/.test(k)) return 'Moonshot AI';
  return String(raw).replace(/\(.*?\)/g, '').split(',')[0].trim();
}

export const slug = (s) => fold(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
