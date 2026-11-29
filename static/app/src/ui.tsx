import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { CoverCandidate, Person, RiskLevel, StateOfPlay } from '../../../src/core/types';
import { api, readableError } from './api';
import { initials } from './format';

// ---------- icons (inline, 16px, currentColor) ----------
const P = { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true } as const;
export const Icon = {
  check: () => (<svg {...P}><path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>),
  x: () => (<svg {...P}><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>),
  warn: () => (<svg {...P}><path d="M8 1.8l6.6 11.6H1.4L8 1.8z" fill="currentColor" /><path d="M8 6v3.4M8 11.3v.2" stroke="var(--ds-surface,#fff)" strokeWidth="1.6" strokeLinecap="round" /></svg>),
  info: () => (<svg {...P}><circle cx="8" cy="8" r="6.6" fill="currentColor" /><path d="M8 7.2v4M8 4.8v.2" stroke="var(--ds-surface,#fff)" strokeWidth="1.6" strokeLinecap="round" /></svg>),
  chevron: () => (<svg {...P} width={12} height={12}><path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>),
  arrow: () => (<svg {...P} width={20} height={20} viewBox="0 0 20 20"><path d="M3 10h13M11 5l5 5-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>),
  doc: () => (<svg {...P} width={18} height={18} viewBox="0 0 18 18"><path d="M4 1.8h6.5L14 5.3V16H4z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /><path d="M6.5 9h5M6.5 12h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>),
  comment: () => (<svg {...P}><path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>),
  person: () => (<svg {...P}><circle cx="8" cy="5.5" r="2.6" stroke="currentColor" strokeWidth="1.4" /><path d="M2.8 14c.6-2.7 2.7-4.2 5.2-4.2s4.6 1.5 5.2 4.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>),
  eye: () => (<svg {...P}><path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" stroke="currentColor" strokeWidth="1.4" /><circle cx="8" cy="8" r="2" fill="currentColor" /></svg>),
  mail: () => (<svg {...P}><rect x="2" y="3.5" width="12" height="9" rx="1.5" stroke="currentColor" strokeWidth="1.4" /><path d="M2.5 4.5L8 9l5.5-4.5" stroke="currentColor" strokeWidth="1.4" /></svg>),
  back: () => (<svg {...P}><path d="M6 4L2.5 7.5 6 11M3 7.5h7a3.5 3.5 0 010 7H8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>),
  spark: () => (<svg {...P}><path d="M8 1.5l1.5 4.2L13.8 7 9.5 8.6 8 13l-1.5-4.4L2.2 7l4.3-1.3z" fill="currentColor" /></svg>),
  pencil: () => (<svg {...P} width={12} height={12}><path d="M10.5 2.5l3 3L6 13H3v-3z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>),
};

/** The Baton logo mark: a relay baton, angled, in baton orange. */
export function BatonMark({ size = 32 }: { size?: number }) {
  return (
    <svg className="baton-mark" width={size} height={size} viewBox="0 0 32 32" role="img" aria-label="Baton">
      <rect width="32" height="32" rx="8" fill="var(--baton)" />
      <g transform="rotate(-38 16 16)">
        <rect x="5" y="12.6" width="22" height="6.8" rx="3.4" fill="#2b1a00" />
        <rect x="9.2" y="12.6" width="2.2" height="6.8" fill="var(--baton)" opacity=".9" />
        <rect x="20.6" y="12.6" width="2.2" height="6.8" fill="var(--baton)" opacity=".9" />
      </g>
    </svg>
  );
}

export function Spinner({ size }: { size?: 'lg' }) {
  return <span className={`spinner ${size ?? ''}`} role="status" aria-label="Loading" />;
}

export function Button({
  kind = 'default', size, loading, children, ...rest
}: { kind?: 'default' | 'primary' | 'subtle' | 'link' | 'danger' | 'baton'; size?: 'sm' | 'lg'; loading?: boolean; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`btn ${kind} ${size ?? ''}`} {...rest} disabled={rest.disabled || loading} aria-busy={loading || undefined}>
      {loading && <Spinner />}
      {children}
    </button>
  );
}

export function Banner({ kind = 'error', children, onDismiss, action }: { kind?: 'error' | 'warning' | 'info' | 'success'; children: ReactNode; onDismiss?: () => void; action?: ReactNode }) {
  const I = kind === 'success' ? Icon.check : kind === 'info' ? Icon.info : Icon.warn;
  return (
    <div className={`banner ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <span className="banner-icon"><I /></span>
      <div className="banner-body">{children}</div>
      {action}
      {onDismiss && (
        <button type="button" className="btn subtle sm" onClick={onDismiss} aria-label="Dismiss">
          <Icon.x />
        </button>
      )}
    </div>
  );
}

const AV_COLORS = ['#1d7afc', '#8f7ee7', '#2898bd', '#22a06b', '#e56910', '#c9372c', '#6a9a23', '#cd519d'];
export function Avatar({ person, size = 24 }: { person?: Person | null; size?: number }) {
  const name = person?.displayName ?? '?';
  const real = person?.avatarUrl && /^https?:/.test(person.avatarUrl);
  const color = AV_COLORS[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % AV_COLORS.length];
  if (real) return <img className="avatar" src={person!.avatarUrl} alt="" width={size} height={size} style={{ width: size, height: size }} />;
  return (
    <span className="avatar" aria-hidden="true" style={{ width: size, height: size, background: color, fontSize: Math.max(9, Math.round(size * 0.4)) }}>
      {initials(name)}
    </span>
  );
}

export function RiskChip({ level }: { level: RiskLevel }) {
  return <span className={`chip risk ${level}`}>{level === 'high' ? 'High' : level === 'medium' ? 'Medium' : 'Low'}<span className="sr-only"> risk</span></span>;
}

export function SourceMarker({ source }: { source: StateOfPlay['source'] }) {
  if (source === 'rovo') return <span className="marker rovo"><Icon.spark /> Written by Rovo</span>;
  if (source === 'edited') return <span className="marker edited"><Icon.pencil /> Edited</span>;
  return <span className="marker">Template</span>;
}

export function StatusLozenge({ status, category }: { status?: string; category?: string }) {
  if (!status) return null;
  const cls = category === 'indeterminate' ? 'inprogress' : category === 'done' ? 'done' : '';
  return <span className={`lozenge ${cls}`}>{status}</span>;
}

// ---------- Segmented control (radiogroup) ----------
export function Segmented<T extends string>({ label, value, options, onChange, size, disabled }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; size?: 'sm'; disabled?: boolean }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const idx = options.findIndex((o) => o.value === value);
  const onKey = (e: React.KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const d = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
    const n = (idx + d + options.length) % options.length;
    onChange(options[n]!.value);
    refs.current[n]?.focus();
  };
  return (
    <div className={`segmented ${size ?? ''}`} role="radiogroup" aria-label={label} onKeyDown={onKey}>
      {options.map((o, i) => (
        <button
          key={o.value}
          ref={(el) => (refs.current[i] = el)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          tabIndex={o.value === value ? 0 : -1}
          disabled={disabled}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} className="toggle" onClick={() => onChange(!checked)} disabled={disabled}>
      <span className="track" />
      {label}
    </button>
  );
}

// ---------- Modal ----------
export function Modal({ title, onClose, children, footer, wide, icon }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean; icon?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>('[data-autofocus], button, select, input, textarea, a[href]');
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && ref.current) {
        const f = [...ref.current.querySelectorAll<HTMLElement>('button:not([disabled]), select, input, textarea, a[href], [tabindex="0"]')];
        if (!f.length) return;
        const a = f[0]!, z = f[f.length - 1]!;
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="blanket" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref}>
        <div className="modal-head">
          {icon}
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="btn subtle sm" onClick={onClose} aria-label="Close"><Icon.x /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

// ---------- People search (default cover, "someone else") ----------
export function useUserSearch(query: string, enabled = true) {
  const [results, setResults] = useState<Person[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (!enabled) return;
    setLoading(true);
    let live = true;
    const t = setTimeout(async () => {
      setLoading(true);
      setError(undefined);
      try {
        const r = await api.searchUsers(query);
        if (live) setResults(r);
      } catch (e) {
        if (live) setError(readableError(e));
      } finally {
        if (live) setLoading(false);
      }
    }, 220);
    return () => { live = false; clearTimeout(t); };
  }, [query, enabled]);
  return { results, loading, error };
}

/** Shown wherever the people search finds nobody besides you. */
export const ALONE = 'Nobody else on this site yet: you can still hand over and record the state of play; pick covers later.';

export function UserSearch({ id, value, onChange, placeholder }: { id: string; value?: Person; onChange: (p?: Person) => void; placeholder?: string }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const { results, loading, error } = useUserSearch(q, open);
  const wrap = useRef<HTMLDivElement>(null);
  useOutside(wrap, () => setOpen(false));
  if (value && !open) {
    return (
      <div className="row" style={{ alignItems: 'center', gap: 8 }}>
        <span className="picker-btn" style={{ cursor: 'default' }}>
          <Avatar person={value} size={24} /> <span className="who">{value.displayName}</span>
        </span>
        <Button kind="subtle" size="sm" onClick={() => { onChange(undefined); setOpen(true); }} aria-label={`Change default cover, currently ${value.displayName}`}>Change</Button>
      </div>
    );
  }
  return (
    <div className="picker" ref={wrap}>
      <input
        id={id}
        className="input"
        placeholder={placeholder ?? 'Search people'}
        value={q}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        onFocus={() => setOpen(true)}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      />
      {open && (
        <div className="popover" id={`${id}-list`} role="listbox" style={{ width: '100%' }}>
          {loading && <div className="opt"><Spinner /> <span className="muted">Searching</span></div>}
          {error && <div className="opt r">{error}</div>}
          {!loading && !error && results.length === 0 && (q.trim() ? <div className="opt r">No one matches “{q}”.</div> : <div className="opt r">{ALONE}</div>)}
          {!loading && results.map((p) => (
            <button type="button" key={p.accountId} className="opt" role="option" aria-selected={false} onClick={() => { onChange(p); setOpen(false); setQ(''); }}>
              <Avatar person={p} size={24} /> <span className="n">{p.displayName}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function useOutside(ref: React.RefObject<HTMLElement>, fn: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) fn(); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [ref, fn]);
}

// ---------- Cover picker for an item ----------
export function CoverPicker({ value, candidates, onChange, disabled, itemLabel }: { value?: Person; candidates: CoverCandidate[]; onChange: (p: Person) => void; disabled?: boolean; itemLabel: string }) {
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState('');
  const { results, loading } = useUserSearch(q, searching);
  const wrap = useRef<HTMLDivElement>(null);
  const close = () => { setOpen(false); setSearching(false); setQ(''); };
  useOutside(wrap, close);
  const current = candidates.find((c) => c.person.accountId === value?.accountId);
  const why = current?.reasons[0] ?? (value ? 'Picked by you' : 'No cover: stays with you');
  return (
    <div className="picker" ref={wrap} onKeyDown={(e) => { if (e.key === 'Escape') { close(); } }}>
      <button type="button" className="picker-btn" onClick={() => setOpen(!open)} disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-label={`Cover for ${itemLabel}: ${value?.displayName ?? 'none chosen'}. ${why}. Change cover`}>
        <Avatar person={value} size={24} />
        <span style={{ display: 'grid', minWidth: 0 }}>
          <span className="who">{value?.displayName ?? 'Pick a cover'}</span>
          <span className="why">{why}</span>
        </span>
        <span className="chev"><Icon.chevron /></span>
      </button>
      {open && (
        <div className="popover" role="listbox" aria-label="Suggested covers">
          {candidates.map((c) => (
            <button type="button" key={c.person.accountId} className="opt" role="option" aria-selected={c.person.accountId === value?.accountId} autoFocus={c.person.accountId === value?.accountId} onClick={() => { onChange(c.person); close(); }}>
              <Avatar person={c.person} size={28} />
              <span>
                <span className="n">{c.person.displayName}</span>
                <span className="r" style={{ display: 'block' }}>{c.reasons.join(' · ')}</span>
              </span>
            </button>
          ))}
          <div className="divider" />
          {!searching ? (
            <button type="button" className="opt" onClick={() => setSearching(true)}><span className="r" style={{ paddingLeft: 4 }}>Search people…</span></button>
          ) : (
            <div className="search">
              <label className="sr-only" htmlFor="cover-search">Search people</label>
              <input id="cover-search" className="input" autoFocus placeholder="Search people" value={q} onChange={(e) => setQ(e.target.value)} />
              {loading ? <div className="opt"><Spinner /></div> : results.slice(0, 5).map((p) => (
                <button type="button" key={p.accountId} className="opt" role="option" aria-selected={false} onClick={() => { onChange(p); close(); }}>
                  <Avatar person={p} size={24} /> <span className="n">{p.displayName}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** The quiet line that stands in for a Rovo button when Rovo is off: reads as a choice, not a gap. */
export function RovoNote({ children }: { children: ReactNode }) {
  return <span className="note-inline rovo-note" role="note">{children}</span>;
}

/** Whole seconds since `active` became true; 0 while inactive. */
export function useElapsed(active: boolean): number {
  const [s, setS] = useState(0);
  useEffect(() => {
    if (!active) { setS(0); return; }
    const start = Date.now();
    const t = setInterval(() => setS(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(t);
  }, [active]);
  return s;
}

export function Toast({ children, onDone }: { children: ReactNode; onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, 3500); return () => clearTimeout(t); }, [onDone]);
  return <div className="toast" role="status">{children}</div>;
}
