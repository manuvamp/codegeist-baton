import { useEffect, useState } from 'react';
import type { Handover, PassResult, Recap, RecapLine, TakeBackPlan } from '../../../../src/core/types';
import { api, openRovo, readableError, useRovo, type AppContext } from '../api';
import { firstName, fmtDate, fmtRange, joinNames, plural, rovoOffNote } from '../format';
import { Avatar, Banner, BatonMark, Button, Icon, Modal, RovoNote, Spinner, Toast } from '../ui';
import { SimulateDemo } from './SimulateDemo';

export function WelcomeBackTab({ ctx, onReturned }: { ctx: AppContext; onReturned: (h: Handover) => void }) {
  const h = ctx.active;
  const [recap, setRecap] = useState<Recap>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<{ handover: Handover; results: PassResult[] }>();

  const load = async () => {
    if (!h) return;
    setLoading(true);
    setError(undefined);
    try {
      setRecap(await api.recap(h.id));
    } catch (e) {
      setError(readableError(e));
    } finally {
      setLoading(false);
    }
  };
  const dueBack = !!h?.end && h.end <= ctx.today;
  useEffect(() => { if (dueBack && !recap) void load(); }, [dueBack]); // eslint-disable-line react-hooks/exhaustive-deps

  if (done) return <TakenBack res={done} today={ctx.today} />;

  if (!h) {
    if (ctx.returned) {
      return (
        <div className="empty">
          <BatonMark size={40} />
          <h3>You took your work back{ctx.returned.returnedAt ? ` on ${fmtDate(ctx.returned.returnedAt, ctx.today)}` : ''}</h3>
          <p>Nothing is handed over right now. Start a new handover from the Hand over tab whenever you need one.</p>
        </div>
      );
    }
    return (
      <div className="empty">
        <BatonMark size={40} />
        <h3>Nothing to come back to yet</h3>
        <p>After you pass the baton, Baton keeps a ledger of what happens to your work. When you are back, this tab reads like a letter: what was decided, what closed, what is waiting on you, and one click to take it all back.</p>
      </div>
    );
  }

  if (!recap) {
    return (
      <>
        {error && <Banner onDismiss={() => setError(undefined)} action={<Button onClick={load}>Try again</Button>}>{error}</Banner>}
        <div className="card" style={{ padding: 32, display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
          <Avatar person={ctx.me} size={48} />
          <div style={{ flex: 1, minWidth: 240 }}>
            <h2 className="title">{dueBack ? 'Welcome back.' : 'Back already?'}</h2>
            <div className="muted">
              {hasCover(h)
                ? <>Your work is with {firstName(h.defaultCover ?? h.items.find((i) => i.cover)?.cover)} {fmtRange(h.start, h.end, ctx.today)}. Baton has been keeping notes. </>
                : <>No cover was chosen, so your work stayed with you {fmtRange(h.start, h.end, ctx.today)} and Baton only recorded what happened. </>}
              Read what happened while you were out, then close the handover when you are ready.
            </div>
          </div>
          <Button kind="primary" size="lg" onClick={load} loading={loading}>{loading ? 'Reading what happened…' : "I'm back"}</Button>
        </div>
        <SimulateDemo h={h} />
      </>
    );
  }

  return (
    <>
      <Letter recap={recap} h={h} ctx={ctx} onTakenBack={(r) => { setDone(r); onReturned(r.handover); }} />
      <SimulateDemo h={h} onDone={() => void load()} />
    </>
  );
}

/** Does any item (or the default) name a cover? When not, the wording never mentions one. */
function hasCover(h: Handover): boolean {
  return !!h.defaultCover || h.items.some((i) => i.include && i.kind !== 'approval' && i.cover);
}

const SECTIONS: { key: keyof Pick<Recap, 'waitingOnYou' | 'cameBack' | 'decided' | 'closed' | 'stillWithCover' | 'quiet'>; title: (cover: string) => string; urgent?: boolean; compact?: boolean }[] = [
  { key: 'waitingOnYou', title: () => 'Waiting on you', urgent: true },
  { key: 'cameBack', title: () => 'Came back to you' },
  { key: 'decided', title: () => 'Decided' },
  { key: 'closed', title: () => 'Closed' },
  { key: 'stillWithCover', title: (c) => (c ? `Still with ${c}` : 'Still moving') },
  { key: 'quiet', title: () => 'Quiet', compact: true },
];

function Letter({ recap, h, ctx, onTakenBack }: { recap: Recap; h: Handover; ctx: AppContext; onTakenBack: (r: { handover: Handover; results: PassResult[] }) => void }) {
  const [error, setError] = useState<string>();
  const [toast, setToast] = useState<string>();
  const [showTake, setShowTake] = useState(false);
  const coverIds = new Set(h.items.filter((i) => i.include && i.kind !== 'approval' && i.cover).map((i) => i.cover!.accountId));
  // One cover: "Still with Ryan". Several: the lines name who has each item.
  const covered = hasCover(h);
  const cover = !covered ? '' : coverIds.size > 1 ? 'your covers' : firstName(recap.cover ?? h.defaultCover ?? h.items.find((i) => i.cover)?.cover);
  const rovoOn = useRovo();
  const catchUp = async () => {
    setError(undefined);
    try {
      await openRovo(`Catch me up on my handover ${h.id}.`);
      setToast('Baton opened in Rovo.');
    } catch (e) {
      setError(readableError(e));
    }
  };
  const today = recap.generatedAt.slice(0, 10);
  const headline = recap.headline.replace(/^While you were out \([^)]*\):\s*/i, '');
  const range = fmtRange(recap.period.start, recap.period.end, today);
  const generated = fmtDate(recap.generatedAt, today);
  return (
    <>
      {error && <Banner onDismiss={() => setError(undefined)}>{error}</Banner>}
      <article className="letter" aria-labelledby="wb-title">
        <div className="dateline">
          <span>While you were out · {range}</span>
          {generated !== range && <span>{generated}</span>}
        </div>
        <h2 id="wb-title">Welcome back, {firstName(recap.owner)}.</h2>
        <p className="headline">
          {cap(headline.replace(/\.$/, ''))}. {covered ? `${coverIds.size > 1 ? 'Your covers' : cover} had your back; here is what happened, most important first.` : 'No cover was chosen, so Baton only recorded it; here is what happened, most important first.'}
        </p>
        <nav className="tally" aria-label="Sections">
          {SECTIONS.map((s) => recap[s.key].length > 0 && (
            <a key={s.key} href={`#wb-${s.key}`} className={s.urgent ? 'urgent' : ''}>{recap[s.key].length} {s.title(cover).toLowerCase()}</a>
          ))}
        </nav>

        {SECTIONS.map((s) => {
          const lines = recap[s.key];
          if (!lines.length) return null;
          return (
            <section key={s.key} id={`wb-${s.key}`} className={s.urgent ? 'urgent' : ''} aria-labelledby={`wbh-${s.key}`}>
              <h3 id={`wbh-${s.key}`}>{s.title(cover)} <span className="n">{lines.length}</span></h3>
              {s.compact ? (
                <div className="compact-list">
                  {lines.map((l, i) => <a key={i} href={l.url} target="_blank" rel="noreferrer"><span className="mono">{l.key}</span> {l.title}</a>)}
                </div>
              ) : (
                lines.map((l, i) => <Line key={i} l={l} today={today} decided={s.key === 'decided'} />)
              )}
            </section>
          );
        })}

        <div className="signoff">
          <BatonMark size={28} />
          <div className="who">Kept by Baton from Jira{h.page ? ' and Confluence' : ''}. {rovoOn === false ? 'Take your work back in one step.' : 'Ask for more detail, or take your work back in one step.'}</div>
          {rovoOn && <Button onClick={catchUp}><Icon.spark /> Catch me up with Rovo</Button>}
          <Button kind="primary" onClick={() => setShowTake(true)}><Icon.back /> Take my work back</Button>
        </div>
        {rovoOn === false && <p className="rovo-quiet"><RovoNote>{rovoOffNote('recap')}</RovoNote></p>}
      </article>
      {showTake && <TakeBackModal h={h} onClose={() => setShowTake(false)} onDone={onTakenBack} />}
      {toast && <Toast onDone={() => setToast(undefined)}><Icon.spark /> {toast}</Toast>}
    </>
  );
}

function Line({ l, today, decided }: { l: RecapLine; today: string; decided?: boolean }) {
  return (
    <div className="rl">
      <div className="top">
        {l.key && <span className="key">{l.key}</span>}
        <a href={l.url} target="_blank" rel="noreferrer">{l.title}</a>
        {l.at && !decided && <span className="when">{fmtDate(l.at, today)}</span>}
      </div>
      {decided && l.quote ? (
        <blockquote className="decision">
          {l.quote}
          <footer>
            {l.actor && <Avatar person={l.actor} size={18} />} {[l.actor?.displayName, l.at ? fmtDate(l.at, today) : ''].filter(Boolean).join(', ')}
          </footer>
        </blockquote>
      ) : (
        <div className="txt">{l.text}</div>
      )}
    </div>
  );
}

function TakeBackModal({ h, onClose, onDone }: { h: Handover; onClose: () => void; onDone: (r: { handover: Handover; results: PassResult[] }) => void }) {
  const [plan, setPlan] = useState<TakeBackPlan>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => { void api.takeBackPlan(h).then(setPlan); }, [h]);
  const back = plan?.steps.filter((s) => s.action === 'reassign_to_owner') ?? [];
  const alone = plan?.steps.filter((s) => s.action === 'leave_alone') ?? [];
  const cover = coverNames(h, back.map((s) => s.itemId));
  const nothing = !!plan && back.length === 0;
  const go = async () => {
    setBusy(true);
    setError(undefined);
    try {
      onDone(await api.takeBack(h.id, back.map((s) => s.itemId)));
    } catch (e) {
      setError(readableError(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      title={nothing ? 'Close the handover?' : 'Take your work back?'}
      onClose={busy ? () => undefined : onClose}
      footer={<>
        <Button kind="subtle" onClick={onClose} disabled={busy}>Not yet</Button>
        <Button kind="primary" onClick={go} loading={busy} disabled={!plan}>{busy ? (nothing ? 'Closing…' : 'Taking it back…') : nothing ? 'Mark handover as returned' : `Take back ${plural(back.length, 'issue')}`}</Button>
      </>}
    >
      {error && <Banner>{error}</Banner>}
      {!plan ? <div className="center"><Spinner size="lg" /> Checking where everything is now…</div> : (
        <>
          {nothing
            ? <p style={{ marginTop: 0 }}><b>Nothing to take back:</b> no items were reassigned while you were away. You can still close the handover.</p>
            : <p style={{ marginTop: 0 }}>Baton will reassign these to you and leave {cover} a short thank-you comment on each:</p>}
          <ul className="plan">
            {back.map((s) => (
              <li key={s.itemId}>
                <span className="ic"><Icon.back /></span>
                <span style={{ flex: 1 }}><span className="mono" style={{ marginRight: 6 }}>{s.key}</span>{s.title}<div className="why">{s.why}</div></span>
              </li>
            ))}
          </ul>
          {alone.length > 0 && (
            <>
              <p>{nothing ? 'Where everything is:' : 'Left as they are:'}</p>
              <ul className="plan">
                {alone.map((s) => (
                  <li key={s.itemId}>
                    <span className="ic" style={{ background: 'transparent' }}><Icon.check /></span>
                    <span style={{ flex: 1 }}><span className="mono" style={{ marginRight: 6 }}>{s.key}</span>{s.title}<div className="why">{s.why}</div></span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="muted small" style={{ marginBottom: 0 }}>{[h.page ? 'The handover page gets a “Returned” line.' : '', nothing ? '' : 'Jira sends its usual assignment emails.'].filter(Boolean).join(' ') || 'Closing records the return date; no issue changes.'}</p>
        </>
      )}
    </Modal>
  );
}

function TakenBack({ res, today }: { res: { handover: Handover; results: PassResult[] }; today: string }) {
  const h = res.handover;
  const ok = res.results.filter((r) => r.ok);
  const back = new Set(ok.filter((r) => r.action === 'unassign_back').map((r) => r.itemId));
  const failed = res.results.filter((r) => !r.ok);
  return (
    <div className="success-hero">
      <div className="baton-hand" aria-hidden="true">
        {back.size > 0 && h.defaultCover && <><Avatar person={h.defaultCover} size={40} /><span className="arrow"><Icon.arrow /></span></>}
        <BatonMark size={40} />
        <span className="arrow"><Icon.arrow /></span>
        <Avatar person={h.owner} size={40} />
      </div>
      <div className="eyebrow" style={{ marginBottom: 6 }}>Handover returned · {fmtDate(h.returnedAt ?? today, today)}</div>
      <h2>{back.size ? 'Your work is back with you.' : 'Handover returned.'}</h2>
      {back.size
        ? <p>{plural(back.size, 'issue')} reassigned to you, and {coverNames(h, [...back])} got a thank-you on each. Everything anyone else moved on was left alone.</p>
        : <p>Nothing to take back: no items were reassigned while you were away. Your handover is marked as returned{h.page ? ' and the handover page has its Returned line' : ''}.</p>}
      {failed.length > 0 && <div style={{ marginTop: 16 }}><Banner kind="warning">{plural(failed.length, 'step')} did not go through: {failed.map((f) => f.error).filter(Boolean).join(' ')}</Banner></div>}
      <ul className="results" style={{ marginTop: 20 }}>
        {h.items.filter((i) => back.has(i.id)).map((i) => (
          <li key={i.id}>
            <span className="mono">{i.key}</span>
            <span className="t">{i.title}</span>
            <span className="act"><Icon.check /> Back with you</span>
          </li>
        ))}
      </ul>
      {h.page && <a className="page-link" href={h.page.url} target="_blank" rel="noreferrer"><span className="doc"><Icon.doc /></span><span style={{ flex: 1 }}><span className="t">{h.page.title}</span><div className="muted small">Marked as returned</div></span><Icon.arrow /></a>}
    </div>
  );
}

/** First names of the covers of these items: "Ryan", "Max and Ryan". */
function coverNames(h: Handover, itemIds: string[]): string {
  const ids = new Set(itemIds);
  const names = [...new Set(h.items.filter((i) => ids.has(i.id) && i.cover).map((i) => firstName(i.cover)))];
  return names.length ? joinNames(names) : h.defaultCover ? firstName(h.defaultCover) : 'your cover';
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
