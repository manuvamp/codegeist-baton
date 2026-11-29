import { useState } from 'react';
import type { Handover } from '../../../../src/core/types';
import { api, readableError, type SimulateResult } from '../api';
import { Banner, Button } from '../ui';

export const DEMO_LABEL = 'baton-demo';

/** True when the handover hands over at least one Baton demo issue (label baton-demo). */
export function hasDemoIssues(h?: Handover): boolean {
  return !!h?.items.some((i) => i.kind === 'issue' && i.include && (i.facts.labels ?? []).includes(DEMO_LABEL));
}

/**
 * Demo only: makes the changes a cover and teammates would make while the owner is away
 * (comments, one issue closed, one handed back), so acts 2 and 3 can be seen without waiting.
 */
export function SimulateDemo({ h, onDone }: { h?: Handover; onDone?: (r: SimulateResult) => void }) {
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<SimulateResult>();
  const [error, setError] = useState<string>();
  if (!h || h.status !== 'active' || !hasDemoIssues(h)) return null;
  const run = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const r = await api.simulateWhileAway(h.id);
      setRes(r);
      onDone?.(r);
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="demo-sim" style={{ margin: '20px 0 8px', padding: 12, border: '1px dashed var(--ds-border, #ccc)', borderRadius: 6 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <span className="small muted" style={{ flex: 1, minWidth: 220 }}>
          <b>Demo only.</b> Make the changes teammates would make while you are away: a decision, a question to you, one issue closed and, when a cover has your work, one handed back. Comments are marked “Demo:”.
        </span>
        <Button kind="subtle" size="sm" onClick={run} loading={busy}>{busy ? 'Simulating…' : 'Simulate the time away (demo)'}</Button>
      </div>
      {res && (
        <div style={{ marginTop: 8 }}>
          <Banner kind={res.failed ? 'warning' : 'info'} onDismiss={() => setRes(undefined)}>
            {res.message}
            {res.failed > 0 && <ul className="small" style={{ margin: '4px 0 0' }}>{res.steps.filter((s) => !s.ok && !s.skipped).map((s, i) => <li key={i}>{s.step}{s.key ? ` (${s.key})` : ''}: {s.error}</li>)}</ul>}
          </Banner>
        </div>
      )}
      {error && <div style={{ marginTop: 8 }}><Banner onDismiss={() => setError(undefined)}>{error}</Banner></div>}
    </div>
  );
}
