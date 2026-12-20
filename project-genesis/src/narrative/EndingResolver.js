import { narrativeCounts } from './Conditions.js';
import { ENDING_RULES } from '../data/endings.js';

/** Score from what the player actually found: optional evidence (1 each) + restricted files (weighted). */
export function evidenceScore(narrative, rules = ENDING_RULES) {
  const c = narrativeCounts(narrative);
  // Restricted entries are also optional entries, so count their extra weight once on top.
  const restrictedExtra = c.restricted * (rules.restrictedWeight - 1);
  return { evidence: c.evidence, restricted: c.restricted, challenges: c.challenges, score: c.evidence + restrictedExtra };
}

/** @returns {'A'|'B'} Never random: the same narrative state always gives the same ending. */
export function resolveEnding(narrative, rules = ENDING_RULES) {
  const s = evidenceScore(narrative, rules);
  return s.score >= rules.minEvidenceScore && s.challenges >= rules.minChallenges ? 'B' : 'A';
}
