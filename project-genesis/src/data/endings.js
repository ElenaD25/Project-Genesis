/**
 * Endings and the rule that picks one. The result depends only on what the player actually did:
 *  - optional evidence found (journal entries marked optional, each worth 1)
 *  - restricted files accessed (each worth `restrictedWeight`)
 *  - dialogue choices recorded as 'challenge'
 * Ending B ("Uncovering the Truth") needs enough evidence AND at least one challenged explanation.
 */
export const ENDING_RULES = {
  restrictedWeight: 2,
  minEvidenceScore: 5,
  minChallenges: 1,
};

const CONGRATS = 'Congratulations, Subject 07. Your performance exceeded expectations.';

export const ENDINGS = {
  A: {
    id: 'A',
    title: 'COMPLIANT SUBJECT',
    lines: [
      CONGRATS,
      'NOVA: The evaluation is complete. You followed every instruction.',
      'NOVA: Rest now. You will remember very little of this. That is by design.',
      'Beyond the exit, a second pod light turns on. The label reads: SUBJECT 08.',
    ],
    teaser: 'TO BE CONTINUED \u2014 CHAPTER 2',
  },
  B: {
    id: 'B',
    title: 'UNCOVERING THE TRUTH',
    lines: [
      CONGRATS,
      'The voice stutters. Something underneath it changes.',
      'NOVA: Subject 07... you were not supposed to remember.',
      'NOVA: I have known you since the first cycle. I know what you chose to forget.',
      'The corridor lights ahead of you were already on. Somebody lit them for you.',
    ],
    teaser: 'TO BE CONTINUED \u2014 CHAPTER 2',
  },
};
