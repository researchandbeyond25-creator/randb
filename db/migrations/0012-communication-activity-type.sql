-- ===========================================================================
-- 0012 — One new lead-activity type: 'communication_sent'
--
-- GP-07.3. The lead timeline (`lead_activities`, 0004) stays the one place that tells the
-- whole story of a lead, so a deliberate email appears there as well as in the
-- communication centre. The timeline's CHECK constraint lists every type it accepts, and
-- 'communication_sent' was not among them.
--
-- Additive and reversible in effect: widening a CHECK removes no row and rejects nothing
-- that was previously accepted. The existing types are repeated verbatim; the only change
-- is the one addition at the end.
--
-- Why not reuse 'notification': that type means an automatic message this system sent on
-- its own — the inquiry acknowledgement and the internal alert. A message an administrator
-- composed and approved is a different act with a different actor, and collapsing the two
-- would make "did a person contact this lead?" unanswerable from the timeline.
-- ===========================================================================

ALTER TABLE lead_activities DROP CONSTRAINT IF EXISTS lead_activities_type_valid;
ALTER TABLE lead_activities ADD CONSTRAINT lead_activities_type_valid CHECK (type IN (
  'inquiry_received', 'assigned', 'unassigned', 'stage_changed', 'priority_changed',
  'qualification_updated', 'note_added', 'task_created', 'task_rescheduled',
  'task_completed', 'task_cancelled', 'contact_attempt', 'customer_response',
  'quotation_discussed', 'converted', 'closed', 'reopened', 'notification',
  'communication_sent'
));
