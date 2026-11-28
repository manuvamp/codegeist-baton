// Act 2 ledger: Jira issue events -> LedgerEntry[] for issues in an active handover.
// Runs with no user (asApp context); it only reads and writes Baton's own storage.
import type { JiraEvent } from '../core/raw';
import { eventToEntries } from '../core/ledger';
import { defaultDeps, type Deps } from './service';

/** The owner's own pass (comments, assignment) arrives as events a few minutes later: not news. */
const PASS_ECHO_MS = 10 * 60 * 1000;

export async function handleIssueEvent(event: JiraEvent, deps: Deps = defaultDeps()): Promise<number> {
  const key = event?.issue?.key;
  if (!key || event.selfGenerated) return 0;
  const h = await deps.repo.handoverForIssue(key);
  if (!h || h.status !== 'active') return 0;
  const actorId = event.user?.accountId ?? event.atlassianId;
  if (actorId === h.owner.accountId && h.passedAt && typeof event.timestamp === 'number') {
    const passed = Date.parse(h.passedAt);
    if (event.timestamp >= passed - 60_000 && event.timestamp <= passed + PASS_ECHO_MS) return 0;
  }
  const entries = eventToEntries(event, h);
  if (entries.length) await deps.repo.appendLedger(h.id, entries);
  return entries.length;
}

/** Forge trigger handler (manifest: trigger baton-issue-events -> function on-issue-event). */
export async function onIssueEvent(event: JiraEvent, _context?: unknown): Promise<void> {
  try {
    const n = await handleIssueEvent(event);
    // One line per event so `forge logs` shows what reached the ledger (no content, just ids).
    console.log(`Baton ledger: ${event?.eventType ?? '?'} ${event?.issue?.key ?? '?'} self=${!!event?.selfGenerated} entries=${n}`);
  } catch (e) {
    // Never throw from a trigger: log and move on (the recap re-reads history from REST anyway).
    console.error('Baton ledger: could not record event', event?.eventType, event?.issue?.key, e instanceof Error ? e.message : e);
  }
}

/**
 * Hourly sweep (manifest: scheduledTrigger baton-sweep). Deliberately a no-op: the UI works out
 * "due back" from the handover's end date and today's date, which getContext returns, so nothing
 * needs a stored flag. The module stays so the schedule exists if a sweep is ever needed.
 */
export async function sweep(): Promise<void> {
  console.log('Baton sweep: nothing to do (due-back is computed on read).');
}
