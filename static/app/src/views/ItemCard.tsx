import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { IssueMode, ItemPatch, PageMode, Person, StateOfPlay, WorkItem } from '../../../../src/core/types';
import { fmtDate } from '../format';
import { CoverPicker, RiskChip, Segmented, SourceMarker, StatusLozenge, Toggle } from '../ui';

const HOT = new Set(['waiting_on_you', 'overdue', 'due_while_away', 'approval_pending', 'blocking_others']);

export function ItemCard({ item, today, ownerId, flash, alone, onPatch, readOnly }: { item: WorkItem; today: string; ownerId?: string; flash?: boolean; alone?: boolean; onPatch: (p: ItemPatch) => void; readOnly?: boolean }) {
  const label = item.key ? `${item.key} ${item.title}` : item.title;
  const f = item.facts;
  const facts: string[] = [];
  if (item.kind === 'page') {
    facts.push(`Confluence page${f.spaceKey ? ` in ${f.spaceKey}` : ''}`);
    if (f.openTasks?.length) facts.push(`${f.openTasks.length} open task${f.openTasks.length > 1 ? 's' : ''}`);
  } else {
    if (f.issueType) facts.push(f.issueType);
    if (f.priority) facts.push(`${f.priority} priority`);
    if (f.dueDate) facts.push(`Due ${fmtDate(f.dueDate, today)}`);
  }
  const visibleSignals = item.signals.filter((s) => s.type !== 'in_progress' || item.signals.length < 3);

  return (
    <article className={`item ${item.risk.level} ${item.include ? '' : 'excluded'} ${flash ? 'flash' : ''}`} aria-label={label}>
      <div className="item-head">
        <RiskChip level={item.risk.level} />
        <div className="item-title">
          <div>
            {item.key && <span className="key">{item.key}</span>}
            <a className="name" href={item.url} target="_blank" rel="noreferrer">{item.title}</a>
          </div>
          <div className="facts">
            <StatusLozenge status={f.status} category={f.statusCategory} />
            {facts.map((x, i) => (
              <span key={i}>{i > 0 || f.status ? <span className="sep" aria-hidden="true" /> : null} {x}</span>
            ))}
          </div>
        </div>
        {!readOnly && <Toggle label={item.include ? 'Included' : 'Left out'} checked={item.include} onChange={(v) => onPatch({ id: item.id, include: v })} />}
      </div>

      {visibleSignals.length > 0 && (
        <div className="signals" aria-label="Why it matters">
          {visibleSignals.map((s, i) => (
            <span key={i} className={`signal ${HOT.has(s.type) ? 'hot' : ''}`}>
              <span className="pip" aria-hidden="true" />
              {s.reason}
            </span>
          ))}
        </div>
      )}

      <StateOfPlayEditor item={item} readOnly={readOnly || !item.include} onSave={(sop) => onPatch({ id: item.id, stateOfPlay: sop })} />

      {!readOnly && alone && !item.cover && (
        <div className="item-foot"><span className="muted small">No one else on this site to cover it</span></div>
      )}

      {!readOnly && !(alone && !item.cover) && (
        <div className="item-foot">
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <span className="foot-label">Cover</span>
            <CoverPicker
              itemLabel={label}
              value={item.cover}
              candidates={item.candidates}
              disabled={!item.include}
              onChange={(p: Person) => onPatch({ id: item.id, cover: p, ...(!item.cover && item.mode === 'none' ? { mode: coverMode(item, p, ownerId) } : {}) })}
            />
          </div>
          <span className="spacer" />
          {item.kind === 'page' ? (
            <Segmented<PageMode>
              size="sm"
              label={`What to do with ${label}`}
              value={item.mode as PageMode}
              disabled={!item.include}
              options={[{ value: 'comment', label: 'Comment' }, { value: 'none', label: 'Leave' }]}
              onChange={(v) => onPatch({ id: item.id, mode: v })}
            />
          ) : (
            <Segmented<IssueMode>
              size="sm"
              label={`What to do with ${label}`}
              value={item.mode as IssueMode}
              disabled={!item.include}
              options={[{ value: 'assign', label: 'Assign' }, { value: 'watch', label: 'Watch' }, { value: 'none', label: 'Leave' }]}
              onChange={(v) => onPatch({ id: item.id, mode: v })}
            />
          )}
        </div>
      )}
    </article>
  );
}

type Lines = Pick<StateOfPlay, 'stands' | 'waitingOn' | 'next'>;
const FIELDS: { k: keyof Lines; label: string }[] = [
  { k: 'stands', label: 'Where it stands' },
  { k: 'waitingOn', label: 'Waiting on' },
  { k: 'next', label: 'Next step' },
];

function StateOfPlayEditor({ item, readOnly, onSave }: { item: WorkItem; readOnly?: boolean; onSave: (l: Partial<Lines>) => void }) {
  const sop = item.stateOfPlay;
  return (
    <div className="sop">
      <div className="sop-head">
        <span className="eyebrow">State of play</span>
        <SourceMarker source={sop.source} />
      </div>
      {FIELDS.map(({ k, label }) => (
        <Line key={k} id={`${item.id}-${k}`} label={label} value={sop[k]} readOnly={readOnly} onSave={(v) => onSave({ [k]: v })} />
      ))}
    </div>
  );
}

function Line({ id, label, value, readOnly, onSave }: { id: string; label: string; value: string; readOnly?: boolean; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const cancel = useRef(false);
  useEffect(() => { if (!focused) setDraft(value); }, [value, focused]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [draft]);
  return (
    <>
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        ref={ref}
        rows={1}
        value={draft}
        readOnly={readOnly}
        maxLength={280}
        onFocus={() => setFocused(true)}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); (e.target as HTMLTextAreaElement).blur(); }
          if (e.key === 'Escape') { cancel.current = true; (e.target as HTMLTextAreaElement).blur(); }
        }}
        onBlur={() => {
          setFocused(false);
          const v = draft.trim();
          const cancelled = cancel.current;
          cancel.current = false;
          if (!cancelled && v && v !== value) onSave(v);
          else setDraft(value);
        }}
      />
    </>
  );
}

/** The first cover on an item that had none turns "Baton only records it" into the usual action (core: modeForCover). */
function coverMode(item: WorkItem, cover: Person, ownerId?: string): IssueMode | PageMode {
  if (item.kind === 'page') return 'comment';
  if (item.facts.assignee && item.facts.assignee.accountId !== ownerId) return item.facts.assignee.accountId === cover.accountId ? 'none' : 'watch';
  return 'assign';
}
