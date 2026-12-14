import type { InquiryStatus } from '../options';

/**
 * GP-05 — the lead lifecycle, defined once.
 *
 * Every stage name, label, tone, ordering rule and transition rule in the CRM comes from
 * this file. The reason is the one the old `status` column demonstrated: three values
 * spread across a page component, a filter chip list, an email template and a dashboard
 * query drifted apart, and nothing could say which was authoritative. Here a stage is
 * data, and the screens read it.
 */

export type StageKind = 'open' | 'won' | 'lost' | 'paused' | 'legacy';

export type Stage = {
  value: string;
  label: string;
  /** What the owner should understand the stage to mean. Shown in the editor. */
  meaning: string;
  kind: StageKind;
  /** Position in the forward pipeline; null for an outcome that sits outside it. */
  step: number | null;
  tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'accent';
  /** A reason is required to enter this stage. */
  requiresReason?: boolean;
  /** Shown as a board column. */
  onBoard: boolean;
};

export const STAGES = [
  {
    value: 'new',
    label: 'New inquiry',
    meaning: 'Arrived from the website. Nobody has acted on it yet.',
    kind: 'open',
    step: 1,
    tone: 'warning',
    onBoard: true,
  },
  {
    value: 'contacted',
    label: 'Contacted',
    meaning: 'You have reached out. It does not mean they have replied.',
    kind: 'open',
    step: 2,
    tone: 'info',
    onBoard: true,
  },
  {
    value: 'qualifying',
    label: 'Under qualification',
    meaning: 'You are working out whether this is a fit, and on what terms.',
    kind: 'open',
    step: 3,
    tone: 'info',
    onBoard: true,
  },
  {
    value: 'qualified',
    label: 'Qualified',
    meaning: 'A real opportunity: the requirement, the budget and the timeline hold up.',
    kind: 'open',
    step: 4,
    tone: 'accent',
    onBoard: true,
  },
  {
    value: 'proposal',
    label: 'Proposal / quotation',
    meaning: 'You have given them a price and a scope.',
    kind: 'open',
    step: 5,
    tone: 'accent',
    onBoard: true,
  },
  {
    value: 'negotiation',
    label: 'Negotiation',
    meaning: 'Terms, price or scope are being settled.',
    kind: 'open',
    step: 6,
    tone: 'accent',
    onBoard: true,
  },
  {
    value: 'converted',
    label: 'Converted / won',
    meaning: 'They agreed to go ahead. This records a business outcome, not a payment.',
    kind: 'won',
    step: 7,
    tone: 'success',
    onBoard: true,
  },
  {
    value: 'on_hold',
    label: 'On hold',
    meaning: 'Genuine, but paused — by them or by you. Still in the pipeline.',
    kind: 'paused',
    step: null,
    tone: 'warning',
    requiresReason: true,
    onBoard: true,
  },
  {
    value: 'lost',
    label: 'Lost',
    meaning: 'A real opportunity that did not come off. Say why.',
    kind: 'lost',
    step: null,
    tone: 'danger',
    requiresReason: true,
    onBoard: false,
  },
  {
    value: 'disqualified',
    label: 'Disqualified',
    meaning: 'Not a real opportunity — spam, a wrong fit, or out of scope. Say why.',
    kind: 'lost',
    step: null,
    tone: 'neutral',
    requiresReason: true,
    onBoard: false,
  },
  {
    value: 'closed_unspecified',
    label: 'Closed — outcome not recorded',
    meaning:
      'Received before this CRM existed and marked "completed" then. The old website could not say whether it was won or lost, so this does not claim either. Set the real outcome when you know it.',
    kind: 'legacy',
    step: null,
    tone: 'neutral',
    onBoard: false,
  },
] as const satisfies readonly Stage[];

export type StageValue = (typeof STAGES)[number]['value'];

const BY_VALUE = new Map<string, Stage>(STAGES.map((s) => [s.value, s]));

export function isStage(value: unknown): value is StageValue {
  return typeof value === 'string' && BY_VALUE.has(value);
}

export function stageOf(value: string): Stage {
  return (
    BY_VALUE.get(value) ?? {
      value,
      label: value,
      meaning: 'Unknown stage.',
      kind: 'open',
      step: null,
      tone: 'neutral',
      onBoard: false,
    }
  );
}

export function stageLabel(value: string): string {
  return stageOf(value).label;
}

/**
 * The forward pipeline, in order — what the board shows as columns.
 *
 * Typed as `Stage[]` rather than left as the inferred literal union: `requiresReason` is
 * optional, so `as const` leaves it off the stages that do not set it, and a screen reading
 * `stage.requiresReason` across the whole list would not compile. The interface is the
 * declared shape, not the shape of one entry.
 */
export const BOARD_STAGES: Stage[] = STAGES.filter((s) => s.onBoard);

/** Stages an owner may choose in the UI. The legacy bucket is not among them. */
export const SELECTABLE_STAGES: Stage[] = STAGES.filter((s) => s.kind !== 'legacy');

export const OPEN_STAGES: string[] = STAGES.filter((s) => s.kind === 'open' || s.kind === 'paused').map((s) => s.value);
export const ACTIVE_OPPORTUNITY_STAGES = ['qualified', 'proposal', 'negotiation'] as const;
/**
 * Typed as `string[]` rather than a union, because every caller tests a value that came
 * from the database or a form against it. A narrower type would only mean a cast at each
 * of those call sites, which is less safe, not more.
 */
export const CLOSED_STAGES: string[] = STAGES.filter((s) => s.kind !== 'open' && s.kind !== 'paused').map((s) => s.value);

/**
 * Whether a move is allowed, and what it needs.
 *
 * Deliberately permissive about direction. Real sales work is not a state machine: a lead
 * goes quiet at proposal and comes back six weeks later, a "qualified" lead turns out to
 * have no budget, a lost deal reopens. Forbidding a backwards move would only teach the
 * owner to record something untrue. What IS enforced is the part that protects the data:
 *
 *   * a stage must exist, and must not be the legacy bucket;
 *   * leaving a closed outcome is a reopening, and says so in the timeline;
 *   * an outcome that needs a reason does not get recorded without one.
 */
export type TransitionCheck =
  | { ok: true; reopening: boolean; needsReason: boolean }
  | { ok: false; error: string };

export function checkTransition(from: string, to: string, reason: string): TransitionCheck {
  const target = BY_VALUE.get(to);
  if (!target) return { ok: false, error: 'That is not a stage this system knows.' };
  if (target.kind === 'legacy') {
    return {
      ok: false,
      error: 'That stage only exists for leads received before the CRM, and cannot be set by hand.',
    };
  }
  if (from === to) return { ok: false, error: `This lead is already at ${target.label}.` };

  const needsReason = Boolean(target.requiresReason);
  if (needsReason && reason.trim().length < 3) {
    return { ok: false, error: `Say briefly why this lead is ${target.label.toLowerCase()}.` };
  }

  const reopening = CLOSED_STAGES.includes(from) && !CLOSED_STAGES.includes(to);
  return { ok: true, reopening, needsReason };
}

/**
 * The timestamps a stage change sets, and why only the first time.
 *
 * `first_contacted_at` is the first contact, not the latest, and `converted_at` is when
 * the deal was won. Overwriting either on a second pass through the same stage would make
 * every duration computed from them wrong, so each is written with COALESCE in SQL and
 * this function only says which to touch.
 */
export function stampsFor(stage: StageValue): {
  first_contacted_at: boolean;
  qualified_at: boolean;
  converted_at: boolean;
  closed_at: boolean;
} {
  const kind = stageOf(stage).kind;
  return {
    // Anything past "new" means somebody has made contact.
    first_contacted_at: stage !== 'new',
    qualified_at: ['qualified', 'proposal', 'negotiation', 'converted'].includes(stage),
    converted_at: stage === 'converted',
    closed_at: kind === 'won' || kind === 'lost',
  };
}

/**
 * The legacy `status` column, derived from the stage.
 *
 * `inquiries.status` is not a second pipeline and is never edited on its own. It is kept
 * because it is the only record of what the owner had marked before GP-05, because the
 * dashboard badge and the pre-GP-05 tests read it, and because dropping a column to
 * replace it with a better one is exactly the destructive migration the brief forbids.
 * Writing it from here, in the same statement as the stage, is what keeps one pipeline
 * from becoming two.
 */
export function legacyStatusFor(stage: string): InquiryStatus {
  if (stage === 'new') return 'pending';
  return CLOSED_STAGES.includes(stage) ? 'completed' : 'in_review';
}

// ---------- priority ----------

export const PRIORITIES = [
  { value: 'urgent', label: 'Urgent', tone: 'danger' as const },
  { value: 'high', label: 'High', tone: 'warning' as const },
  { value: 'normal', label: 'Normal', tone: 'neutral' as const },
  { value: 'low', label: 'Low', tone: 'neutral' as const },
] as const;

export type Priority = (typeof PRIORITIES)[number]['value'];

export function isPriority(value: unknown): value is Priority {
  return typeof value === 'string' && PRIORITIES.some((p) => p.value === value);
}

export function priorityLabel(value: string): string {
  return PRIORITIES.find((p) => p.value === value)?.label ?? value;
}
