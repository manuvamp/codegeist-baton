import { useEffect, useRef, useState } from 'react';
import { pickDefaultProject } from '../../../../src/core/projects';
import { api, readableError, type Project } from '../api';
import { useDemoProject } from '../demoProject';
import { Button, Icon, Spinner, useElapsed } from '../ui';

type Msg = { kind: 'success' | 'error' | 'info'; text: string };

const ISSUE_KEY = /^[A-Z][A-Z0-9_]*-\d+$/;

/** "SHOP-201..SHOP-208" from the keys the resolver returned (the page entry is not an issue key). */
export function keyRange(created: string[]): string {
  const keys = created.filter((k) => ISSUE_KEY.test(k));
  if (!keys.length) return '';
  return keys.length === 1 ? keys[0]! : `${keys[0]}..${keys[keys.length - 1]}`;
}

/** Project list + Load/Remove, shared by the header panel and the Hand over callout. */
function useDemo(onDone: () => void) {
  const [projects, setProjects] = useState<Project[]>();
  const { key, setKey } = useDemoProject(); // app-level: survives tab switches, shared by the panel and the callout
  const [busy, setBusy] = useState<'load' | 'remove'>();
  const [msg, setMsg] = useState<Msg>();
  const [loaded, setLoaded] = useState<string>();
  const [hasConfluence, setHasConfluence] = useState(false); // Confluence answers and has a space: the demo set includes a page
  useEffect(() => { api.listSpaces().then((s) => setHasConfluence(s.length > 0)).catch(() => setHasConfluence(false)); }, []);
  useEffect(() => {
    api.listProjects()
      .then((p) => {
        setProjects(p);
        // Keep the user's choice while it is still a project they can use; otherwise the default.
        if (!p.some((x) => x.key === key)) { const pick = pickDefaultProject(p); if (pick) setKey(pick.key); }
      })
      .catch((e) => setMsg({ kind: 'error', text: readableError(e) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const run = async (what: 'load' | 'remove') => {
    setBusy(what);
    setMsg(undefined);
    try {
      if (what === 'load') {
        const r = await api.loadDemoData(key);
        const range = keyRange(r.created);
        setLoaded(range || `${r.created.length} items`);
        setMsg({ kind: 'success', text: `Created ${r.created.length} demo items in ${key}. Gather your work to see them.` });
      } else {
        const r = await api.removeDemoData();
        setLoaded(undefined);
        setMsg({ kind: 'success', text: `Removed ${r.removed} demo items.` });
      }
      onDone();
    } catch (e) {
      const text = readableError(e);
      if (what === 'load' && /already loaded/i.test(text)) {
        setMsg({ kind: 'info', text: 'Demo data is already loaded on this site. Fill in the form below and press Gather my work. To start again, remove it from the Demo data control at the top right.' });
      } else setMsg({ kind: 'error', text });
    } finally {
      setBusy(undefined);
    }
  };
  const seconds = useElapsed(!!busy);
  return { projects, key, setKey, busy, msg, loaded, run, seconds, hasConfluence };
}

/** What the wait is, how long it usually takes, and how long it has been. */
function Progress({ d }: { d: ReturnType<typeof useDemo> }) {
  if (!d.busy) return null;
  const text = d.busy === 'load' ? 'Creating 8 issues… this takes about 30 seconds' : 'Removing the demo items… this takes about 15 seconds';
  return <div className="demo-progress" role="status"><Spinner /> <span>{text}{d.seconds >= 3 ? ` (${d.seconds} s so far)` : ''}</span></div>;
}

function Message({ msg }: { msg: Msg }) {
  const icon = msg.kind === 'success' ? <Icon.check /> : msg.kind === 'info' ? <Icon.info /> : <Icon.warn />;
  return (
    <div className={`banner ${msg.kind}`} style={{ margin: 0 }} role={msg.kind === 'error' ? 'alert' : 'status'}>
      <span className="banner-icon">{icon}</span>
      <div className="banner-body small">{msg.text}</div>
    </div>
  );
}

function ProjectSelect({ id, d }: { id: string; d: ReturnType<typeof useDemo> }) {
  return d.projects ? (
    d.projects.length ? (
      <select id={id} className="select" value={d.key} onChange={(e) => d.setKey(e.target.value)} disabled={!!d.busy}>
        {d.projects.map((p) => <option key={p.key} value={p.key}>{p.name} ({p.key})</option>)}
      </select>
    ) : <div className="muted small">No project where you can create issues.</div>
  ) : !d.msg ? <div className="muted small"><Spinner /> Loading projects…</div> : null;
}

/** Header control: an in-flow panel under the masthead (no popover, no outside-click handler). */
export function DemoPanel({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const d = useDemo(onDone);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.scrollIntoView?.({ block: 'nearest' }); }, []);
  return (
    <section className="demo-panel" ref={ref} aria-label="Demo data" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div className="demo-panel-head">
        <div>
          <div style={{ fontWeight: 600 }}>Demo data</div>
          <div className="muted small">Creates 8 issues labelled baton-demo{d.hasConfluence ? ' and one page' : ''}, assigned to you. Demo comments start with “Demo:”, so nothing pretends to be a real colleague.</div>
        </div>
        <Button kind="subtle" size="sm" onClick={onClose} aria-label="Close demo data"><Icon.x /></Button>
      </div>
      <div className="demo-panel-row">
        <div className="field">
          <label htmlFor="demo-project">Project</label>
          <ProjectSelect id="demo-project" d={d} />
        </div>
        <Button kind="primary" onClick={() => d.run('load')} loading={d.busy === 'load'} disabled={!d.key || !!d.busy}>Load</Button>
        <Button onClick={() => d.run('remove')} loading={d.busy === 'remove'} disabled={!!d.busy}>Remove</Button>
      </div>
      <Progress d={d} />
      {d.msg && <Message msg={d.msg} />}
    </section>
  );
}

/** Hand over tab callout for a user with no draft and no active handover. */
export function DemoCallout({ onDone }: { onDone: () => void }) {
  const d = useDemo(onDone);
  return (
    <section className="demo-callout" aria-label="Demo data">
      <p style={{ margin: '0 0 12px' }}><b>Trying Baton on a test site?</b> Load demo data first: 8 sample issues assigned to you, so there is something to hand over.</p>
      <div className="demo-panel-row">
        <div className="field">
          <label htmlFor="callout-project">Project</label>
          <ProjectSelect id="callout-project" d={d} />
        </div>
        <Button kind="primary" onClick={() => d.run('load')} loading={d.busy === 'load'} disabled={!d.key || !!d.busy}>Load demo data</Button>
      </div>
      <Progress d={d} />
      {d.loaded && (
        <div style={{ marginTop: 12 }}>
          <Message msg={{ kind: 'success', text: `Demo data loaded: ${d.loaded}. Now fill in the form below and press Gather my work.` }} />
        </div>
      )}
      {d.msg && d.msg.kind !== 'success' && <div style={{ marginTop: 12 }}><Message msg={d.msg} /></div>}
    </section>
  );
}
