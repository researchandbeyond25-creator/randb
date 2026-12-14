/**
 * GP-05 — lead qualification and scoring.
 *
 * A deliberately small, deterministic, fully explainable model: seven questions the owner
 * answers, fixed weights, one arithmetic step, no machine learning and no prediction. The
 * score exists to put a queue in a sensible order, and it has to be defensible to the
 * person whose business it is — which means they must be able to read why a lead scored
 * what it did and disagree with it.
 *
 * Three properties the design is built around.
 *
 * **Missing is not negative.** An unanswered question is not evidence against a lead; it
 * is evidence of nothing. So an unanswered question is removed from the denominator
 * rather than scored zero. A lead with two good answers out of two scores high and says
 * "2 of 7 answered" beside it, instead of scoring 29% and looking like a bad lead when it
 * is really an unassessed one.
 *
 * **Nothing assessed means no score.** `score(...)` returns null, not 0, when nothing has
 * been answered, and the database column is nullable for the same reason.
 *
 * **Only business facts.** Every criterion is about the work: what they asked for,
 * whether the budget fits it, when they need it, who decides, whether they replied.
 * Nothing here looks at a name, a location, a language, a gender, an inferred age or
 * anything that could stand in for one. A score on this scale must never become a proxy
 * for who somebody is.
 */

export type CriterionOption = {
  value: string;
  label: string;
  /** 0–1. Multiplied by the criterion's weight. */
  points: number;
};

export type Criterion = {
  key: string;
  label: string;
  /** The question as the owner reads it. */
  question: string;
  /** Why it is weighted as it is. Shown in the breakdown. */
  rationale: string;
  weight: number;
  options: CriterionOption[];
};

/**
 * The model. Weights total 100 so a fully answered lead's score is directly readable as
 * "out of 100", and are easy to revise: change a number here and every score, band and
 * breakdown follows, because nothing else holds a weight.
 */
export const CRITERIA = [
  {
    key: 'requirement_clarity',
    label: 'Requirement clarity',
    question: 'How clearly have they described what they actually need?',
    rationale: 'A requirement nobody can scope cannot be quoted, however keen the client is.',
    weight: 20,
    options: [
      { value: 'specific', label: 'Specific and scopeable', points: 1 },
      { value: 'broad', label: 'Broad but workable', points: 0.6 },
      { value: 'vague', label: 'Too vague to scope yet', points: 0.2 },
    ],
  },
  {
    key: 'service_fit',
    label: 'Service suitability',
    question: 'Is this work Research & Beyond actually does?',
    rationale: 'The single most decisive question. Work outside the practice should not be in the pipeline at all.',
    weight: 20,
    options: [
      { value: 'core', label: 'Core service', points: 1 },
      { value: 'adjacent', label: 'Adjacent — we could take it on', points: 0.55 },
      { value: 'outside', label: 'Outside what we do', points: 0 },
    ],
  },
  {
    key: 'budget_readiness',
    label: 'Budget readiness',
    question: 'Does their budget match the work they are asking for?',
    rationale: 'Second most decisive. A good fit at an impossible price is not an opportunity.',
    weight: 18,
    options: [
      { value: 'sufficient', label: 'Enough for the scope', points: 1 },
      { value: 'tight', label: 'Tight but negotiable', points: 0.55 },
      { value: 'insufficient', label: 'Not enough for this scope', points: 0.1 },
      { value: 'undisclosed', label: 'They have not said', points: 0.35 },
    ],
  },
  {
    key: 'timeline',
    label: 'Expected timeline',
    question: 'When do they need it?',
    rationale: 'A deadline already past, or one we cannot meet, changes the answer regardless of everything else.',
    weight: 12,
    options: [
      { value: 'realistic', label: 'Realistic for this work', points: 1 },
      { value: 'urgent_feasible', label: 'Urgent but feasible', points: 0.8 },
      { value: 'unrealistic', label: 'Not achievable as asked', points: 0.2 },
      { value: 'open', label: 'No fixed deadline', points: 0.6 },
    ],
  },
  {
    key: 'decision_readiness',
    label: 'Decision readiness',
    question: 'Are we talking to someone who can decide?',
    rationale: 'A decision-maker shortens everything that follows; a researcher gathering options lengthens it.',
    weight: 12,
    options: [
      { value: 'decision_maker', label: 'They decide', points: 1 },
      { value: 'influencer', label: 'They influence the decision', points: 0.6 },
      { value: 'exploring', label: 'Still exploring options', points: 0.3 },
    ],
  },
  {
    key: 'communication',
    label: 'Communication status',
    question: 'How has contact gone so far?',
    rationale: 'A lead that answers is worth more time than one that does not, but silence early means little.',
    weight: 10,
    options: [
      { value: 'responsive', label: 'Replying promptly', points: 1 },
      { value: 'slow', label: 'Replying slowly', points: 0.5 },
      { value: 'unreachable', label: 'Not reachable', points: 0.1 },
      { value: 'not_attempted', label: 'Not contacted yet', points: 0.5 },
    ],
  },
  {
    key: 'feasibility',
    label: 'Project feasibility',
    question: 'Can we deliver this well, with what we have?',
    rationale: 'Capacity and ethics both live here: work we cannot do properly should not be won.',
    weight: 8,
    options: [
      { value: 'comfortable', label: 'Comfortably', points: 1 },
      { value: 'stretch', label: 'A stretch, but possible', points: 0.6 },
      { value: 'not_feasible', label: 'Not feasible for us', points: 0 },
    ],
  },
] as const satisfies readonly Criterion[];

export type CriterionKey = (typeof CRITERIA)[number]['key'];

export type Answers = Partial<Record<string, string>>;

export type BreakdownRow = {
  key: string;
  label: string;
  weight: number;
  /** null when the question has not been answered. */
  answer: string | null;
  answerLabel: string;
  /** Points earned out of `weight`; null when unanswered. */
  earned: number | null;
};

export type ScoreResult = {
  /** 0–100, or null when nothing has been assessed. */
  score: number | null;
  answered: number;
  total: number;
  /** The weight actually in play — the denominator. */
  weightAnswered: number;
  breakdown: BreakdownRow[];
  band: Band | null;
};

export type Band = { id: 'low' | 'developing' | 'high'; label: string; hint: string; tone: 'neutral' | 'info' | 'success' };

/**
 * Operational bands, not probabilities.
 *
 * These say where to spend the next hour. They are not conversion likelihoods, and this
 * system has nowhere near the closed-deal history needed to claim one: calling a band a
 * probability would be inventing a statistic.
 */
export const BANDS: Band[] = [
  { id: 'low', label: 'Low readiness', hint: '0–39. Needs more information before it is worth real time.', tone: 'neutral' },
  { id: 'developing', label: 'Developing opportunity', hint: '40–69. Worth working on; something is still missing.', tone: 'info' },
  { id: 'high', label: 'High readiness', hint: '70–100. Ready to push towards a proposal.', tone: 'success' },
];

export function bandFor(score: number | null): Band | null {
  if (score === null) return null;
  if (score >= 70) return BANDS[2];
  if (score >= 40) return BANDS[1];
  return BANDS[0];
}

/** Keeps only keys and values the model defines, so stored JSON can never widen it. */
export function cleanAnswers(input: unknown): Answers {
  const out: Answers = {};
  if (!input || typeof input !== 'object') return out;
  const raw = input as Record<string, unknown>;
  for (const criterion of CRITERIA) {
    const value = raw[criterion.key];
    if (typeof value !== 'string' || value === '') continue;
    if (criterion.options.some((o) => o.value === value)) out[criterion.key] = value;
  }
  return out;
}

export function score(answersInput: unknown): ScoreResult {
  const answers = cleanAnswers(answersInput);
  const breakdown: BreakdownRow[] = [];
  let earnedTotal = 0;
  let weightAnswered = 0;
  let answered = 0;

  for (const criterion of CRITERIA) {
    const value = answers[criterion.key];
    const option = value ? criterion.options.find((o) => o.value === value) : undefined;
    if (!option) {
      breakdown.push({
        key: criterion.key,
        label: criterion.label,
        weight: criterion.weight,
        answer: null,
        answerLabel: 'Not assessed',
        earned: null,
      });
      continue;
    }
    // Rounded per criterion so the rows visibly add up to the total: a breakdown whose
    // numbers do not sum to the score is worse than no breakdown.
    const earned = Math.round(option.points * criterion.weight);
    earnedTotal += earned;
    weightAnswered += criterion.weight;
    answered += 1;
    breakdown.push({
      key: criterion.key,
      label: criterion.label,
      weight: criterion.weight,
      answer: option.value,
      answerLabel: option.label,
      earned,
    });
  }

  // Scaled by the weight answered, not by 100: see "Missing is not negative" above.
  const value = weightAnswered === 0 ? null : Math.max(0, Math.min(100, Math.round((earnedTotal / weightAnswered) * 100)));

  return {
    score: value,
    answered,
    total: CRITERIA.length,
    weightAnswered,
    breakdown,
    band: bandFor(value),
  };
}

/**
 * The priority the model suggests. Advisory only — the owner's own setting is never
 * overwritten by it, and a low score never disqualifies a lead on its own.
 */
export function suggestedPriority(result: ScoreResult): 'low' | 'normal' | 'high' {
  if (result.score === null) return 'normal';
  if (result.score >= 70) return 'high';
  if (result.score < 40) return 'low';
  return 'normal';
}

/** How complete the assessment is, for the screens that nudge rather than block. */
export function completeness(result: ScoreResult): string {
  if (result.answered === 0) return 'Not assessed yet';
  if (result.answered === result.total) return 'All seven questions answered';
  return `${result.answered} of ${result.total} questions answered`;
}
