// Take-back plan: what goes back to the owner when they return. Pure.
import type { JiraIssue } from './raw';
import { userToPerson } from './ledger';
import { firstName, formatDate } from './render';
import type { Handover, TakeBackPlan, TakeBackStep, WorkItem } from './types';

/** Did Baton's own assign step succeed for this item (per handover.results)? */
export function assignSucceeded(h: Handover, item: WorkItem): boolean {
  return !!h.results?.some((r) => r.itemId === item.id && r.action === 'assign' && r.ok);
}

/** Who moved the issue to its current assignee, and when, from the changelog. */
function lastAssignment(issue: JiraIssue): { by?: string; byId?: string; at: string } | undefined {
  const target = issue.fields.assignee?.accountId ?? null;
  const hist = [...(issue.changelog?.histories ?? [])].sort((a, b) => Date.parse(b.created) - Date.parse(a.created));
  for (const hh of hist) {
    const it = hh.items.find((i) => i.field === 'assignee' || i.fieldId === 'assignee');
    if (it && (it.to ?? null) === target) {
      const by = userToPerson(hh.author);
      return { by: by ? firstName(by) : undefined, byId: by?.accountId, at: hh.created };
    }
  }
  return undefined;
}

function movedAwayWhy(issue: JiraIssue): string {
  const who = issue.fields.assignee ? firstName(userToPerson(issue.fields.assignee)) : undefined;
  const last = lastAssignment(issue);
  const on = last ? ` on ${formatDate(last.at)}` : '';
  if (!who) return last?.by ? `${last.by} unassigned it${on}` : 'Nobody is assigned now';
  if (!last?.by) return `Now with ${who}`;
  if (last.byId === issue.fields.assignee?.accountId) return `${who} took it over${on}`;
  return `${last.by} reassigned it to ${who}${on}`;
}

export function planTakeBack(handover: Handover, current: JiraIssue[]): TakeBackPlan {
  const byKey = new Map(current.map((i) => [i.key, i]));
  const ownerId = handover.owner.accountId;
  const steps: TakeBackStep[] = [];
  for (const item of handover.items) {
    if (item.kind !== 'issue' || !item.include) continue;
    const base = { itemId: item.id, key: item.key, title: item.title };
    const leave = (why: string): void => void steps.push({ ...base, action: 'leave_alone', why });
    if (item.mode === 'watch') { leave('Watch only'); continue; }
    if (item.mode !== 'assign') { leave(item.cover ? 'Left with you (set to Leave)' : 'Stays with you: no cover was chosen'); continue; }
    if (!item.cover) { leave('Stays with you: no cover was chosen'); continue; }
    if (!assignSucceeded(handover, item)) { leave('Baton did not reassign it, so it stayed with you'); continue; }
    const cur = item.key ? byKey.get(item.key) : undefined;
    if (!cur) { leave('Could not read it now, so Baton will not touch it'); continue; }
    if (cur.fields.status?.statusCategory?.key === 'done') { leave('Closed'); continue; }
    const assigneeId = cur.fields.assignee?.accountId;
    if (assigneeId === item.cover.accountId) {
      steps.push({ ...base, action: 'reassign_to_owner', why: `Still with ${firstName(item.cover)}, assigned by Baton` });
    } else if (assigneeId === ownerId) {
      leave('Already back with you');
    } else {
      leave(movedAwayWhy(cur));
    }
  }
  return { steps };
}
