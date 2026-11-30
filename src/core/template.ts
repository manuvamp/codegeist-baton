// Template "state of play": three short plain lines, used when Rovo has not written them. Pure.
// See docs/DESIGN.md "Template state of play".
import { excerpt } from './adf';
import { isGenericActor, midSentence } from './demo';
import { dateOnly, daysBetween, fmtDate } from './signals';
import type { GatherContext } from './signals';
import type { Signal, SignalType, StateOfPlay, WorkItem } from './types';

const MAX = 140;

const fit = (text: string): string => (text.length <= MAX ? text : excerpt(text, MAX));

/** Join sentences while they fit in one line; the first sentence is always kept (cut if needed). */
function join(parts: (string | undefined)[]): string {
  let out = '';
  for (const part of parts) {
    if (!part) continue;
    const next = out ? `${out} ${part}` : part;
    if (next.length > MAX) {
      if (!out) out = fit(part);
      break;
    }
    out = next;
  }
  return out;
}

function ago(at: string, ctx: GatherContext): string {
  const days = daysBetween(dateOnly(at), dateOnly(ctx.now)); // calendar days, so "2 days ago" matches the dates people see
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return `${days} days ago`;
}

const signal = (item: { signals: Signal[] }, type: SignalType): Signal | undefined => item.signals.find((s) => s.type === type);

/** A quoted excerpt that is cut so the whole line stays within the limit. */
function quoted(prefix: string, text: string): string {
  const room = Math.max(MAX - prefix.length - 2, 20);
  return fit(`${prefix}"${excerpt(text, room)}"`);
}

function stands(item: Omit<WorkItem, 'stateOfPlay'>, ctx: GatherContext): string {
  const f = item.facts;
  if (item.kind === 'page') {
    return join([
      f.spaceKey ? `Page in the ${f.spaceKey} space.` : 'Confluence page.',
      f.lastEditedBy && f.lastEditedAt
        ? `Last edited by ${f.lastEditedBy.displayName} on ${fmtDate(f.lastEditedAt, ctx.today)}.`
        : undefined,
    ]);
  }
  const last = f.lastActivity
    ? `Last update ${ago(f.lastActivity.at, ctx)} by ${f.lastActivity.by.displayName}.`
    : f.updated
      ? `Last update ${ago(f.updated, ctx)}.`
      : undefined;
  const dueSignal = signal(item, 'overdue') ?? signal(item, 'due_while_away') ?? signal(item, 'due_soon');
  const due = dueSignal ? `${dueSignal.reason}.` : f.dueDate ? `Due ${fmtDate(f.dueDate, ctx.today)}.` : undefined;
  return join([`${f.status ?? 'Open'}.`, item.kind === 'approval' ? 'Your approval is pending.' : undefined, last, due]);
}

function waitingOn(item: Omit<WorkItem, 'stateOfPlay'>, ctx: GatherContext): string {
  const f = item.facts;
  if (f.lastQuestion) {
    return quoted(`${f.lastQuestion.by.displayName} asked you on ${fmtDate(f.lastQuestion.at, ctx.today)}: `, f.lastQuestion.excerpt);
  }
  if (item.kind === 'approval' || signal(item, 'approval_pending')) return 'Your approval is pending. Baton cannot hand approvals over.';
  if (f.blocks && f.blocks.length > 0) {
    const first = f.blocks[0];
    const more = f.blocks.length > 1 ? ` and ${f.blocks.length - 1} more` : '';
    return fit(`It blocks ${first.key}${first.summary ? ` (${excerpt(first.summary, 50)})` : ''}${more}.`);
  }
  if (item.kind === 'page' && (f.openComments ?? 0) > 0) {
    const n = f.openComments ?? 0;
    const newest = f.recentComments?.[0];
    return fit(`${n} open comment${n === 1 ? '' : 's'} on the page${newest ? `, newest from ${newest.by.displayName}` : ''}.`);
  }
  if (item.kind === 'page' && (f.openTasks?.length ?? 0) > 0) {
    const n = f.openTasks?.length ?? 0;
    return `${n} task${n === 1 ? '' : 's'} on the page ${n === 1 ? 'is' : 'are'} still open.`;
  }
  if (f.blockedBy && f.blockedBy.length > 0) {
    return fit(`It is waiting for ${f.blockedBy.map((b) => b.key).slice(0, 3).join(', ')} to be finished.`);
  }
  return 'Nothing is blocking it.';
}

function next(item: Omit<WorkItem, 'stateOfPlay'>, ctx: GatherContext): string {
  const f = item.facts;
  const helperPerson = item.cover ?? item.candidates[0]?.person;
  const helper = helperPerson?.displayName;

  if (item.kind === 'approval') return 'Approve or decline it in Jira before you go.';

  if (f.lastQuestion) {
    const asker = f.lastQuestion.by;
    const other = helperPerson && helperPerson.accountId !== asker.accountId ? helper : undefined;
    // A generic demo actor reads badly with a possessive ("Answer A colleague (demo)'s question").
    if (isGenericActor(asker.displayName)) return fit(`Answer the question from ${midSentence(asker.displayName)}${other ? `, or ask ${other} to` : ''}.`);
    return fit(`Answer ${asker.displayName}'s question${other ? `, or ask ${other} to` : ''}.`);
  }
  if (item.kind === 'page') {
    if ((f.openComments ?? 0) > 0) return fit(helper ? `Reply to the open comments, or ask ${helper} to.` : 'Reply to the open comments before you go.');
    return fit(helper ? `Tell ${helper} where this page stands.` : 'Check the page is in a state someone else can pick up.');
  }
  const overdue = signal(item, 'overdue');
  if (overdue) {
    return fit(helper ? `Decide: move the due date, or ask ${helper} to finish it.` : ctx.alone ? 'Decide: move the due date, or finish it yourself.' : 'Decide: move the due date, or pick someone to finish it.');
  }
  const due = signal(item, 'due_while_away') ?? signal(item, 'due_soon');
  if (due?.at) {
    const when = fmtDate(due.at, ctx.today);
    return fit(helper ? `Ask ${helper} to finish it by ${when}, or move the date.` : `Finish it by ${when}, or move the date.`);
  }
  if (f.blocks && f.blocks.length > 0) {
    return fit(helper ? `Tell ${helper} that ${f.blocks[0].key} is waiting on this.` : `Tell the owner of ${f.blocks[0].key} where this stands.`);
  }
  if (helper) return fit(`Ask ${helper} to keep it moving.`);
  // Nobody else on the site: there is no one to pick, so say what the owner can do.
  if (ctx.alone) return ctx.end ? "Keep it moving yourself when you're back, or pick a cover later." : 'Keep it moving yourself, or pick a cover later.';
  return 'Pick someone to keep it moving.';
}

export function templateStateOfPlay(item: Omit<WorkItem, 'stateOfPlay'>, ctx: GatherContext): StateOfPlay {
  return {
    stands: stands(item, ctx),
    waitingOn: waitingOn(item, ctx),
    next: next(item, ctx),
    source: 'template',
    updatedAt: ctx.now,
  };
}
