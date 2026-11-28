import { useEffect, useState } from 'react';
import type { Handover, PassResult, Recap, RecapLine, TakeBackPlan } from '../../../../src/core/types';
import { api, openRovo, readableError, type AppContext } from '../api';
import { firstName, fmtDate, fmtRange, joinNames, plural } from '../format';
import { Avatar, Banner, BatonMark, Button, Icon, Modal, Spinner, Toast } from '../ui';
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
              Your work is with {firstName(h.defaultCover)} {fmtRange(h.start, h.end, ctx.today)}. Baton has been keeping notes. Read what happened while you were out, then take your work back when you are ready.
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

const SECTIONS: { key: keyof Pick<Recap, 'waitingOnYou' | 'cameBack' | 'decided' | 'closed' | 'stillWithCover' | 'quiet'>; title: (cover: string) => string; urgent?: boolean; compact?: boolean }[] = [
  { key: 'waitingOnYou', title: () => 'Waiting on you', urgent: true },
  { key: 'cameBack', title: () => 'Came back to you' },
  { key: 'decided', title: () => 'Decided' },
  { key: 'closed', title: () => 'Closed' },
  { key: 'stillWithCover', title: (c) => `Still with ${c}` },
  { key: 'quiet', title: () => 'Quiet', compact: true },
];

function Letter({ recap, h, ctx, onTakenBack }: { recap: Recap; h: Handover; ctx: AppContext; onTakenBack: (r: { handover: Handover; results: PassResult[] }) => void }) {
  const [error, setError] = useState<string>();
  const [toast, setToast] = useState<string>();
  const [showTake, setShowTake] = useState(false);
  const coverIds = new Set(h.items.filter((i) => i.include && i.kind !== 'approval' && i.cover).map((i) => i.cover!.accountId));
  // One cover: "Still with Ryan". Several: the lines name who has each item.
  const cover = coverIds.size > 1 ? 'your covers' : firstName(recap.cover ?? h.defaultCover);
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
  return (
    <>
      {error && <Banner onDismiss={() => setError(undefined)}>{error}</Banner>}
      <article className="letter" aria-labelledby="wb-title">
        <div className="dateline">
          <span>While you were out · {fmtRange(recap.period.start, recap.period.end, today)}</span>
          <span>{fmtDate(recap.generatedAt, today)}</span>
        </div>
        <h2 id="wb-title">Welcome back, {firstName(recap.owner)}.</h2>
        <p className="headline">
          {cap(headline.replace(/\.$/, ''))}. {coverIds.size > 1 ? 'Your covers' : cover} had your back; here is what happened, most important first.
        </p>
        <nav className="tally" aria-label="Sections">
          {SECTIONS.map((s) => recap[s.key].length > 0 && (
            <a key={s.key} href={`#wb-${s.key}`} className={s.urgent ? 'urgent' : ''}>{recap[s.key].length} {s.key === 'stillWithCover' ? `still with ${cover}` : s.title(cover).toLowerCase()}</a>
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
          <div className="who">Kept by Baton from Jira and Confluence. Ask for more detail, or take your work back in one step.</div>
          <Button onClick={catchUp}><Icon.spark /> Catch me up with Rovo</Button>
          <Button kind="primary" onClick={() => setShowTake(true)}><Icon.back /> Take my work back</Button>
        </div>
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
            <Avatar person={l.actor} size={18} /> {l.actor?.displayName ?? 'Someone'}{l.at ? `, ${fmtDate(l.at, today)}` : ''}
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
      title="Take your work back?"
      onClose={busy ? () => undefined : onClose}
      footer={<>
        <Button kind="subtle" onClick={onClose} disabled={busy}>Not yet</Button>
        <Button kind="primary" onClick={go} loading={busy} disabled={!plan}>{busy ? 'Taking it back…' : `Take back ${plural(back.length, 'issue')}`}</Button>
      </>}
    >
      {error && <Banner>{error}</Banner>}
      {!plan ? <div className="center"><Spinner size="lg" /> Checking where everything is now…</div> : (
        <>
          <p style={{ marginTop: 0 }}>Baton will reassign these to you and leave {cover} a short thank-you comment on each:</p>
          <ul className="plan">
            {back.length === 0 && <li className="notice">Nothing is still assigned to your cover by Baton.</li>}
            {back.map((s) => (
              <li key={s.itemId}>
                <span className="ic"><Icon.back /></span>
                <span style={{ flex: 1 }}><span className="mono" style={{ marginRight: 6 }}>{s.key}</span>{s.title}<div className="why">{s.why}</div></span>
              </li>
            ))}
          </ul>
          {alone.length > 0 && (
            <>
              <p>Left as they are:</p>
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
          <p className="muted small" style={{ marginBottom: 0 }}>The handover page gets a “Returned” line. Jira sends its usual assignment emails.</p>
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
        <Avatar person={h.defaultCover} size={40} />
        <span className="arrow"><Icon.arrow /></span>
        <BatonMark size={40} />
        <span className="arrow"><Icon.arrow /></span>
        <Avatar person={h.owner} size={40} />
      </div>
      <div className="eyebrow" style={{ marginBottom: 6 }}>Handover returned · {fmtDate(h.returnedAt ?? today, today)}</div>
      <h2>Your work is back with you.</h2>
      <p>{plural(back.size, 'issue')} reassigned to you, and {coverNames(h, [...back])} {back.size ? 'got a thank-you on each' : 'had nothing to hand back'}. Everything someone else moved on was left alone.</p>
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
  return names.length ? joinNames(names) : firstName(h.defaultCover);
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
