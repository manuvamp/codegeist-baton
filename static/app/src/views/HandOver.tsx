import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Handover, ItemPatch, Person, Reason, RiskLevel, WorkItem } from '../../../../src/core/types';
import { api, openRovo, readableError, useRovo, type AppContext, type Space } from '../api';
import { spaceLabel } from '../../../../src/core/projects';
import { addDays, firstName, fmtRange, joinNames, numWord, plural, REASON_LABEL } from '../format';
import { storageToSafeHtml } from '../storage';
import { ALONE, Banner, BatonMark, Button, Icon, Modal, Segmented, Spinner, Toast, UserSearch } from '../ui';
import { DemoCallout } from './DemoData';
import { ItemCard } from './ItemCard';
import { SuccessView } from './Success';

export function HandOverTab({ ctx, onChanged, onDemoDone }: { ctx: AppContext; onChanged: (h: Handover | undefined) => void; onDemoDone?: () => void }) {
  const [h, setH] = useState<Handover | undefined>(ctx.active ?? ctx.draft);
  useEffect(() => setH(ctx.active ?? ctx.draft), [ctx.active, ctx.draft]);
  const update = (x: Handover | undefined) => { setH(x); onChanged(x); };

  if (h?.status === 'active') return <SuccessView h={h} today={ctx.today} onChange={update} />;
  if (h?.status === 'draft') return <Results h={h} ctx={ctx} onChange={update} />;
  return <HandoverForm ctx={ctx} onGathered={update} onDemoDone={onDemoDone} />;
}

// ---------------------------------------------------------------- form + gathering
const STEPS = ['Your open issues', 'Questions waiting on you', 'Due dates while you are away', 'Approvals waiting for you', 'Confluence pages you own', 'Ranking risk and picking covers'];

function HandoverForm({ ctx, onGathered, onDemoDone }: { ctx: AppContext; onGathered: (h: Handover) => void; onDemoDone?: () => void }) {
  const [reason, setReason] = useState<Reason>('leave');
  const [start, setStart] = useState(addDays(ctx.today, 2));
  const [end, setEnd] = useState(addDays(ctx.today, 17));
  const [cover, setCover] = useState<Person | undefined>();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string>();
  const [alone, setAlone] = useState(false); // the people search finds nobody besides you

  useEffect(() => { void api.searchUsers('').then((r) => setAlone(r.length === 0)).catch(() => undefined); }, []);

  useEffect(() => {
    if (!busy) return;
    setStep(0);
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 650);
    return () => clearInterval(t);
  }, [busy]);

  const invalid = !start || (reason !== 'leaving' && (!end || end < start));
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    if (invalid) return;
    setBusy(true);
    setError(undefined);
    try {
      const h = await api.gather({ reason, start, end: reason === 'leaving' ? undefined : end, defaultCover: cover, note: note.trim() || undefined });
      onGathered(h);
    } catch (err) {
      setError(readableError(err));
      setBusy(false);
    }
  };

  if (busy) {
    return (
      <div className="card gathering" aria-live="polite">
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <Spinner size="lg" />
          <div>
            <h2 className="title" style={{ margin: 0 }}>Gathering your work</h2>
            <div className="muted">Reading Jira and Confluence as you. Nothing is changed.</div>
          </div>
        </div>
        <ul className="checklist">
          {STEPS.map((s, i) => (
            <li key={s} className={i < step ? 'done' : i === step ? 'now' : 'wait'}>
              <span className="tick">{i < step ? <Icon.check /> : i === step ? <Spinner /> : null}</span>
              {s}{i === step ? '…' : ''}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <>
      <h2 className="title">Hand over your work</h2>
      <p className="lede">Baton finds what you are on, what is waiting on you and what falls due while you are away, then writes a short state of play for each so your cover can pick it up cold.</p>
      <DemoCallout onDone={() => onDemoDone?.()} />
      {error && <Banner onDismiss={() => setError(undefined)}>{error}</Banner>}
      <form className="card form" onSubmit={go}>
        <div className="field">
          <span className="label" id="reason-label">Why are you handing over?</span>
          <Segmented<Reason>
            label="Why are you handing over?"
            value={reason}
            onChange={setReason}
            options={(Object.keys(REASON_LABEL) as Reason[]).map((r) => ({ value: r, label: REASON_LABEL[r] }))}
          />
        </div>
        <div className="row">
          <div className="field">
            <label htmlFor="start">{reason === 'leaving' ? 'Last day' : 'Away from'}</label>
            <input id="start" type="date" className="input" value={start} min={ctx.today} onChange={(e) => setStart(e.target.value)} required />
          </div>
          {reason !== 'leaving' && (
            <div className="field">
              <label htmlFor="end">Back on</label>
              <input id="end" type="date" className="input" value={end} min={start} onChange={(e) => setEnd(e.target.value)} required aria-invalid={!!end && end < start} />
              {end && end < start && <span className="hint" style={{ color: 'var(--ds-text-danger,#ae2e24)' }}>Back date must be after the start date.</span>}
            </div>
          )}
        </div>
        <div className="field">
          <label htmlFor="cover">Default cover</label>
          <UserSearch id="cover" value={cover} onChange={setCover} placeholder="Who covers for you, unless Baton suggests someone closer?" />
          <span className="hint">{alone && !cover ? ALONE : 'Baton suggests a better person per item when someone knows it well, and says why. Optional: with no cover, Baton only records the state of play.'}</span>
        </div>
        <div className="field">
          <label htmlFor="note">Note for your cover <span className="muted">(optional)</span></label>
          <textarea id="note" className="textarea" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reachable on phone for P1 only." />
        </div>
        <div className="form-actions">
          <Button kind="primary" size="lg" type="submit" disabled={invalid}>Gather my work</Button>
          <span className="muted small">Read only. Nothing changes in Jira or Confluence until you pass the baton.</span>
        </div>
      </form>
    </>
  );
}

// ---------------------------------------------------------------- results
export const DEMO_ONLY_NOTE = 'Demo data is loaded, so only the demo items are included. Tick any other item to include it.';
const GROUPS: { level: RiskLevel; title: string; hint: string }[] = [
  { level: 'high', title: 'High risk', hint: 'Sort these before you go' },
  { level: 'medium', title: 'Medium risk', hint: 'Your cover will need these' },
  { level: 'low', title: 'Low risk', hint: 'Can wait' },
];

function Results({ h, ctx, onChange: onChangeProp }: { h: Handover; ctx: AppContext; onChange: (h: Handover | undefined) => void }) {
  const [error, setError] = useState<string>();
  const rovoOn = useRovo();
  const [confluence, setConfluence] = useState<{ spaces?: Space[]; failed: boolean }>({ failed: false });
  const [polling, setPolling] = useState<{ until: number; seen: number } | null>(null);
  const [flash, setFlash] = useState<Set<string>>(new Set());
  const [showPreview, setShowPreview] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [toast, setToast] = useState<string>();
  const [discarding, setDiscarding] = useState(false);
  const hRef = useRef(h);
  hRef.current = h;
  const changeRef = useRef(onChangeProp);
  changeRef.current = onChangeProp;
  const onChange = useCallback((x: Handover | undefined) => changeRef.current(x), []);

  useEffect(() => {
    api.listSpaces().then((spaces) => setConfluence({ spaces, failed: false })).catch(() => setConfluence({ failed: true }));
  }, []);
  const noConfluence = !h.spaceId && (confluence.failed || (confluence.spaces !== undefined && confluence.spaces.length === 0));
  const [alone, setAlone] = useState(false); // the people search finds nobody besides you: no cover to pick
  useEffect(() => { void api.searchUsers('').then((r) => setAlone(r.length === 0)).catch(() => undefined); }, []);

  const work = h.items.filter((i) => i.kind !== 'approval');
  const approvals = h.items.filter((i) => i.kind === 'approval');
  const byLevel = (l: RiskLevel) => work.filter((i) => i.risk.level === l);
  const highCount = h.items.filter((i) => i.risk.level === 'high').length;
  // One note per distinct message (Confluence pages and tasks fail together), without a doubled full stop.
  const sourceNotes = [...new Set(h.sourceStatus.filter((s) => !s.ok).map((s) => (s.error ?? 'One source could not be read').trim().replace(/[.\s]+$/, '')))];
  const rovoCount = h.items.filter((i) => i.stateOfPlay.source === 'rovo').length;

  const patch = useCallback(async (p: ItemPatch) => {
    const before = hRef.current;
    // optimistic
    const next: Handover = {
      ...before,
      items: before.items.map((i) => (i.id !== p.id ? i : {
        ...i,
        ...(p.cover !== undefined ? { cover: p.cover ?? undefined } : {}),
        ...(p.mode ? { mode: p.mode } : {}),
        ...(p.include !== undefined ? { include: p.include } : {}),
        ...(p.stateOfPlay ? { stateOfPlay: { ...i.stateOfPlay, ...p.stateOfPlay, source: 'edited' as const } } : {}),
      })),
    };
    onChange(next);
    try {
      onChange(await api.updateItems(before.id, [p]));
    } catch (e) {
      onChange(before);
      setError(`Could not save that change. ${readableError(e)}`);
    }
  }, [onChange]);

  // Rovo: open the agent, then poll the draft every 3 s for up to 90 s.
  const writeWithRovo = async () => {
    setError(undefined);
    try {
      await openRovo(`Write the state of play for my handover ${h.id}.`);
      setToast('Baton opened in Rovo. Cards update here as it writes.');
      setPolling({ until: Date.now() + 90_000, seen: rovoCount });
    } catch (e) {
      setError(readableError(e));
    }
  };
  useEffect(() => {
    if (!polling) return;
    let stable = 0;
    const t = setInterval(async () => {
      if (Date.now() > polling.until) { setPolling(null); return; }
      try {
        const fresh = await api.getHandover(hRef.current.id);
        const prev = new Map(hRef.current.items.map((i) => [i.id, i.stateOfPlay]));
        const changed = fresh.items.filter((i) => i.stateOfPlay.source === 'rovo' && prev.get(i.id)?.source !== 'rovo').map((i) => i.id);
        if (changed.length) {
          setFlash(new Set(changed));
          setTimeout(() => setFlash(new Set()), 2600);
          onChange(fresh);
          stable = 0;
        } else if (fresh.items.some((i) => i.stateOfPlay.source === 'rovo')) {
          stable += 1;
          if (stable >= 3) setPolling(null);
        }
      } catch { /* keep polling quietly */ }
    }, 3000);
    return () => clearInterval(t);
  }, [polling, onChange]);

  const discard = async () => {
    setDiscarding(true);
    try {
      await api.discardDraft(h.id);
      onChange(undefined);
    } catch (e) {
      setError(readableError(e));
      setDiscarding(false);
    }
  };

  return (
    <>
      <div className="summary">
        <div>
          <div className="big">
            {plural(h.items.length, 'thing')}.{' '}
            {highCount > 0 ? <em>{numWord(highCount)} need{highCount === 1 ? 's' : ''} attention before you go.</em> : 'Nothing urgent.'}
          </div>
          <div className="meta">
            {REASON_LABEL[h.reason]}, {fmtRange(h.start, h.end, ctx.today)}
            {h.defaultCover && <> · Default cover {h.defaultCover.displayName}</>}
          </div>
        </div>
        <div className="counts" aria-label="By risk">
          <div className="count"><b>{byLevel('high').length + approvals.filter((a) => a.risk.level === 'high').length}</b><span>High</span></div>
          <div className="count"><b>{byLevel('medium').length + approvals.filter((a) => a.risk.level === 'medium').length}</b><span>Medium</span></div>
          <div className="count"><b>{byLevel('low').length + approvals.filter((a) => a.risk.level === 'low').length}</b><span>Low</span></div>
        </div>
      </div>
      {sourceNotes.map((note) => (
        <p key={note} className="source-note"><Icon.info /> {note}. Everything else was gathered.</p>
      ))}
      {sourceNotes.length === 0 && <div style={{ height: 12 }} />}

      {error && <Banner onDismiss={() => setError(undefined)}>{error}</Banner>}

      {h.demoOnly && <p className="source-note"><Icon.info /> {DEMO_ONLY_NOTE}</p>}

      <div className="toolbar">
        {rovoOn === null ? null : rovoOn ? (
          polling ? (
            <span className="rovo-status" role="status"><Spinner /> Rovo is writing… {rovoCount} of {work.length} written</span>
          ) : (
            <Button onClick={writeWithRovo}><Icon.spark /> Write it with Rovo</Button>
          )
        ) : (
          <span className="note-inline">Rovo is off on this site, so Baton wrote each state of play from a template. Edit any line.</span>
        )}
        {polling && <Button kind="subtle" size="sm" onClick={() => setPolling(null)}>Stop waiting</Button>}
        <span className="spacer" />
        <Button onClick={() => setShowPreview(true)}><Icon.doc /> Preview page</Button>
        <Button kind="baton" onClick={() => setShowPass(true)} style={{ height: 32, fontSize: 14, padding: '0 14px' }}>Pass the baton</Button>
      </div>

      {GROUPS.map((g) => {
        const list = byLevel(g.level);
        if (!list.length) return null;
        return (
          <section className="group" key={g.level} aria-labelledby={`g-${g.level}`}>
            <div className="group-head">
              <h3 id={`g-${g.level}`}>{g.title}</h3>
              <span className="muted">{list.length} · {g.hint}</span>
            </div>
            <div className="items">
              {list.map((it) => <ItemCard key={it.id} item={it} today={ctx.today} ownerId={h.owner.accountId} flash={flash.has(it.id)} alone={alone} onPatch={patch} />)}
            </div>
          </section>
        );
      })}

      {approvals.length > 0 && (
        <section className="decide" aria-labelledby="decide-h">
          <h3 className="section" id="decide-h" style={{ marginBottom: 2 }}>Decide before you go</h3>
          <div className="muted small">Jira cannot hand approvals to someone else, so these need your answer first.</div>
          <ul>
            {approvals.map((a) => (
              <li key={a.id}>
                <span className="chip risk medium">Approval</span>
                <span className="t">
                  <span className="mono" style={{ marginRight: 8 }}>{a.key}</span>
                  <a href={a.url} target="_blank" rel="noreferrer">{a.title}</a>
                  <div className="muted small">{a.facts.approvalName ?? 'Approval'} · {a.facts.reporter ? `requested by ${a.facts.reporter.displayName}` : 'requester not shown'}</div>
                </span>
                <a className="btn sm" href={a.url} target="_blank" rel="noreferrer">Open to decide</a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="actions-bar">
        <div>
          <div style={{ fontWeight: 600 }}>Ready when you are.</div>
          <div className="muted small">You will see exactly what Baton will do before anything changes.</div>
        </div>
        <span className="spacer" />
        <Button kind="subtle" onClick={discard} loading={discarding}>Start over</Button>
        <Button onClick={() => setShowPreview(true)}>Preview page</Button>
        <Button kind="baton" onClick={() => setShowPass(true)}>Pass the baton</Button>
      </div>

      {showPreview && <PreviewModal h={h} noConfluence={noConfluence} onClose={() => setShowPreview(false)} />}
      {showPass && <PassModal h={h} spaces={confluence.spaces} spacesFailed={confluence.failed} onClose={() => setShowPass(false)} onPassed={(x) => { setShowPass(false); onChange(x); }} onChange={onChange} />}
      {toast && <Toast onDone={() => setToast(undefined)}><Icon.spark /> {toast}</Toast>}
    </>
  );
}

// ---------------------------------------------------------------- preview
function PreviewModal({ h, noConfluence, onClose }: { h: Handover; noConfluence: boolean; onClose: () => void }) {
  const [page, setPage] = useState<{ title: string; html: string }>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    const names: Record<string, string> = {};
    for (const p of [h.owner, h.defaultCover, ...h.items.map((i) => i.cover)]) if (p) names[p.accountId] = p.displayName;
    api.previewPage(h.id)
      .then((r) => setPage({ title: r.title, html: storageToSafeHtml(r.storageHtml, names) }))
      .catch((e) => setError(readableError(e)));
  }, [h]);
  return (
    <Modal title={noConfluence ? 'Handover summary (Confluence not available: Baton will not create this page)' : 'Preview the handover page'} wide onClose={onClose} footer={<Button kind="primary" onClick={onClose}>Done</Button>}>
      <p className="muted small" style={{ marginTop: 0 }}>
        {noConfluence
          ? 'This site has no Confluence, so Baton will not create a page. The summary shows what it would say; the comments on your issues carry the same lines. Edit the cards to change it.'
          : 'This is the Confluence page Baton will create. Edit the cards to change it.'}
      </p>
      {error && <Banner>{error}</Banner>}
      {!page && !error && <div className="center"><Spinner size="lg" /> Rendering the page…</div>}
      {page && (
        <div className="preview-doc">
          <h1>{page.title}</h1>
          <div dangerouslySetInnerHTML={{ __html: page.html }} />
        </div>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------- pass confirm
function PassModal({ h, spaces, spacesFailed, onClose, onPassed }: { h: Handover; spaces?: Space[]; spacesFailed: boolean; onClose: () => void; onPassed: (h: Handover) => void; onChange: (h: Handover) => void }) {
  const [picked, setPicked] = useState<string | undefined>(h.spaceId);
  const spaceId = picked ?? spaces?.[0]?.id;
  const setSpaceId = setPicked;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const plan = useMemo(() => buildPlan(h), [h]);
  const space = spaces?.find((s) => s.id === spaceId);
  // No Confluence, or no space the user can create pages in: the Jira steps still run, the page is skipped.
  const noConfluence = !h.spaceId && (spacesFailed || (spaces !== undefined && spaces.length === 0));

  const confirm = async () => {
    setBusy(true);
    setError(undefined);
    try {
      onPassed(await api.pass(h.id, spaceId && spaceId !== h.spaceId ? spaceId : undefined));
    } catch (e) {
      setError(readableError(e));
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Pass the baton?"
      icon={<BatonMark size={28} />}
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <Button kind="subtle" onClick={onClose} disabled={busy}>Not yet</Button>
          <Button kind="baton" onClick={confirm} loading={busy} disabled={!spaceId && !noConfluence}>{busy ? 'Passing the baton…' : 'Pass the baton'}</Button>
        </>
      }
    >
      <p style={{ marginTop: 0 }}>Baton will do exactly this, as you:</p>
      {error && <Banner>{error}</Banner>}
      <ul className="plan">
        <li>
          <span className="ic"><Icon.doc /></span>
          <span style={{ flex: 1 }}>{noConfluence ? 'Skipped: Confluence is not available' : <>Create 1 Confluence page in {space ? <b>{spaceLabel(space)}</b> : 'your space'}</>}</span>
        </li>
        {plan.map((p, i) => (
          <li key={i}><span className="ic">{p.icon}</span><span style={{ flex: 1 }}>{p.text}</span></li>
        ))}
        {willAssign(h) && <li className="notice"><span className="ic"><Icon.mail /></span><span>Jira will also send its usual assignment emails.</span></li>}
      </ul>
      {!noConfluence && <div className="field">
        <label htmlFor="space">Confluence space for the page</label>
        {spaces ? (
          <select id="space" className="select" value={spaceId ?? ''} onChange={(e) => setSpaceId(e.target.value)} disabled={busy}>
            {spaces.length === 0 && <option value="">No space you can create pages in</option>}
            {spaces.map((s) => <option key={s.id} value={s.id}>{spaceLabel(s)}</option>)}
          </select>
        ) : (
          <div className="muted"><Spinner /> Loading spaces…</div>
        )}
      </div>}
      <p className="muted small" style={{ marginBottom: 0 }}>{coverMentionLine(h, noConfluence)}</p>
    </Modal>
  );
}

/** At least one included issue will be assigned to a cover (only then does Jira send assignment emails). */
function willAssign(h: Handover): boolean {
  return h.items.some((i) => i.include && i.kind === 'issue' && i.mode === 'assign' && !!i.cover);
}

function coverMentionLine(h: Handover, noConfluence: boolean) {
  const covers = uniqCovers(h.items.filter((i) => i.include && i.kind !== 'approval'));
  if (!covers.length) return 'No cover chosen: this stays with you, Baton only records it. Baton comments on your issues; nothing is reassigned.';
  const names = joinNames(covers.map((c) => firstName(c)));
  return `${names} ${covers.length === 1 ? 'is' : 'are'} ${noConfluence ? 'named in each issue comment' : 'mentioned once at the top of the page'}. Issue comments name the cover in plain text, so nobody gets a notification per issue.`;
}

function uniqCovers(items: WorkItem[]): Person[] {
  const m = new Map<string, Person>();
  for (const i of items) if (i.cover) m.set(i.cover.accountId, i.cover);
  return [...m.values()];
}

function buildPlan(h: Handover): { icon: JSX.Element; text: string }[] {
  const inc = h.items.filter((i) => i.include);
  const issues = inc.filter((i) => i.kind === 'issue');
  const pages = inc.filter((i) => i.kind === 'page' && i.mode === 'comment');
  const out: { icon: JSX.Element; text: string }[] = [];
  if (issues.length) out.push({ icon: <Icon.comment />, text: `Comment on ${plural(issues.length, 'issue')}` });
  const byCover = (mode: string) => {
    const m = new Map<string, { p: Person; n: number }>();
    for (const i of issues.filter((x) => x.mode === mode && x.cover)) {
      const e = m.get(i.cover!.accountId) ?? { p: i.cover!, n: 0 };
      e.n += 1;
      m.set(i.cover!.accountId, e);
    }
    return [...m.values()].sort((a, b) => b.n - a.n);
  };
  for (const { p, n } of byCover('assign')) out.push({ icon: <Icon.person />, text: `Assign ${plural(n, 'issue')} to ${firstName(p)}` });
  for (const { p, n } of byCover('watch')) out.push({ icon: <Icon.eye />, text: `Add ${firstName(p)} as watcher on ${plural(n, 'issue')}` });
  if (pages.length) out.push({ icon: <Icon.comment />, text: `Comment on ${plural(pages.length, 'page')}` });
  return out;
}

