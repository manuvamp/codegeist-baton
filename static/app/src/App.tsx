import { useCallback, useEffect, useRef, useState } from 'react';
import type { Handover } from '../../../src/core/types';
import { api, getPlacement, IS_MOCK, MOCK_PARAMS, readableError, type AppContext, type Placement } from './api';
import { DemoProjectProvider } from './demoProject';
import { Banner, BatonMark, Button, Spinner } from './ui';
import { CoveringTab } from './views/Covering';
import { DemoPanel } from './views/DemoData';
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
  return <DemoProjectProvider><GlobalPage /></DemoProjectProvider>;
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
        <p className="tagline">Hand over your work, not just your tickets.</p>
        <span className="spacer" />
        <Button kind="default" size="sm" onClick={() => setDemoOpen((o) => !o)} aria-expanded={demoOpen} aria-controls="demo-panel">Demo data</Button>
      </header>
      {demoOpen && <div id="demo-panel"><DemoPanel onClose={() => setDemoOpen(false)} onDone={load} /></div>}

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
        {ctx && tab === 'handover' && <HandOverTab ctx={ctx} onChanged={onHandover} onDemoDone={load} />}
        {ctx && tab === 'covering' && <CoveringTab ctx={ctx} onDemo={() => setDemoOpen(true)} />}
        {ctx && tab === 'welcome' && <WelcomeBackTab ctx={ctx} onReturned={onHandover} />}
      </main>
      {IS_MOCK && <div className="muted small" style={{ marginTop: 48, textAlign: 'center' }}>Mock data · not connected to Jira</div>}
    </div>
  );
}
