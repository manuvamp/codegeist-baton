import { useEffect, useState } from 'react';
import type { IssueBrief } from '../../../../src/core/types';
import { coverStateOfPlay } from '../../../../src/core/render';
import { api, IS_MOCK, openRovo, readableError, useRovo } from '../api';
import { TODAY } from '../mock/seed';
import { firstName, fmtDate, NO_COVER, rovoOffNote } from '../format';
import { Avatar, Banner, BatonMark, Button, Icon, RovoNote, SourceMarker, Spinner, Toast } from '../ui';
import { LedgerList } from './Ledger';

export function IssuePanel({ issueKey }: { issueKey?: string }) {
  const [brief, setBrief] = useState<IssueBrief | null | undefined>(undefined);
  const [error, setError] = useState<string>();
  const [toast, setToast] = useState<string>();
  const rovoOn = useRovo();
  useEffect(() => {
    if (!issueKey) { setBrief(null); return; }
    api.issueBrief(issueKey).then(setBrief).catch((e) => setError(readableError(e)));
  }, [issueKey]);

  if (error) return <div className="panel"><Banner>{error}</Banner></div>;
  if (brief === undefined) return <div className="panel quiet"><Spinner /> Checking for a handover…</div>;
  if (!brief) return <div className="panel"><div className="quiet"><BatonMark size={16} /> This issue is not part of a handover.</div></div>;

  const { handover: h, item } = brief;
  const today = brief.today ?? (IS_MOCK ? TODAY : new Date().toISOString().slice(0, 10));
  const ask = async () => {
    try {
      await openRovo(`What do I need to know about ${issueKey}?`);
      setToast('Baton opened in Rovo.');
    } catch (e) {
      setError(readableError(e));
    }
  };
  // The saved lines speak to the owner ("while you are away"): a cover or anyone else reads them about the owner.
  const sop = brief.viewer === 'owner' || brief.viewer === undefined ? item.stateOfPlay : { ...item.stateOfPlay, ...coverStateOfPlay(item, h, today) };
  const status = h.status === 'returned' ? 'returned' : h.end ? `back ${fmtDate(h.end, today)}` : 'not coming back to it';
  return (
    <div className="panel">
      <div className="handed">
        <Avatar person={h.owner} size={24} />
        <span>
          Handed over by <b>{firstName(h.owner)}</b>{item.cover && <> to <b>{firstName(item.cover)}</b></>}
          {h.passedAt ? ` on ${fmtDate(h.passedAt, today)}` : ` from ${fmtDate(h.start, today)}`}, {status}.
          {!item.cover && ` ${NO_COVER}`}
          {h.page && <> <a href={h.page.url} target="_blank" rel="noreferrer">Handover page</a></>}
        </span>
      </div>
      <div className="sop">
        <div className="sop-head"><span className="eyebrow">State of play</span><SourceMarker source={item.stateOfPlay.source} /></div>
        <span className="small muted" style={{ fontWeight: 653, paddingTop: 6 }}>Stands</span><span className="v">{sop.stands}</span>
        <span className="small muted" style={{ fontWeight: 653, paddingTop: 6 }}>Waiting on</span><span className="v">{sop.waitingOn}</span>
        <span className="small muted" style={{ fontWeight: 653, paddingTop: 6 }}>Next</span><span className="v">{sop.next}</span>
      </div>
      <h4>Since the handover</h4>
      <LedgerList entries={brief.ledger} today={today} />
      <div style={{ marginTop: 14 }}>
        {rovoOn && <Button size="sm" onClick={ask}><Icon.spark /> Ask Baton about this issue</Button>}
        {rovoOn === false && <RovoNote>{rovoOffNote('handover')}</RovoNote>}
      </div>
      {toast && <Toast onDone={() => setToast(undefined)}>{toast}</Toast>}
    </div>
  );
}
