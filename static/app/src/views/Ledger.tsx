import type { LedgerEntry, Person } from '../../../../src/core/types';
import { firstName, fmtDate } from '../format';

export function ledgerText(e: LedgerEntry, me?: Person): string {
  // A demo actor keeps its whole name, so the line ends in "(demo)": "Ryan Lee (demo) closed it".
  const demo = !!e.actor && /\(demo\)$/.test(e.actor.displayName ?? '');
  const who = e.actor ? (me && e.actor.accountId === me.accountId ? 'You' : demo ? e.actor.displayName : firstName(e.actor)) : 'A teammate';
  switch (e.type) {
    case 'status_changed':
      return `${who} moved it ${e.from ? `from ${e.from} ` : ''}to ${e.to ?? 'a new status'}`;
    case 'commented':
      return e.mentionsOwner ? `${who} commented and mentioned the owner` : `${who} commented`;
    case 'assignee_changed':
      return `${who} reassigned it${e.from ? ` from ${e.from}` : ''} to ${e.to ?? 'nobody'}`;
    case 'resolved':
      return `${who} resolved it${e.to ? ` (${e.to})` : ''}`;
    case 'reopened':
      return `${who} reopened it`;
    case 'due_changed':
      return `${who} moved the due date${e.from ? ` from ${e.from}` : ''} to ${e.to ?? 'none'}`;
    case 'priority_changed':
      return `${who} changed priority${e.from ? ` from ${e.from}` : ''} to ${e.to ?? ''}`;
    case 'mentioned_owner':
      return `${who} mentioned the owner`;
    default:
      return `${who} updated it`;
  }
}

export function LedgerList({ entries, today, me, empty }: { entries: LedgerEntry[]; today: string; me?: Person; empty?: string }) {
  if (!entries.length) return <p className="muted small" style={{ margin: '6px 0 0' }}>{empty ?? 'Nothing has happened since the handover.'}</p>;
  return (
    <ol className="ledger">
      {entries.map((e, i) => (
        <li key={i} className={e.mentionsOwner ? 'mention' : ''}>
          <span className="when">{fmtDate(e.at, today)}</span>
          {ledgerText(e, me)}
          {e.excerpt && <span className="ex">“{e.excerpt}”</span>}
        </li>
      ))}
    </ol>
  );
}
