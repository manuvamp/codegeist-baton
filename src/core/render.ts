// Rendering: dates, the Confluence handover page (storage format) and Baton's comments. Pure.
import { bullets, doc, link, p, strong, t, type AdfDoc } from './adf';
import { formatDate, formatRange } from './dates';
import type { AdfNode } from './raw';
import type { Handover, ISODate, Person, RiskLevel, Signal, StateOfPlay, WorkItem } from './types';

// Date helpers live in dates.ts; re-exported so existing imports keep working.
export { formatDate, formatRange } from './dates';

function parseUTC(d: ISODate): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  const date = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : new Date(d);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * First word of a display name. Only for people who exist: callers handle a missing cover or actor
 * themselves. A generic demo actor ("a colleague (demo)") keeps its whole name, so it never shrinks to "a".
 */
export function firstName(p?: Person | null): string {
  const n = p?.displayName?.trim();
  if (!n) return 'A teammate';
  const first = n.split(/\s+/)[0]!;
  if (/^(a|an|the)$/i.test(first) && /\(demo\)$/.test(n)) return n.charAt(0).toUpperCase() + n.slice(1);
  return first;
}

/** Reference "today" for outputs that take no date: the day the handover was passed (or created). */
const refDay = (h: Handover): ISODate => (h.passedAt ?? h.createdAt ?? h.start).slice(0, 10);

export function handoverPageTitle(h: Handover): string {
  return `Handover: ${h.owner.displayName}, ${formatRange(h.start, h.end, refDay(h))}`;
}

export function addDays(d: ISODate, n: number): ISODate {
  const date = parseUTC(d.slice(0, 10)) ?? new Date(0);
  return new Date(date.getTime() + n * 86_400_000).toISOString().slice(0, 10);
}

/** Items a cover actually gets: included issues and pages (approvals cannot be handed over). */
const handedItems = (h: Handover, coverId?: string): WorkItem[] =>
  h.items.filter((i) => i.include && i.kind !== 'approval' && (!coverId || i.cover?.accountId === coverId));

export function needsYouThisWeek(item: WorkItem, h: Handover): boolean {
  if (item.risk.level === 'high') return true;
  if (item.signals.some((s) => s.type === 'waiting_on_you')) return true;
  const due = item.facts.dueDate?.slice(0, 10);
  return !!due && due <= addDays(h.start, 7);
}

const things = (n: number): string => `${n} ${n === 1 ? 'thing' : 'things'}`;

/** The briefing when nobody was chosen as cover: the work stays with the owner and Baton only records it. */
export function noCoverBriefing(h: Handover, n: number): string {
  const owner = firstName(h.owner);
  return `${owner} is handing over ${things(n)}. No cover was chosen: everything stays with ${owner}, and Baton only records it.`;
}

/** "You are covering 6 things for Manu until Jan 4. 2 need you this week." */
export function briefingLine(h: Handover, today: ISODate, coverId?: string): string {
  const items = handedItems(h, coverId);
  const k = items.filter((i) => needsYouThisWeek(i, h)).length;
  const owner = firstName(h.owner);
  if (!coverId && !h.defaultCover && !items.some((i) => i.cover)) return noCoverBriefing(h, items.length);
  const first =
    h.reason === 'leave' && h.end
      ? `You are covering ${things(items.length)} for ${owner} until ${formatDate(h.end, today)}.`
      : h.reason === 'leave'
        ? `You are covering ${things(items.length)} for ${owner} from ${formatDate(h.start, today)}.`
        : `You are taking over ${things(items.length)} from ${owner}.`;
  if (items.length === 0) return first;
  const second = k === 0 ? 'None need you this week.' : k === 1 ? '1 needs you this week.' : `${k} need you this week.`;
  return `${first} ${second}`;
}

// ---------- storage format ----------

/** XML-escape text and attribute values. */
export function esc(s: string | undefined | null): string {
  return String(s ?? '')
    // Characters XML 1.0 forbids would make Confluence reject the page.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const escMultiline = (s: string): string => s.split(/\r?\n/).map(esc).join('<br/>');

const RISK_COLOUR: Record<RiskLevel, string> = { high: 'Red', medium: 'Yellow', low: 'Grey' };
const RISK_TITLE: Record<RiskLevel, string> = { high: 'High', medium: 'Medium', low: 'Low' };

export function statusLozenge(colour: string, title: string): string {
  return (
    `<ac:structured-macro ac:name="status" ac:schema-version="1">` +
    `<ac:parameter ac:name="colour">${esc(colour)}</ac:parameter>` +
    `<ac:parameter ac:name="title">${esc(title)}</ac:parameter>` +
    `</ac:structured-macro>`
  );
}

const userLink = (p: Person): string => `<ac:link><ri:user ri:account-id="${esc(p.accountId)}" /></ac:link>`;
const a = (href: string, text: string): string => `<a href="${esc(href)}">${esc(text)}</a>`;

function itemLabel(i: WorkItem): string {
  return i.kind === 'page' || !i.key ? a(i.url, i.title) : `${a(i.url, i.key)} ${esc(i.title)}`;
}

function modeLabel(i: WorkItem): string {
  const c = i.cover ? firstName(i.cover) : undefined;
  switch (i.mode) {
    case 'assign':
      return c ? `Assigned to ${c}` : 'No cover chosen';
    case 'watch':
      return c ? `${c} is watching` : 'No cover chosen';
    case 'comment':
      return c ? `Page comment for ${c}` : 'No cover chosen';
    default:
      return c ? 'For reference only' : 'Stays with the owner';
  }
}

// ---------- the cover's point of view ----------
// Signal reasons and the template state of play are written to the owner ("asked you", "while you are away").
// The page and the comments are read by the cover, so they say the same thing about the owner in the third person.

/** One signal as the cover should read it. Built from the signal type and the item's facts; the original reason is the fallback. */
export function coverReason(s: Signal, i: WorkItem, h: Pick<Handover, 'owner' | 'end'>, today: ISODate): string {
  const owner = firstName(h.owner);
  const dateOf = (): string | undefined => {
    if (s.at) return formatDate(s.at, today);
    return /^Due (.+?)(?:,|$)/.exec(s.reason)?.[1]; // the date as already worded when the signal was made
  };
  switch (s.type) {
    case 'waiting_on_you': {
      const q = i.facts.lastQuestion;
      const by = q?.by.displayName ?? /^(.+) asked you something/.exec(s.reason)?.[1];
      const at = s.at ?? q?.at;
      const when = at ? formatDate(at, today) : /something on (.+)$/.exec(s.reason)?.[1];
      return by ? `${by} asked ${owner} something${when ? ` on ${when}` : ''}` : s.reason;
    }
    case 'due_while_away': {
      const d = dateOf();
      return d ? `Due ${d}, ${h.end ? 'during the handover' : `after ${owner} leaves`}` : s.reason;
    }
    case 'due_soon': {
      const d = dateOf();
      return d ? `Due ${d}, just before the handover` : s.reason;
    }
    case 'approval_pending':
      return `Waiting on ${owner}'s approval`;
    case 'page_open_comments': {
      const n = i.facts.openComments ?? Number(/^(\d+) open comment/.exec(s.reason)?.[1]);
      return Number.isFinite(n) && n > 0 ? `${n} open comment${n === 1 ? '' : 's'} on ${owner}'s page` : s.reason;
    }
    default:
      return s.reason;
  }
}

/** The three state-of-play lines with the owner-addressed parts reworded for the cover. */
export function coverStateOfPlay(i: WorkItem, h: Pick<Handover, 'owner' | 'end'>, today: ISODate): Pick<StateOfPlay, 'stands' | 'waitingOn' | 'next'> {
  const owner = firstName(h.owner);
  // The template embeds signal reasons word for word, so swap those for the cover's wording.
  const swaps = i.signals
    .map((s): [string, string] => [s.reason, coverReason(s, i, h, today)])
    .filter(([from, to]) => from !== to)
    .sort((x, y) => y[0].length - x[0].length);
  const q = i.facts.lastQuestion;
  const fix = (text: string): string => {
    let out = text;
    for (const [from, to] of swaps) out = out.split(from).join(to);
    if (q) out = out.split(`${q.by.displayName} asked you on `).join(`${q.by.displayName} asked ${owner} on `);
    // Older lines read "Answer A colleague (demo)'s question"; a generic demo actor is not a name.
    out = out.replace(/Answer A colleague \(demo\)'s question/g, 'Answer the question from a colleague (demo)');
    // Lines Rovo (or the owner) wrote often repeat the signal wording, so reword the owner-addressed phrases anywhere.
    return out
      .replace(/while you are away/gi, h.end ? 'during the handover' : `after ${owner} leaves`)
      .replace(/after you leave/gi, `after ${owner} leaves`)
      .replace(/before you go/gi, `before ${owner} goes`);
  };
  const { stands, waitingOn, next } = i.stateOfPlay;
  return { stands: fix(stands), waitingOn: fix(waitingOn), next: fix(next) };
}

function stateOfPlayCell(i: WorkItem, h: Handover, today: ISODate): string {
  const s = coverStateOfPlay(i, h, today);
  return (
    `<p><strong>Where it stands:</strong> ${esc(s.stands)}</p>` +
    `<p><strong>Waiting on:</strong> ${esc(s.waitingOn)}</p>` +
    `<p><strong>Next step:</strong> ${esc(s.next)}</p>`
  );
}

function riskCell(i: WorkItem): string {
  const note = i.stateOfPlay.riskNote ? `<p>${esc(i.stateOfPlay.riskNote)}</p>` : '';
  return `<p>${statusLozenge(RISK_COLOUR[i.risk.level], RISK_TITLE[i.risk.level])}</p>${note}`;
}

const byRisk = (x: WorkItem, y: WorkItem): number => y.risk.score - x.risk.score;

function itemTable(items: WorkItem[], h: Handover, today: ISODate, lastHeader: string, last: (i: WorkItem) => string, first = 'Item'): string {
  const rows = items
    .map((i) => `<tr><td><p>${itemLabel(i)}</p></td><td>${riskCell(i)}</td><td>${stateOfPlayCell(i, h, today)}</td><td><p>${esc(last(i))}</p></td></tr>`)
    .join('');
  return (
    `<table><tbody>` +
    `<tr><th><p>${esc(first)}</p></th><th><p>Risk</p></th><th><p>State of play</p></th><th><p>${esc(lastHeader)}</p></th></tr>` +
    rows +
    `</tbody></table>`
  );
}

function awayLine(h: Handover, today: ISODate): string {
  const o = h.owner.displayName;
  if (h.reason === 'leave') return `${o} is on leave ${h.end ? 'from ' : ''}${formatRange(h.start, h.end, today)}.`;
  if (h.reason === 'role_change') return `${o} is moving to a new role on ${formatDate(h.start, today)}.`;
  return `${o} is leaving on ${formatDate(h.start, today)}.`;
}

function topReasons(i: WorkItem, h: Handover, today: ISODate, n = 2): string {
  return [...i.signals]
    .filter((s) => s.points > 0)
    .sort((x, y) => y.points - x.points)
    .slice(0, n)
    .map((s) => coverReason(s, i, h, today))
    .join('; ');
}

export function renderHandoverPage(h: Handover, opts: { today: ISODate; siteUrl: string }): { title: string; storageHtml: string } {
  const { today } = opts;
  const handed = handedItems(h);
  const issues = handed.filter((i) => i.kind === 'issue');
  const pages = handed.filter((i) => i.kind === 'page');
  const approvals = h.items.filter((i) => i.include && i.kind === 'approval');

  // Covers in order of first appearance; each is @mentioned exactly once, here.
  const covers: Person[] = [];
  for (const i of handed) if (i.cover && !covers.some((c) => c.accountId === i.cover!.accountId)) covers.push(i.cover);

  const parts: string[] = [];
  const briefing = covers.length
    ? covers
        .map((c) => {
          const line = briefingLine(h, today, c.accountId);
          return `<p>${userLink(c)}, ${esc(line.charAt(0).toLowerCase() + line.slice(1))}</p>`;
        })
        .join('')
    : `<p>${esc(noCoverBriefing(h, handed.length))}</p>`;
  parts.push(
    `<ac:structured-macro ac:name="info" ac:schema-version="1"><ac:rich-text-body>` +
      briefing +
      `<p>${esc(awayLine(h, today))}</p>` +
      `</ac:rich-text-body></ac:structured-macro>`,
  );

  if (h.note?.trim()) {
    parts.push(`<h2>${esc(`A note from ${firstName(h.owner)}`)}</h2><p>${escMultiline(h.note.trim())}</p>`);
  }

  const urgent = handed.filter((i) => i.risk.level === 'high').sort(byRisk);
  parts.push(`<h2>Needs attention this week</h2>`);
  parts.push(
    urgent.length
      ? `<ul>${urgent
          .map((i) => {
            const why = topReasons(i, h, today);
            const who = i.cover ? ` ${esc(`(${firstName(i.cover)})`)}` : '';
            return `<li><p>${itemLabel(i)}${who}${why ? `: ${esc(why)}.` : ''}</p></li>`;
          })
          .join('')}</ul>`
      : `<p>Nothing is urgent this week.</p>`,
  );

  const groups: { cover?: Person; items: WorkItem[] }[] = [];
  for (const i of [...issues].sort(byRisk)) {
    let g = groups.find((x) => x.cover?.accountId === i.cover?.accountId);
    if (!g) groups.push((g = { cover: i.cover, items: [] }));
    g.items.push(i);
  }
  groups.sort((x, y) => (x.cover ? 0 : 1) - (y.cover ? 0 : 1));
  for (const g of groups) {
    const head = g.cover ? `Covered by ${g.cover.displayName} (${g.items.length})` : `No cover chosen (${g.items.length})`;
    parts.push(`<h2>${esc(head)}</h2>`);
    parts.push(itemTable(g.items, h, today, 'Mode', modeLabel));
  }

  if (approvals.length) {
    parts.push(`<h2>${esc(`Approvals ${firstName(h.owner)} decides before leaving`)}</h2>`);
    parts.push(`<p>${esc(`Approvals cannot be handed over. ${firstName(h.owner)} needs to decide these before leaving.`)}</p>`);
    parts.push(
      `<ul>${approvals
        .map((i) => `<li><p>${itemLabel(i)}${i.facts.approvalName ? `: ${esc(i.facts.approvalName)}` : ''}</p></li>`)
        .join('')}</ul>`,
    );
  }

  if (pages.length) {
    parts.push(`<h2>Pages</h2>`);
    parts.push(itemTable([...pages].sort(byRisk), h, today, 'Cover', (i) => (i.cover ? i.cover.displayName : 'No cover'), 'Page'));
  }

  parts.push(`<hr/><p><em>${esc(`Made with Baton on ${formatDate(today, today)}. Nothing here was sent outside Atlassian.`)}</em></p>`);
  return { title: handoverPageTitle(h), storageHtml: parts.join('\n') };
}

function coverClause(item: WorkItem): string | undefined {
  if (!item.cover) return undefined;
  return item.mode === 'watch' ? `${item.cover.displayName} is watching it` : `${item.cover.displayName} is covering it`;
}

function handedOverSentence(item: WorkItem, h: Handover): string {
  const day = refDay(h);
  const range = formatRange(h.start, h.end, day);
  const owner = firstName(h.owner);
  const away =
    h.reason === 'leave'
      ? `${owner} is away ${range}`
      : h.reason === 'role_change'
        ? `${owner} moves to a new role on ${formatDate(h.start, day)}`
        : `${owner} leaves on ${formatDate(h.start, day)}`;
  const cover = coverClause(item);
  return cover ? `${away}, and ${cover}.` : `${away}. No cover was chosen: it stays with ${owner}, and Baton only records it.`;
}

export function issueHandoverComment(item: WorkItem, h: Handover, pageUrl?: string): AdfDoc {
  const s = coverStateOfPlay(item, h, refDay(h));
  const content: AdfNode[] = [
    p(strong('Handed over by Baton.'), t(' ' + handedOverSentence(item, h))),
    bullets(
      [strong('Where it stands: '), t(s.stands)],
      [strong('Waiting on: '), t(s.waitingOn)],
      [strong('Next step: '), t(s.next)],
    ),
  ];
  if (pageUrl) content.push(p(t('Full handover: '), link(h.page?.title ?? handoverPageTitle(h), pageUrl)));
  return doc(...content);
}

export function pageHandoverComment(item: WorkItem, h: Handover, pageUrl?: string): string {
  const s = coverStateOfPlay(item, h, refDay(h));
  return (
    `<p><strong>Handed over by Baton.</strong> ${esc(handedOverSentence(item, h))}</p>` +
    `<ul>` +
    `<li><p><strong>Where it stands:</strong> ${esc(s.stands)}</p></li>` +
    `<li><p><strong>Waiting on:</strong> ${esc(s.waitingOn)}</p></li>` +
    `<li><p><strong>Next step:</strong> ${esc(s.next)}</p></li>` +
    `</ul>` +
    (pageUrl ? `<p>Full handover: ${a(pageUrl, h.page?.title ?? handoverPageTitle(h))}</p>` : '')
  );
}

export function thanksComment(h: Handover, item: WorkItem): AdfDoc {
  const back = h.reason === 'leave' ? 'Back from leave and taking this back.' : 'Taking this back.';
  const thanks = item.cover ? ` Thanks, ${firstName(item.cover)}, for covering.` : '';
  return doc(p(t(back + thanks)));
}

export function returnedStatusHtml(h: Handover, today: ISODate): string {
  return `<p>${statusLozenge('Green', 'Returned')} ${esc(`Returned on ${formatDate(today, today)}. ${firstName(h.owner)} has taken the work back.`)}</p>`;
}
