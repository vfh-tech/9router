// Combo strategy entry helpers shared by the combos dashboard and the media
// combo detail page. Both write the same `settings.comboStrategies[name]`
// object through /api/settings, so both must preserve the sibling keys
// (weights, judgeModel, fusionTuning, smartPolicy, …) when they change one.

export const isEmptyStrategyValue = (value) => {
  if (value == null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object") return Object.keys(value).length === 0;
  return false;
};

// Drops default-valued keys one at a time so setting a combo back to the default
// strategy keeps its weights, judge, and fusion tuning. The entry goes only when
// nothing non-default survives.
export function pruneStrategyEntry(entry) {
  const next = { ...entry };
  if (!next.fallbackStrategy || next.fallbackStrategy === "fallback") {
    delete next.fallbackStrategy;
  }
  if (isEmptyStrategyValue(next.weights)) delete next.weights;
  if (isEmptyStrategyValue(next.judgeModel)) delete next.judgeModel;
  if (isEmptyStrategyValue(next.fusionTuning)) delete next.fusionTuning;
  return Object.keys(next).length > 0 ? next : null;
}

// Toggling round-robin replaces only `fallbackStrategy`; every other key of the
// entry survives. Turning it off drops the strategy key and keeps weights,
// judge, fusion tuning and smart-router settings for a later re-enable.
export function setComboRoundRobin(strategies, comboName, enabled) {
  const updated = { ...(strategies || {}) };
  const rest = { ...(updated[comboName] || {}) };
  delete rest.fallbackStrategy;
  const next = pruneStrategyEntry(enabled ? { ...rest, fallbackStrategy: "round-robin" } : rest);
  if (next) updated[comboName] = next;
  else delete updated[comboName];
  return updated;
}
