import { useState } from 'react';
import type { Handover, PassResult, Person } from '../../../../src/core/types';
import { api, readableError } from '../api';
import { firstName, fmtDate, fmtRange, joinNames, plural } from '../format';
import { Avatar, Banner, BatonMark, Button, Icon } from '../ui';

const ACTION_LABEL: Record<PassResult['action'], string> = {
  comment: 'Commented',
  assign: 'Assigned',
  watch: 'Watcher added',
  property: 'Linked',
  page: 'Page created',
  page_comment: 'Commented',
  unassign_back: 'Back with you',
  thanks_comment: 'Thanked',
};

const FAIL_LABEL: Record<PassResult['action'], string> = {
  comment: 'Comment failed',
  assign: 'Assign failed',
  watch: 'Watch failed',
  property: 'Link failed',
  page: 'Page failed',
  page_comment: 'Comment failed',
  unassign_back: 'Reassign failed',
  thanks_comment: 'Thanks failed',
};

export function SuccessView({ h, today, onChange }: { h: Handover; today: string; onChange: (h: Handover) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const results = h.results ?? [];
  const failed = results.filter((r) => !r.ok);
  const ok = (a: PassResult['action']) => results.filter((r) => r.ok && r.action === a).length;
  const included = h.items.filter((i) => i.include && i.kind !== 'approval');
  const covers = uniq(included.map((i) => i.cover).filter(Boolean) as Person[]);
  const main = covers[0] ?? h.defaultCover;
  const others = covers.slice(1);

  const retry = async () => {
    setBusy(true);
    setError(undefined);
    try {
      onChange(await api.retryFailed(h.id));
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  };

  const itemsWithResults = h.items
    .filter((i) => results.some((r) => r.itemId === i.id))
    .map((i) => ({ item: i, res: results.filter((r) => r.itemId === i.id && r.action !== 'property') }))
    .sort((a, b) => Number(a.res.every((r) => r.ok)) - Number(b.res.every((r) => r.ok)));

  return (
    <>
      <div className="success-hero">
        <div className="baton-hand" aria-hidden="true">
          <Avatar person={h.owner} size={40} />
          <span className="arrow"><Icon.arrow /></span>
          <BatonMark size={40} />
          <span className="arrow"><Icon.arrow /></span>
          <Avatar person={main} size={40} />
          {others.map((p) => <Avatar key={p.accountId} person={p} size={32} />)}
        </div>
        <div className="eyebrow" style={{ marginBottom: 6 }}>Handover live · {fmtRange(h.start, h.end, today)}</div>
        <h2>
          {failed.length ? 'Baton passed, with ' + plural(failed.length, 'step') + ' to retry.' : `Baton passed to ${firstName(main)}${others.length ? ` and ${plural(others.length, 'other')}` : ''}.`}
        </h2>
        <p>
          {others.length ? joinNames([main, ...others].map((p) => firstName(p))) + ' were' : firstName(main) + ' was'} mentioned once on the handover page, and every item has its state of play.
          Baton keeps a ledger of what happens while you are away and catches you up when you are back{h.end ? ` on ${fmtDate(h.end, today)}` : ''}.
        </p>
        {h.page && (
          <a className="page-link" href={h.page.url} target="_blank" rel="noreferrer">
            <span className="doc"><Icon.doc /></span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="t" style={{ display: 'block' }}>{h.page.title}</span>
              <span className="muted small">Confluence page · open in a new tab</span>
            </span>
            <Icon.arrow />
          </a>
        )}
        <div className="stats">
          <div className="stat"><b>{ok('comment')}</b><span>issues commented</span></div>
          <div className="stat"><b>{ok('assign')}</b><span>assigned</span></div>
          <div className="stat"><b>{ok('watch')}</b><span>watchers added</span></div>
          <div className="stat"><b>{ok('page_comment')}</b><span>pages commented</span></div>
        </div>
      </div>

      <div style={{ height: 24 }} />
      {error && <Banner onDismiss={() => setError(undefined)}>{error}</Banner>}
      {failed.length > 0 && (
        <Banner kind="warning" action={<Button kind="primary" onClick={retry} loading={busy}>Retry failed</Button>}>
          <b>{plural(failed.length, 'step')} did not go through.</b> Everything else is done. Fix the cause below, then retry just those.
        </Banner>
      )}

      <div className="group-head" style={{ marginTop: 8 }}>
        <h3>What Baton did</h3>
        <span className="muted">{plural(itemsWithResults.length, 'item')}</span>
      </div>
      <ul className="results">
        {itemsWithResults.map(({ item, res }) => {
          const bad = res.filter((r) => !r.ok);
          return (
            <li key={item.id} className={bad.length ? 'failed' : ''}>
              <span className={`chip risk ${item.risk.level}`} style={{ minWidth: 56, justifyContent: 'center' }}>{item.risk.level}</span>
              <div className="t">
                {item.key && <span className="mono" style={{ marginRight: 8 }}>{item.key}</span>}
                <a href={item.url} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>{item.title}</a>
                {bad.map((r, i) => <div key={i} className="err">{r.error ?? 'Failed'}</div>)}
              </div>
              <Avatar person={item.cover} size={20} />
              <div className="acts">
                {res.map((r, i) => (
                  <span key={i} className={`act ${r.ok ? '' : 'fail'}`}>
                    {r.ok ? <Icon.check /> : <Icon.x />} {r.ok ? ACTION_LABEL[r.action] : FAIL_LABEL[r.action]}
                  </span>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="muted small" style={{ marginTop: 16 }}>
        Changed your mind? Use the Welcome back tab to take your work back at any time.
      </p>
    </>
  );
}

function uniq(ps: Person[]): Person[] {
  const m = new Map<string, Person>();
  ps.forEach((p) => m.set(p.accountId, p));
  return [...m.values()].sort((a, b) => count(ps, b) - count(ps, a));
}
const count = (ps: Person[], p: Person) => ps.filter((x) => x.accountId === p.accountId).length;
