import { PROVENANCE_LABELS, PROVENANCE_MEANING, SOURCE_LABELS, type LeadSource, type Provenance } from '@/lib/crm/attribution';
import { intentLabel } from '@/lib/crm/intents';
import { PRIORITIES, stageOf } from '@/lib/crm/lifecycle';
import { bandFor, type Completeness } from '@/lib/crm/scoring';
import { Pill } from '@/components/admin/kit/status';

/**
 * GP-05 — the CRM's chips.
 *
 * Every one of them reads its colour and its wording from the lifecycle, scoring and
 * attribution modules rather than holding its own copy. That is what stops the board, the
 * list and the lead page from disagreeing about what "Qualified" looks like, and it means
 * adding a stage is a change in one file.
 *
 * They are all server components: no state, nothing shipped to the browser.
 */

export function StagePill({ stage }: { stage: string }) {
  const s = stageOf(stage);
  return <Pill tone={s.tone}>{s.label}</Pill>;
}

/**
 * Priority, shown only when it is not the default.
 *
 * Every lead has a priority, so a "Normal" chip on every row would be noise that makes
 * the urgent ones harder to see. Normal is the absence of a chip.
 */
export function PriorityPill({ priority }: { priority: string }) {
  if (priority === 'normal') return null;
  const p = PRIORITIES.find((x) => x.value === priority);
  if (!p) return null;
  return <Pill tone={p.tone}>{p.label}</Pill>;
}

/**
 * The score.
 *
 * `null` is rendered as "Not assessed", never as 0 — a lead nobody has looked at is not a
 * bad lead, and a zero would put it at the bottom of a sort as though it had been judged.
 * An overridden score says so, because the owner's own figure and the model's are
 * different kinds of claim.
 */
export function ScoreBadge({
  score,
  source,
  size = 'normal',
}: {
  score: number | null;
  source?: string | null;
  size?: 'normal' | 'large';
}) {
  if (score === null) {
    return <span className="text-subtle text-[0.82rem]">Not assessed</span>;
  }
  const band = bandFor(score);
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`font-display text-heading font-semibold ${size === 'large' ? 'text-[1.6rem] leading-none' : 'text-[0.95rem]'}`}
      >
        {score}
      </span>
      {band ? <Pill tone={band.tone}>{band.label}</Pill> : null}
      {source === 'override' ? <Pill tone="warning">Overridden</Pill> : null}
    </span>
  );
}

/**
 * How much of the assessment has been done — the number beside the score, not part of it.
 *
 * GP-06. The score answers "how good does this look"; this answers "on how much evidence".
 * Keeping them visually separate is the whole point: merging them into one figure would
 * recreate exactly the ambiguity the measure exists to remove.
 *
 * The bar is decorative — every value it shows is also in the text, so nothing depends on
 * colour or on seeing the fill.
 */
export function CompletenessMeter({
  completeness,
  showBar = true,
}: {
  completeness: Completeness;
  showBar?: boolean;
}) {
  const { state, percent, answered, total } = completeness;
  if (state === 'unassessed') {
    return <Pill tone="neutral">No questions answered</Pill>;
  }
  const tone = state === 'complete' ? 'success' : percent >= 50 ? 'info' : 'warning';
  return (
    <span className="inline-flex items-center gap-2" title={completeness.label}>
      <Pill tone={tone}>
        {answered}/{total} assessed · {percent}%
      </Pill>
      {showBar ? (
        <span
          aria-hidden="true"
          className="inline-block h-1.5 w-16 overflow-hidden rounded-full"
          style={{ background: 'var(--rb-ad-line)' }}
        >
          <span
            className="block h-full rounded-full"
            style={{
              width: `${Math.max(4, percent)}%`,
              background: state === 'complete' ? 'var(--rb-ok, #16a34a)' : 'var(--rb-signal-500, #2563eb)',
            }}
          />
        </span>
      ) : null}
    </span>
  );
}

export function SourcePill({ source }: { source: LeadSource | string }) {
  const label = SOURCE_LABELS[source as LeadSource] ?? source;
  const tone = source === 'campaign' ? 'accent' : source === 'unknown' ? 'neutral' : 'info';
  return <Pill tone={tone}>{label}</Pill>;
}

/**
 * How the source was determined.
 *
 * The title carries the meaning, including the one the brief is strictest about: `unknown`
 * means attribution was never captured, and it is never presented as direct traffic.
 */
export function ProvenancePill({ provenance }: { provenance: Provenance | string }) {
  const key = (provenance in PROVENANCE_LABELS ? provenance : 'unknown') as Provenance;
  return (
    <span title={PROVENANCE_MEANING[key]}>
      <Pill tone={key === 'campaign' ? 'accent' : key === 'unknown' ? 'neutral' : 'info'}>
        {PROVENANCE_LABELS[key]}
      </Pill>
    </span>
  );
}

export function IntentPill({ intent }: { intent: string }) {
  return <Pill tone="neutral">{intentLabel(intent)}</Pill>;
}

/** A due date, coloured by whether it has passed. The text is formatted by the caller. */
export function DuePill({ children, overdue, today }: { children: React.ReactNode; overdue?: boolean; today?: boolean }) {
  return <Pill tone={overdue ? 'danger' : today ? 'warning' : 'neutral'}>{children}</Pill>;
}
