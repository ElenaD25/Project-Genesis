/** Counts used by dialogue conditions and the ending rule. */
export function narrativeCounts(narrative) {
  const choices = Object.values(narrative?.choices ?? {});
  return {
    evidence: (narrative?.evidence ?? []).length,
    restricted: (narrative?.restricted ?? []).length,
    challenges: choices.filter((v) => v === 'challenge').length,
  };
}

/**
 * Data-driven condition: { requires: [flags], unless: [flags], minEvidence, minRestricted, minChallenges, maxChallenges }.
 * An absent or empty condition is always true.
 */
export function evaluate(when, { getFlag, narrative }) {
  if (!when) return true;
  const c = narrativeCounts(narrative);
  if ((when.requires ?? []).some((f) => !getFlag(f))) return false;
  if ((when.unless ?? []).some((f) => getFlag(f))) return false;
  if (when.minEvidence != null && c.evidence < when.minEvidence) return false;
  if (when.minRestricted != null && c.restricted < when.minRestricted) return false;
  if (when.minChallenges != null && c.challenges < when.minChallenges) return false;
  if (when.maxChallenges != null && c.challenges > when.maxChallenges) return false;
  return true;
}
