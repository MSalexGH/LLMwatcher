/* Platzbedarf und Tempo nach dem gemeinsamen lokalen Schätzmodell. */
window.llmwatcherFit = (model, hardware, quant, settings) => {
  const local = model.local;
  const weights = local?.[{ q4: 'q4Gb', q8: 'q8Gb', bf16: 'bf16Gb' }[quant]];
  if (!Number.isFinite(weights) || weights <= 0) return null;
  const need = weights + settings.overheadGb;
  const activeGb = local.activeB ? local.activeB * settings.gbPerB[quant] : weights;
  const tps = Math.min(200, (settings.efficiency * hardware.bwGbs) / Math.max(activeGb, 0.1));
  return { need, ok: need <= hardware.usableGb, tps, weights, usage: need / hardware.usableGb };
};
