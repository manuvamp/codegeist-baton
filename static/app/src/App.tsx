import { useCallback, useEffect, useRef, useState } from 'react';
import type { Handover } from '../../../src/core/types';
import { api, getPlacement, IS_MOCK, MOCK_PARAMS, readableError, type AppContext, type Placement, type Project } from './api';
import { Banner, BatonMark, Button, Icon, Spinner, useOutside } from './ui';
import { CoveringTab } from './views/Covering';
import { HandOverTab } from './views/HandOver';
import { IssuePanel } from './views/IssuePanel';
import { WelcomeBackTab } from './views/WelcomeBack';

type Tab = 'handover' | 'covering' | 'welcome';
const TABS: { id: Tab; label: string }[] = [
  { id: 'handover', label: 'Hand over' },
  { id: 'covering', label: 'Covering' },
  { id: 'welcome', label: 'Welcome back' },
];

export function App() {
  const [placement, setPlacement] = useState<Placement>();
  useEffect(() => { void getPlacement().then(setPlacement); }, []);
  if (!placement) return null;
  if (placement.view === 'panel') return <IssuePanel issueKey={placement.issueKey} />;
  return <GlobalPage />;
}

function GlobalPage() {
  const [ctx, setCtx] = useState<AppContext>();
  const [error, setError] = useState<string>();
  const initialTab = (MOCK_PARAMS.get('tab') as Tab | null) ?? 'handover';
  const [tab, setTab] = useState<Tab>(TABS.some((t) => t.id === initialTab) ? initialTab : 'handover');
  const [demoOpen, setDemoOpen] = useState(false);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const load = useCallback(async () => {
    setError(undefined);
    try {
      setCtx(await api.getContext());
    } catch (e) {
      setError(readableError(e));
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const onHandover = useCallback((h: Handover | undefined) => {
    setCtx((c) => c && ({
      ...c,
      draft: h?.status === 'draft' ? h : undefined,
      active: h?.status === 'active' ? h : undefined,
      returned: h?.status === 'returned' ? h : c.returned,
    }));
  }, []);

  const onTabKey = (e: React.KeyboardEvent) => {
    const i = TABS.findIndex((t) => t.id === tab);
    let n = i;
    if (e.key === 'ArrowRight') n = (i + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') n = (i - 1 + TABS.length) % TABS.length;
    else return;
    e.preventDefault();
    setTab(TABS[n]!.id);
    tabRefs.current[TABS[n]!.id]?.focus();
  };

  return (
    <div className="shell">
      <header className="masthead">
        <BatonMark size={32} />
        <div>
          <h1>Baton</h1>
        </div>
        <p className="tagline" style={{ marginLeft: 8 }}>Hand over your work, not just your tickets.</p>
        <span className="spacer" />
        <div style={{ position: 'relative' }}>
          <Button kind="subtle" size="sm" onClick={() => setDemoOpen(!demoOpen)} aria-expanded={demoOpen}>Demo data</Button>
          {demoOpen && <DemoData onClose={() => setDemoOpen(false)} onDone={load} />}
        </div>
      </header>

      <div className="tabs" role="tablist" aria-label="Baton" onKeyDown={onTabKey}>
        {TABS.map((t) => (
          <button
            key={t.id}
            ref={(el) => (tabRefs.current[t.id] = el)}
            id={`tab-${t.id}`}
            className="tab"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
          >
            {t.label}
            {t.id === 'covering' && ctx && ctx.covering.length > 0 && <span className="dot" aria-label={`${ctx.covering.length} handover`} />}
            {t.id === 'welcome' && ctx?.active && <span className="dot" aria-label="Handover active" />}
          </button>
        ))}
      </div>

      <main id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {error && <Banner action={<Button onClick={load}>Try again</Button>}>{error}</Banner>}
        {!ctx && !error && <div className="center"><Spinner size="lg" /> Loading Baton…</div>}
        {ctx && tab === 'handover' && <HandOverTab ctx={ctx} onChanged={onHandover} />}
        {ctx && tab === 'covering' && <CoveringTab ctx={ctx} onDemo={() => setDemoOpen(true)} />}
        {ctx && tab === 'welcome' && <WelcomeBackTab ctx={ctx} onReturned={onHandover} />}
      </main>
      {IS_MOCK && <div className="muted small" style={{ marginTop: 48, textAlign: 'center' }}>Mock data · not connected to Jira</div>}
    </div>
  );
}

function DemoData({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [projects, setProjects] = useState<Project[]>();
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState<'load' | 'remove'>();
  const [msg, setMsg] = useState<{ kind: 'success' | 'error'; text: string }>();
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, onClose);
  useEffect(() => {
    api.listProjects()
      .then((p) => { setProjects(p); if (p[0]) setKey(p[0].key); })
      .catch((e) => setMsg({ kind: 'error', text: readableError(e) }));
  }, []);
  const run = async (what: 'load' | 'remove') => {
    setBusy(what);
    setMsg(undefined);
    try {
      if (what === 'load') {
        const r = await api.loadDemoData(key);
        setMsg({ kind: 'success', text: `Created ${r.created.length} demo items in ${key}. Gather your work to see them.` });
      } else {
        const r = await api.removeDemoData();
        setMsg({ kind: 'success', text: `Removed ${r.removed} demo items.` });
      }
      onDone();
    } catch (e) {
      setMsg({ kind: 'error', text: readableError(e) });
    } finally {
      setBusy(undefined);
    }
  };
  return (
    <div className="demo-pop" ref={ref} role="dialog" aria-label="Demo data" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div>
        <div style={{ fontWeight: 600 }}>Demo data</div>
        <div className="muted small">Creates 8 issues labelled baton-demo and one page, assigned to you. Demo comments start with “Demo:”, so nothing pretends to be a real colleague.</div>
      </div>
      <div className="field">
        <label htmlFor="demo-project">Project</label>
        {projects ? (
          <select id="demo-project" className="select" value={key} onChange={(e) => setKey(e.target.value)}>
            {projects.map((p) => <option key={p.key} value={p.key}>{p.name} ({p.key})</option>)}
          </select>
        ) : !msg ? <div className="muted small"><Spinner /> Loading projects…</div> : null}
      </div>
      {msg && <div className={`banner ${msg.kind}`} style={{ margin: 0 }} role="status"><span className="banner-icon">{msg.kind === 'success' ? <Icon.check /> : <Icon.warn />}</span><div className="banner-body small">{msg.text}</div></div>}
      <div style={{ display: 'flex', gap: 8 }}>
        <Button kind="primary" onClick={() => run('load')} loading={busy === 'load'} disabled={!key || !!busy}>Load</Button>
        <Button onClick={() => run('remove')} loading={busy === 'remove'} disabled={!!busy}>Remove</Button>
      </div>
    </div>
  );
}
