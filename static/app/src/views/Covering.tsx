import { useEffect, useState } from 'react';
import type { Handover, LedgerEntry, WorkItem } from '../../../../src/core/types';
import { coverStateOfPlay } from '../../../../src/core/render';
import { api, openRovo, readableError, useRovo, type AppContext } from '../api';
import { addDays, firstName, fmtDate, numWord, plural, rovoOffNote } from '../format';
import { Avatar, Banner, BatonMark, Button, Icon, RiskChip, RovoNote, SourceMarker, StatusLozenge, Toast } from '../ui';
import { LedgerList } from './Ledger';
import { SimulateDemo } from './SimulateDemo';

export function CoveringTab({ ctx, onDemo }: { ctx: AppContext; onDemo: () => void }) {
  const [error, setError] = useState<string>();
  const [toast, setToast] = useState<string>();
  const rovoOn = useRovo();
  const ask = async (prompt: string) => {
    setError(undefined);
    try {
      await openRovo(prompt);
      setToast('Baton opened in Rovo.');
    } catch (e) {
      setError(readableError(e));
    }
  };

  if (!ctx.covering.length) {
    return (
      <div className="empty">
        <BatonMark size={40} />
        <h3>You are not covering anyone right now</h3>
        <p>When a teammate passes you the baton, their work shows up here: the state of play for each item and everything that has happened since. You get one mention on their handover page, not one per issue.</p>
        {!ctx.active && !ctx.returned && <Button onClick={onDemo}>Load demo data to try Baton</Button>}
        <SimulateDemo h={ctx.active} />
      </div>
    );
  }
  return (
    <>
      <h2 className="title">Covering</h2>
      <p className="lede">Work your teammates handed to you, with what has happened since they left.</p>
      {error && <Banner onDismiss={() => setError(undefined)}>{error}</Banner>}
      {rovoOn === false && <p><RovoNote>{rovoOffNote('state of play')}</RovoNote></p>}
      {ctx.covering.map((h) => <CoverBlock key={h.id} h={h} ctx={ctx} onAsk={rovoOn ? ask : undefined} />)}
      <SimulateDemo h={ctx.active} />
      {toast && <Toast onDone={() => setToast(undefined)}><Icon.spark /> {toast}</Toast>}
    </>
  );
}

function needsYouThisWeek(i: WorkItem, today: string) {
  const soon = addDays(today, 7);
  return i.risk.level === 'high' || (!!i.facts.dueDate && i.facts.dueDate <= soon);
}

function CoverBlock({ h, ctx, onAsk }: { h: Handover; ctx: AppContext; onAsk?: (p: string) => void }) {
  const [ledger, setLedger] = useState<LedgerEntry[] | null>(null);
  useEffect(() => { void api.getLedger(h.id).then(setLedger); }, [h.id]);
  const items = h.items.filter((i) => i.include && i.kind !== 'approval' && i.cover?.accountId === ctx.me.accountId);
  const urgent = items.filter((i) => needsYouThisWeek(i, ctx.today)).length;
  const who = firstName(h.owner);
  return (
    <section className="cover-block" aria-label={`Covering for ${h.owner.displayName}`}>
      <div className="cover-head">
        <Avatar person={h.owner} size={40} />
        <div>
          <div className="t">
            You are covering {plural(items.length, 'thing')} for {who}{h.end ? ` until ${fmtDate(h.end, ctx.today)}` : ''}.{' '}
            {urgent ? `${numWord(urgent)} need${urgent === 1 ? 's' : ''} you this week.` : 'Nothing needs you this week.'}
          </div>
          <div className="muted small">
            Handed over {h.passedAt ? fmtDate(h.passedAt, ctx.today) : ''}
            {h.page && <> · <a href={h.page.url} target="_blank" rel="noreferrer">Handover page</a></>}
          </div>
        </div>
      </div>
      <div className="items">
        {items.map((it) => {
          const mine = (ledger ?? []).filter((e) => e.issueKey === it.key);
          const sop = { ...it.stateOfPlay, ...coverStateOfPlay(it, h, ctx.today) }; // the cover reads it about the owner
          return (
            <article key={it.id} className={`item ${it.risk.level}`} aria-label={`${it.key ?? ''} ${it.title}`}>
              <div className="item-head">
                <RiskChip level={it.risk.level} />
                <div className="item-title">
                  <div>
                    {it.key && <span className="key">{it.key}</span>}
                    <a className="name" href={it.url} target="_blank" rel="noreferrer">{it.title}</a>
                  </div>
                  <div className="facts">
                    <StatusLozenge status={it.facts.status} category={it.facts.statusCategory} />
                    {it.facts.dueDate && <span>Due {fmtDate(it.facts.dueDate, ctx.today)}</span>}
                  </div>
                </div>
                {it.key && onAsk && (
                  <Button size="sm" onClick={() => onAsk(`What do I need to know about ${it.key}?`)}><Icon.spark /> Ask Baton</Button>
                )}
              </div>
              <div className="sop" style={{ marginTop: 12 }}>
                <div className="sop-head"><span className="eyebrow">{who}'s state of play</span><SourceMarker source={it.stateOfPlay.source} /></div>
                <span className="small muted" style={{ fontWeight: 653, paddingTop: 2 }}>Where it stands</span><span>{sop.stands}</span>
                <span className="small muted" style={{ fontWeight: 653, paddingTop: 2 }}>Waiting on</span><span>{sop.waitingOn}</span>
                <span className="small muted" style={{ fontWeight: 653, paddingTop: 2 }}>Next step</span><span>{sop.next}</span>
              </div>
              <div className="since">
                <span className="eyebrow">Since the handover</span>
                {ledger === null ? <p className="muted small">Loading…</p> : <LedgerList entries={mine} today={ctx.today} me={ctx.me} />}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
