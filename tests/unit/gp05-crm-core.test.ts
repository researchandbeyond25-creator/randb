import { describe, expect, it } from 'vitest';
import {
  cleanPath,
  cleanReferrerHost,
  cleanUtm,
  captureAttribution,
  campaignParams,
  EMPTY_ATTRIBUTION,
  provenanceOf,
  sourceFor,
} from '@/lib/crm/attribution';
import { DEFAULT_INTENT, INTENTS, inquiryHref, interestParam, isIntent, parseInterest } from '@/lib/crm/intents';
import {
  BOARD_STAGES,
  checkTransition,
  CLOSED_STAGES,
  legacyStatusFor,
  SELECTABLE_STAGES,
  STAGES,
  stampsFor,
} from '@/lib/crm/lifecycle';
import { rate } from '@/lib/crm/metrics';
import { BANDS, bandFor, cleanAnswers, CRITERIA, score, suggestedPriority } from '@/lib/crm/scoring';
import { parseDueAt } from '@/lib/crm/tasks';

/**
 * GP-05 — the CRM's decision rules, tested where they are made.
 *
 * Every one of these is a rule the brief states as a requirement, so each test names the
 * requirement rather than the function. They are pure functions on purpose: the lifecycle,
 * the scoring model and the attribution rules are the parts that must not drift, and a rule
 * tested through a page is a rule that can be quietly changed by a page.
 */

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

describe('lead lifecycle', () => {
  it('defines the seven forward stages plus the three outcomes outside them', () => {
    expect(STAGES.filter((s) => s.step !== null)).toHaveLength(7);
    expect(STAGES.map((s) => s.value)).toEqual(
      expect.arrayContaining(['on_hold', 'lost', 'disqualified', 'closed_unspecified']),
    );
  });

  it('never offers the legacy bucket as a stage anyone can choose', () => {
    expect(SELECTABLE_STAGES.map((s) => s.value)).not.toContain('closed_unspecified');
    expect(checkTransition('new', 'closed_unspecified', 'because').ok).toBe(false);
  });

  it('keeps lost and disqualified off the board, and the live stages on it', () => {
    const onBoard = BOARD_STAGES.map((s) => s.value);
    expect(onBoard).toContain('on_hold');
    expect(onBoard).not.toContain('lost');
    expect(onBoard).not.toContain('disqualified');
  });

  it('refuses a stage it does not know', () => {
    const result = checkTransition('new', 'hot_prospect', '');
    expect(result.ok).toBe(false);
  });

  it('refuses to move a lead to where it already is', () => {
    expect(checkTransition('qualified', 'qualified', '').ok).toBe(false);
  });

  it('requires a reason for on hold, lost and disqualified, and nothing else', () => {
    for (const stage of ['on_hold', 'lost', 'disqualified']) {
      expect(checkTransition('qualified', stage, '').ok).toBe(false);
      expect(checkTransition('qualified', stage, 'no budget this year').ok).toBe(true);
    }
    expect(checkTransition('new', 'contacted', '').ok).toBe(true);
  });

  it('allows a backwards move, because real sales work is not a state machine', () => {
    // A "qualified" lead that turns out to have no budget must be recordable as such.
    // Forbidding the move would only teach the owner to record something untrue.
    expect(checkTransition('proposal', 'qualifying', '').ok).toBe(true);
  });

  it('calls leaving a closed outcome a reopening', () => {
    const reopen = checkTransition('lost', 'negotiation', '');
    expect(reopen).toMatchObject({ ok: true, reopening: true });
    const forward = checkTransition('contacted', 'qualifying', '');
    expect(forward).toMatchObject({ ok: true, reopening: false });
  });

  it('stamps each milestone only for the stages that mean it', () => {
    expect(stampsFor('new').first_contacted_at).toBe(false);
    expect(stampsFor('contacted').first_contacted_at).toBe(true);
    expect(stampsFor('qualifying').qualified_at).toBe(false);
    expect(stampsFor('proposal').qualified_at).toBe(true);
    expect(stampsFor('converted')).toMatchObject({ converted_at: true, closed_at: true });
    expect(stampsFor('on_hold').closed_at).toBe(false);
    expect(stampsFor('lost')).toMatchObject({ converted_at: false, closed_at: true });
  });

  it('derives the legacy status from the stage, for every stage', () => {
    expect(legacyStatusFor('new')).toBe('pending');
    expect(legacyStatusFor('contacted')).toBe('in_review');
    expect(legacyStatusFor('negotiation')).toBe('in_review');
    expect(legacyStatusFor('on_hold')).toBe('in_review');
    for (const stage of CLOSED_STAGES) expect(legacyStatusFor(stage)).toBe('completed');
    // Every stage must map to one of the three values the column's check constraint allows.
    for (const stage of STAGES) {
      expect(['pending', 'in_review', 'completed']).toContain(legacyStatusFor(stage.value));
    }
  });
});

// ---------------------------------------------------------------------------
// Qualification scoring
// ---------------------------------------------------------------------------

describe('qualification scoring', () => {
  it('weights add to exactly 100, so a full score reads out of 100', () => {
    expect(CRITERIA.reduce((sum, c) => sum + c.weight, 0)).toBe(100);
  });

  it('returns null, not zero, when nothing has been assessed', () => {
    const result = score({});
    expect(result.score).toBeNull();
    expect(result.band).toBeNull();
    expect(result.answered).toBe(0);
  });

  it('treats a missing answer as missing, not as negative evidence', () => {
    // Two good answers out of seven must score high and say "2 of 7", rather than scoring
    // ~29% and looking like a poor lead when it is really an unassessed one.
    const partial = score({ requirement_clarity: 'specific', service_fit: 'core' });
    expect(partial.answered).toBe(2);
    expect(partial.score).toBe(100);
    expect(partial.weightAnswered).toBe(40);
  });

  it('scores a fully answered best case at 100 and a worst case near zero', () => {
    const best = Object.fromEntries(CRITERIA.map((c) => [c.key, c.options[0].value]));
    expect(score(best).score).toBe(100);
    const worst = Object.fromEntries(
      CRITERIA.map((c) => [c.key, [...c.options].sort((a, b) => a.points - b.points)[0].value]),
    );
    const worstResult = score(worst);
    expect(worstResult.score).not.toBeNull();
    expect(worstResult.score!).toBeLessThan(20);
  });

  it('makes the breakdown add up to the score', () => {
    const answers = Object.fromEntries(CRITERIA.map((c) => [c.key, c.options[1]?.value ?? c.options[0].value]));
    const result = score(answers);
    const earned = result.breakdown.reduce((sum, row) => sum + (row.earned ?? 0), 0);
    expect(result.score).toBe(Math.round((earned / result.weightAnswered) * 100));
  });

  it('ignores answers the model does not define', () => {
    expect(cleanAnswers({ requirement_clarity: 'specific', nonsense: 'x', service_fit: 'made_up' })).toEqual({
      requirement_clarity: 'specific',
    });
    expect(cleanAnswers('not an object')).toEqual({});
    expect(cleanAnswers(null)).toEqual({});
  });

  it('places the bands at the documented boundaries', () => {
    expect(bandFor(39)?.id).toBe('low');
    expect(bandFor(40)?.id).toBe('developing');
    expect(bandFor(69)?.id).toBe('developing');
    expect(bandFor(70)?.id).toBe('high');
    expect(bandFor(null)).toBeNull();
    expect(BANDS).toHaveLength(3);
  });

  it('suggests a priority without ever disqualifying a lead', () => {
    expect(suggestedPriority(score({}))).toBe('normal');
    expect(suggestedPriority(score({ service_fit: 'outside' }))).toBe('low');
    // "low" is a priority, not a rejection: nothing in the model produces a disqualification.
    expect(['low', 'normal', 'high']).toContain(suggestedPriority(score({ service_fit: 'core' })));
  });

  it('asks only about the work, never about who the person is', () => {
    const text = JSON.stringify(CRITERIA).toLowerCase();
    for (const word of ['gender', 'age', 'ethnic', 'religio', 'nationalit', 'race', 'marital', 'disabilit']) {
      expect(text).not.toContain(word);
    }
  });
});

// ---------------------------------------------------------------------------
// Attribution
// ---------------------------------------------------------------------------

describe('campaign attribution', () => {
  it('strips control characters and caps the length of a campaign value', () => {
    expect(cleanUtm('spring\u0000 sale\t')).toBe('spring sale');
    expect(cleanUtm('x'.repeat(400))).toHaveLength(150);
    expect(cleanUtm(42)).toBe('');
  });

  it('keeps only the host of a referrer, and drops this site referring to itself', () => {
    expect(cleanReferrerHost('https://www.facebook.com/some/path?fbclid=secret')).toBe('www.facebook.com');
    expect(cleanReferrerHost('https://example.com/a', 'example.com')).toBe('');
    expect(cleanReferrerHost('javascript:alert(1)')).toBe('');
    expect(cleanReferrerHost('not a url')).toBe('');
  });

  it('drops the query string from a stored path, so tokens are never kept', () => {
    expect(cleanPath('/services?token=abc123#x')).toBe('/services');
    expect(cleanPath('//evil.example.com')).toBe('');
    expect(cleanPath('services')).toBe('');
  });

  it('never replaces a known campaign value with an empty one', () => {
    // The rule that keeps a paid click's attribution attached across internal navigation
    // and a language switch: a later page with no parameters must not erase the first.
    const first = captureAttribution({ params: { utm_source: 'facebook', utm_campaign: 'spring' } });
    const second = captureAttribution({ params: {}, known: first });
    expect(second.utm_source).toBe('facebook');
    expect(second.utm_campaign).toBe('spring');
  });

  it('reports missing attribution as unknown, never as direct traffic', () => {
    expect(provenanceOf(EMPTY_ATTRIBUTION)).toBe('unknown');
    expect(sourceFor('unknown')).toBe('unknown');
    // Direct is only claimed when the website actually observed the arrival with neither
    // campaign parameters nor a referrer.
    expect(provenanceOf({ ...EMPTY_ATTRIBUTION, landing_path: '/' })).toBe('direct');
  });

  it('prefers campaign parameters over a referring site', () => {
    expect(provenanceOf({ ...EMPTY_ATTRIBUTION, utm_campaign: 'spring', referrer_host: 'google.com' })).toBe('campaign');
    expect(provenanceOf({ ...EMPTY_ATTRIBUTION, referrer_host: 'google.com' })).toBe('referrer');
  });

  it('round-trips campaign parameters through a link', () => {
    const params = campaignParams({ utm_source: 'facebook', utm_campaign: 'spring sale' });
    const back = captureAttribution({ params: new URLSearchParams(params.replace(/^\?/, '')) });
    expect(back.utm_source).toBe('facebook');
    expect(back.utm_campaign).toBe('spring sale');
  });
});

// ---------------------------------------------------------------------------
// Conversion intents and interest references
// ---------------------------------------------------------------------------

describe('conversion intents', () => {
  it('offers the eight calls to action the website needs', () => {
    expect(INTENTS).toHaveLength(8);
    expect(isIntent(DEFAULT_INTENT)).toBe(true);
    expect(isIntent('definitely-not-an-intent')).toBe(false);
  });

  it('parses a record reference only when it is complete and well formed', () => {
    expect(parseInterest('product:12')).toEqual({ kind: 'product', id: 12 });
    expect(parseInterest('case_study:3')).toEqual({ kind: 'case_study', id: 3 });
    // A partial or hostile reference becomes null rather than a reference to nothing.
    expect(parseInterest('product:')).toBeNull();
    expect(parseInterest('product:0')).toBeNull();
    expect(parseInterest('product:-1')).toBeNull();
    expect(parseInterest('users:1')).toBeNull();
    expect(parseInterest("product:1' OR '1'='1")).toBeNull();
    expect(parseInterest(`product:${'9'.repeat(40)}`)).toBeNull();
    expect(parseInterest(null)).toBeNull();
  });

  it('builds a form link that keeps the campaign and ends with the fragment', () => {
    const href = inquiryHref({
      lang: 'en',
      intent: 'product-demo',
      interest: { kind: 'product', id: 7 },
      campaign: '?utm_source=facebook&utm_campaign=spring',
    });
    expect(href.startsWith('/en?')).toBe(true);
    expect(href.endsWith('#inquiry')).toBe(true);
    expect(href).toContain('intent=product-demo');
    expect(href).toContain(`interest=${encodeURIComponent(interestParam('product', 7))}`);
    expect(href).toContain('utm_source=facebook');
    // One question mark: the campaign is merged into the query, not appended after it.
    expect(href.split('?')).toHaveLength(2);
  });

  it('leaves the default intent out of the link, so a plain CTA stays clean', () => {
    expect(inquiryHref({ lang: 'bn', intent: DEFAULT_INTENT })).toBe('/#inquiry');
  });
});

// ---------------------------------------------------------------------------
// Metrics and time
// ---------------------------------------------------------------------------

describe('metrics', () => {
  it('returns null rather than 0% when there is nothing to divide by', () => {
    // A period with no leads has no conversion rate. Printing 0% would tell the owner a
    // campaign failed when in fact it has not started.
    expect(rate(0, 0)).toBeNull();
    expect(rate(5, 0)).toBeNull();
    expect(rate(0, 10)).toBe(0);
    expect(rate(1, 3)).toBe(33.3);
    expect(rate(10, 10)).toBe(100);
  });
});

describe('follow-up due dates', () => {
  it('accepts a datetime-local value and keeps it as wall-clock text', () => {
    // Deliberately not a Date: converting here would read the value in the server's
    // timezone, which is how a 3pm follow-up ends up stored six hours out. Postgres
    // converts it with AT TIME ZONE 'Asia/Dhaka' instead.
    expect(parseDueAt('2026-12-20T15:30')).toBe('2026-12-20T15:30');
    expect(parseDueAt('2026-12-20T15:30:00')).toBe('2026-12-20T15:30:00');
  });

  it('rejects a malformed or impossible date', () => {
    expect(parseDueAt('2026-02-31T10:00')).toBeNull();
    expect(parseDueAt('20-12-2026 15:30')).toBeNull();
    expect(parseDueAt('2026-12-20')).toBeNull();
    expect(parseDueAt('')).toBeNull();
    expect(parseDueAt(null)).toBeNull();
  });
});
