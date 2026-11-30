// In-memory implementation of every Baton resolver, for `npm run dev`, screenshots and demos.
// URL switches: ?scenario=fresh|draft|active|returned|nocover|nocover-draft  ?rovo=off  ?fail=1  ?covering=0  ?slow=0  ?confluence=off
// Degraded single-user site (no cover, no Rovo, no Confluence): ?scenario=nocover&rovo=off&confluence=off
//   nocover / nocover-draft: nobody else on the site, so nothing is covered. ?nocover=1 does the same for any scenario. ?people=none: empty people search only.
import type {
  Handover,
  IssueBrief,
  ItemPatch,
  LedgerEntry,
  PassResult,
  Person,
  Recap,
  TakeBackPlan,
  WorkItem,
} from '../../../../src/core/types';
import { ARJUN, DANA, LEE, MANU, PEOPLE, PRIYA, ROVO_LINES, SAM, SITE, TODAY, leeHandover, seedHandover } from './seed';

// A site with one user: demo comments are "on behalf of" a generic colleague, and nobody can be a cover.
const DEMO_COLLEAGUE: Person = { accountId: 'app-baton', displayName: 'A colleague (demo)' };
const SKIPPED_PAGE = 'Skipped: Confluence is not available, so Baton did not create the handover page.';

/** The seeded handover with every cover removed: mode none, no suggestions, issues labelled as demo issues. */
function withoutCovers(h: Handover): Handover {
  delete h.defaultCover;
  for (const it of h.items) {
    delete it.cover;
    it.candidates = [];
    it.mode = 'none';
    if (it.kind === 'issue') it.facts = { ...it.facts, labels: ['baton-demo'] };
  }
  return h;
}
const newManu = (id: string, cover?: Person): Handover => (noCover ? withoutCovers(seedHandover(id)) : seedHandover(id, cover));

const q = new URLSearchParams(window.location.search);
const rawScenario = q.get('scenario') ?? (q.get('view') === 'panel' ? 'active' : 'fresh');
const noCover = rawScenario.startsWith('nocover') || q.get('nocover') === '1';
const scenario = rawScenario === 'nocover' ? 'active' : rawScenario === 'nocover-draft' ? 'draft' : rawScenario;
const noPeople = noCover || q.get('people') === 'none';
const failOne = q.get('fail') === '1';
const confluenceOff = q.get('confluence') === 'off';
const slow = q.get('slow') !== '0';

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const wait = (ms: number) => new Promise((r) => setTimeout(r, slow ? ms : Math.min(ms, 60)));

interface State {
  handovers: Record<string, Handover>;
  draftId?: string;
  activeId?: string;
  returnedId?: string;
  ledgers: Record<string, LedgerEntry[]>;
  coveringIds: string[];
  demoLoaded: boolean;
  takeBackDone: boolean;
}

const state: State = { handovers: {}, ledgers: {}, coveringIds: [], demoLoaded: true, takeBackDone: false };
let seq = 1;
const newId = () => `h-${Date.now().toString(36)}-${seq++}`;

(function init() {
  if (q.get('covering') !== '0' && !noCover) {
    const { handover, ledger } = leeHandover();
    state.handovers[handover.id] = handover;
    state.ledgers[handover.id] = ledger;
    state.coveringIds.push(handover.id);
  }
  if (scenario === 'draft' || scenario === 'active' || scenario === 'returned') {
    const h = newManu('h-manu-1');
    state.handovers[h.id] = h;
    if (scenario === 'draft') state.draftId = h.id;
    else {
      doPass(h);
      if (scenario === 'returned') {
        h.status = 'returned';
        h.returnedAt = '2027-01-04T09:00:00Z';
        state.returnedId = h.id;
        state.activeId = undefined;
      }
    }
  }
})();

function must(id: unknown): Handover {
  const h = state.handovers[String(id)];
  if (!h) throw new Error('That handover no longer exists. Reload the page and try again.');
  return h;
}

function firstName(p?: Person | null) {
  return p?.displayName.split(' ')[0] ?? 'your cover';
}

// ---------- pass ----------
function resultsFor(it: WorkItem, h: Handover): PassResult[] {
  if (!it.include || it.kind === 'approval') return [];
  if (it.kind === 'page') return it.mode === 'comment' ? [{ itemId: it.id, action: 'page_comment', ok: true }] : [];
  const r: PassResult[] = [{ itemId: it.id, action: 'comment', ok: true }];
  if ((it.mode === 'assign' || it.mode === 'watch') && !it.cover) {
    r.push({ itemId: it.id, action: it.mode, ok: false, skipped: true, error: 'Skipped: no cover was chosen for this item, so Baton only recorded it.' });
  } else if (it.mode === 'assign') {
    const fail = failOne && it.key === 'SHOP-163' && !h.results?.some((x) => x.itemId === it.id && x.action === 'assign' && x.ok);
    r.push(
      fail
        ? { itemId: it.id, action: 'assign', ok: false, error: `${it.cover?.displayName ?? 'The cover'} can't be assigned issues in SHOP. Ask a Jira admin to add them to the project.` }
        : { itemId: it.id, action: 'assign', ok: true },
    );
  }
  if (it.mode === 'watch' && it.cover) r.push({ itemId: it.id, action: 'watch', ok: true });
  r.push({ itemId: it.id, action: 'property', ok: true });
  return r;
}

function doPass(h: Handover) {
  const pageId = '889120';
  if (confluenceOff) {
    // Same as the backend: the Jira steps run, the page step is recorded as skipped.
    h.results = [
      { itemId: 'page', action: 'page', ok: false, skipped: true, error: SKIPPED_PAGE },
      ...h.items.filter((it) => it.kind !== 'page').flatMap((it) => resultsFor(it, h)),
    ];
  } else {
    h.page = { id: pageId, url: `${SITE}/wiki/spaces/PROD/pages/${pageId}`, title: `Handover: ${h.owner.displayName}, Dec 20 to Jan 4` };
    h.results = [{ itemId: 'page', action: 'page', ok: true }, ...h.items.flatMap((it) => resultsFor(it, h))];
  }
  h.status = 'active';
  h.passedAt = '2026-12-19T17:42:00Z';
  state.activeId = h.id;
  state.draftId = undefined;
  state.ledgers[h.id] = manuLedger(h.id);
}

function manuLedger(id: string): LedgerEntry[] {
  if (noCover) {
    const d = DEMO_COLLEAGUE;
    return [
      { handoverId: id, issueKey: 'SHOP-142', type: 'commented', at: '2026-12-21T10:02:00Z', actor: d, excerpt: "Demo: (on behalf of a colleague) Agreed: we'll go with the 3-retry limit." },
      { handoverId: id, issueKey: 'SHOP-142', type: 'resolved', at: '2026-12-22T15:30:00Z', actor: MANU, from: 'In Progress', to: 'Done' },
      { handoverId: id, issueKey: 'SHOP-163', type: 'commented', at: '2027-01-02T16:45:00Z', actor: d, excerpt: 'Demo: (on behalf of a colleague) @Manu can you confirm the date before we tell the customer?', mentionsOwner: true },
    ];
  }
  return [
    { handoverId: id, issueKey: 'SHOP-142', type: 'commented', at: '2026-12-21T10:02:00Z', actor: ARJUN, excerpt: 'Agreed: we ship the Safari fix behind a flag for 4.12, Priya to flip it after a day of monitoring.' },
    { handoverId: id, issueKey: 'SHOP-142', type: 'status_changed', at: '2026-12-22T15:30:00Z', actor: PRIYA, from: 'In Progress', to: 'Done' },
    { handoverId: id, issueKey: 'SHOP-142', type: 'resolved', at: '2026-12-22T15:30:00Z', actor: PRIYA, to: 'Fixed' },
    { handoverId: id, issueKey: 'SHOP-131', type: 'commented', at: '2026-12-29T11:20:00Z', actor: LEE, excerpt: "We'll go with 20% off annual. Finance signed off this morning." },
    { handoverId: id, issueKey: 'SHOP-131', type: 'assignee_changed', at: '2026-12-29T11:22:00Z', actor: LEE, from: 'Priya Shah', to: 'Arjun Mehta' },
    { handoverId: id, issueKey: 'SHOP-150', type: 'status_changed', at: '2026-12-30T09:10:00Z', actor: PRIYA, from: 'To Do', to: 'Released' },
    { handoverId: id, issueKey: 'SHOP-163', type: 'commented', at: '2027-01-02T16:45:00Z', actor: ARJUN, excerpt: '@Manu should expired codes show an error, or silently fall back to full price?', mentionsOwner: true },
    { handoverId: id, issueKey: 'SHOP-157', type: 'assignee_changed', at: '2027-01-03T12:00:00Z', actor: PRIYA, from: 'Priya Shah', to: 'Manu Parasuraman' },
    { handoverId: id, issueKey: 'SHOP-157', type: 'commented', at: '2027-01-03T12:01:00Z', actor: PRIYA, excerpt: 'Backoff is merged; handing back for the final refund test, you know the edge cases best.' },
  ];
}

// ---------- preview ----------
function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

function previewHtml(h: Handover) {
  const inc = h.items.filter((i) => i.include && i.kind !== 'approval');
  const high = inc.filter((i) => i.risk.level === 'high').length;
  const cover = h.defaultCover ?? PRIYA;
  const lead = noCover
    ? `<p>${esc(h.owner.displayName.split(' ')[0]!)} is handing over ${inc.length} things. No cover was chosen: everything stays with ${esc(h.owner.displayName.split(' ')[0]!)}, and Baton only records it.</p>`
    : `<p><ac:link><ri:user ri:account-id="${cover.accountId}" /></ac:link>, you are covering ${inc.length} things for ${esc(h.owner.displayName.split(' ')[0]!)} until Jan 4. ${high} need you this week.</p>`;
  const rows = inc
    .map(
      (i) =>
        `<tr><td><a href="${esc(i.url)}">${esc(i.key ?? 'Page')}</a> ${esc(i.title)}</td><td><ac:structured-macro ac:name="status"><ac:parameter ac:name="title">${i.risk.level.toUpperCase()}</ac:parameter></ac:structured-macro></td><td><p><strong>Stands:</strong> ${esc(i.stateOfPlay.stands)}</p><p><strong>Waiting on:</strong> ${esc(i.stateOfPlay.waitingOn)}</p><p><strong>Next:</strong> ${esc(i.stateOfPlay.next)}</p></td><td>${esc(i.cover?.displayName ?? 'No cover chosen')}</td></tr>`,
    )
    .join('');
  return `${lead}
<p><em>${esc(h.note ?? '')}</em></p>
<h2>What I handed over</h2>
<table><thead><tr><th>Item</th><th>Risk</th><th>State of play</th><th>Cover</th></tr></thead><tbody>${rows}</tbody></table>
<h2>Decide before I go</h2>
<ul>${h.items.filter((i) => i.kind === 'approval').map((i) => `<li>${esc(i.key ?? '')} ${esc(i.title)}</li>`).join('')}</ul>
<p>Written with Baton. Jira will also send its usual assignment emails.</p>`;
}

// ---------- recap ----------
function line(key: string, title: string, text: string, extra: Partial<Recap['waitingOnYou'][number]> = {}) {
  return { itemId: `issue:${key}`, key, title, url: `${SITE}/browse/${key}`, text, ...extra };
}

function buildRecap(h: Handover): Recap {
  if (noCover) {
    const d = DEMO_COLLEAGUE;
    return {
      handoverId: h.id,
      owner: MANU,
      period: { start: h.start, end: h.end ?? TODAY },
      headline: 'While you were out (Dec 20 to Jan 4): 1 closed, 1 decision, 1 waiting on you.',
      waitingOnYou: [line('SHOP-163', 'Promo code field accepts expired codes', 'A colleague (demo) asked you on Jan 2: "Can you confirm the date before we tell the customer?"', { actor: d, at: '2027-01-02T16:45:00Z' })],
      cameBack: [],
      decided: [line('SHOP-142', 'Checkout fails for saved cards on Safari', 'A colleague (demo) wrote on Dec 21: "Agreed: we\'ll go with the 3-retry limit."', { actor: d, at: '2026-12-21T10:02:00Z', quote: "Agreed: we'll go with the 3-retry limit." })],
      closed: [line('SHOP-142', 'Checkout fails for saved cards on Safari', 'Manu closed it on Dec 22.', { actor: MANU, at: '2026-12-22T15:30:00Z' })],
      stillWithCover: [],
      quiet: h.items.filter((i) => i.kind === 'issue' && i.include && i.key !== 'SHOP-142' && i.key !== 'SHOP-163').map((i) => line(i.key!, i.title, 'Nothing has happened since you handed it over.')),
      generatedAt: '2027-01-04T08:30:00.000Z',
    };
  }
  return {
    handoverId: h.id,
    owner: MANU,
    period: { start: h.start, end: h.end ?? TODAY },
    headline: 'While you were out (Dec 20 to Jan 4): 2 closed, 2 decisions, 1 came back to you, 2 waiting on you.',
    waitingOnYou: [
      line('SHOP-163', 'Promo code field accepts expired codes', 'Arjun asked you whether expired codes show an error or fall back to full price.', { actor: ARJUN, at: '2027-01-02T16:45:00Z' }),
      { key: 'SHOP-188', title: 'Apple Pay button misaligned on iPad', url: `${SITE}/browse/SHOP-188`, text: 'New: Lee assigned it to you on Jan 3.', actor: LEE, at: '2027-01-03T10:00:00Z' },
    ],
    cameBack: [line('SHOP-157', 'Refund webhook retries pile up after a timeout', 'Priya handed it back for the final refund test.', { actor: PRIYA, at: '2027-01-03T12:00:00Z' })],
    decided: [
      line('SHOP-131', 'Q1 pricing page copy', 'Lee settled the annual discount.', { actor: LEE, at: '2026-12-29T11:20:00Z', quote: "We'll go with 20% off annual. Finance signed off this morning." }),
      line('SHOP-142', 'Checkout fails for saved cards on Safari', 'Arjun and Priya chose the flag.', { actor: ARJUN, at: '2026-12-21T10:02:00Z', quote: 'Agreed: we ship the Safari fix behind a flag for 4.12, Priya to flip it after a day of monitoring.' }),
    ],
    closed: [
      line('SHOP-142', 'Checkout fails for saved cards on Safari', 'Priya fixed it on Dec 22.', { actor: PRIYA, at: '2026-12-22T15:30:00Z' }),
      line('SHOP-150', 'Release 4.12 to the App Store', 'Priya released it on Dec 30.', { actor: PRIYA, at: '2026-12-30T09:10:00Z' }),
    ],
    stillWithCover: [
      line('SHOP-118', 'Migrate analytics events to the new schema', 'Still with Priya. Two of four events moved.'),
      line('SHOP-171', 'Accessibility fixes for the cart drawer', 'Still with Priya. Not started; due Jan 8.'),
    ],
    quiet: [line('SHOP-97', 'Clean up legacy coupon tables', 'Nothing happened. You were watching it only.')],
    generatedAt: '2027-01-04T08:30:00.000Z',
  };
}

function takeBackPlan(h: Handover): TakeBackPlan {
  if (noCover) {
    return { steps: h.items.filter((i) => i.kind === 'issue' && i.include).map((i) => ({ itemId: i.id, key: i.key, title: i.title, action: 'leave_alone' as const, why: 'Stays with you: no cover was chosen' })) };
  }
  const why: Record<string, { action: 'reassign_to_owner' | 'leave_alone'; why: string }> = {
    'SHOP-163': { action: 'reassign_to_owner', why: 'Still with Priya, assigned by Baton' },
    'SHOP-118': { action: 'reassign_to_owner', why: 'Still with Priya, assigned by Baton' },
    'SHOP-171': { action: 'reassign_to_owner', why: 'Still with Priya, assigned by Baton' },
    'SHOP-131': { action: 'leave_alone', why: 'Lee reassigned it to Arjun on Dec 29' },
    'SHOP-157': { action: 'leave_alone', why: 'Already back with you' },
    'SHOP-142': { action: 'leave_alone', why: 'Closed' },
    'SHOP-150': { action: 'leave_alone', why: 'Closed' },
    'SHOP-97': { action: 'leave_alone', why: 'Watch only' },
  };
  return {
    steps: h.items
      .filter((i) => i.kind === 'issue' && i.include)
      .map((i) => ({ itemId: i.id, key: i.key, title: i.title, ...(why[i.key!] ?? { action: 'reassign_to_owner' as const, why: `Still with ${firstName(i.cover)}, assigned by Baton` }) }))
      .sort((a, b) => (a.action === b.action ? 0 : a.action === 'reassign_to_owner' ? -1 : 1)),
  };
}

// ---------- rovo ----------
export async function rovoEnabled() {
  await wait(150);
  return q.get('rovo') !== 'off';
}

export async function openRovo(prompt: string) {
  await wait(200);
  const m = /handover (\S+?)\.?$/.exec(prompt);
  if (prompt.startsWith('Write the state of play') && m) {
    const h = state.handovers[m[1]!];
    if (!h) return;
    setTimeout(() => {
      for (const it of h.items) {
        const lines = ROVO_LINES[it.id];
        if (lines && it.stateOfPlay.source !== 'edited') it.stateOfPlay = { ...lines, source: 'rovo', updatedAt: new Date().toISOString() };
      }
    }, 4000);
  }
}

// ---------- dispatcher ----------
export async function handle(name: string, p: Record<string, unknown>): Promise<unknown> {
  switch (name) {
    case 'getContext': {
      await wait(350);
      return clone({
        me: MANU,
        siteUrl: SITE,
        rovoAgentKey: 'baton-agent',
        today: TODAY,
        draft: state.draftId ? state.handovers[state.draftId] : undefined,
        active: state.activeId ? state.handovers[state.activeId] : undefined,
        covering: state.coveringIds.map((id) => state.handovers[id]),
        returned: state.returnedId ? state.handovers[state.returnedId] : undefined,
      });
    }
    case 'searchUsers': {
      await wait(250);
      const s = String(p.query ?? '').toLowerCase().trim();
      if (noPeople) return [];
      return clone(PEOPLE.filter((x) => !s || x.displayName.toLowerCase().includes(s)).slice(0, 10));
    }
    case 'listSpaces':
      await wait(300);
      if (confluenceOff) throw new Error('Confluence is not reachable from Baton on this site. Connect Baton to Confluence to create the handover page.');
      return [
        { id: 's-prod', key: 'PROD', name: 'Product' },
        { id: 's-me', key: '~61a5022af241500072f7d67c', name: 'Manu Vamp', type: 'personal' },
        { id: 's-eng', key: 'ENG', name: 'Engineering' },
        { id: 's-team', key: 'TEAM', name: 'Team handbook' },
      ];
    case 'listProjects':
      await wait(300);
      return [
        { key: 'SAM1', name: '(Example) Billing System Dev', projectTypeKey: 'software' },
        { key: 'SHOP', name: 'Shop web', projectTypeKey: 'software' },
        { key: 'MOB', name: 'Mobile app', projectTypeKey: 'software' },
      ];
    case 'gather': {
      await wait(3600);
      const cover = (p.defaultCover as Person | undefined) ?? PRIYA;
      const h = newManu(newId(), cover);
      h.reason = (p.reason as Handover['reason']) ?? 'leave';
      h.start = String(p.start ?? h.start);
      h.end = p.end ? String(p.end) : h.reason === 'leaving' ? undefined : h.end;
      h.note = p.note ? String(p.note) : undefined;
      if (noCover) {
        // A one-user site with demo data loaded: the last two items are not demo items, so they start left out.
        for (const it of h.items.filter((x) => x.kind === 'issue').slice(-2)) {
          it.include = false;
          it.facts = { ...it.facts, labels: [] };
        }
        h.demoOnly = true;
      }
      state.handovers[h.id] = h;
      state.draftId = h.id;
      return clone(h);
    }
    case 'getHandover':
      await wait(200);
      return clone(must(p.id));
    case 'updateItems': {
      await wait(250);
      const h = must(p.id);
      for (const patch of (p.items as ItemPatch[]) ?? []) {
        const it = h.items.find((i) => i.id === patch.id);
        if (!it) continue;
        if (patch.cover !== undefined) it.cover = patch.cover ?? undefined;
        if (patch.mode) it.mode = patch.mode;
        if (patch.include !== undefined) it.include = patch.include;
        if (patch.stateOfPlay) it.stateOfPlay = { ...it.stateOfPlay, ...patch.stateOfPlay, source: 'edited', updatedAt: new Date().toISOString() };
      }
      return clone(h);
    }
    case 'updateHandover': {
      await wait(250);
      const h = must(p.id);
      Object.assign(h, p.patch as object);
      return clone(h);
    }
    case 'previewPage': {
      await wait(500);
      const h = must(p.id);
      return { title: `Handover: ${h.owner.displayName}, Dec 20 to Jan 4`, storageHtml: previewHtml(h) };
    }
    case 'pass': {
      await wait(2600);
      const h = must(p.id);
      doPass(h);
      return clone(h);
    }
    case 'retryFailed': {
      await wait(1400);
      const h = must(p.id);
      h.results = (h.results ?? []).map((r) => (r.ok || r.skipped ? r : { itemId: r.itemId, action: r.action, ok: true }));
      return clone(h);
    }
    case 'recap':
      await wait(1500);
      return clone(noCover ? buildRecap(must(p.id)) : { ...buildRecap(must(p.id)), cover: must(p.id).defaultCover ?? PRIYA });
    case 'takeBackPlan':
      await wait(400);
      return clone(takeBackPlan(must(p.id)));
    case 'takeBack': {
      await wait(2200);
      const h = must(p.id);
      const steps = takeBackPlan(h).steps.filter((s) => s.action === 'reassign_to_owner');
      const results: PassResult[] = steps.flatMap((s) => [
        { itemId: s.itemId, action: 'unassign_back' as const, ok: true },
        { itemId: s.itemId, action: 'thanks_comment' as const, ok: true },
      ]);
      h.status = 'returned';
      h.returnedAt = new Date().toISOString();
      state.returnedId = h.id;
      state.activeId = undefined;
      return clone({ handover: h, results });
    }
    case 'getLedger':
      await wait(300);
      return clone(state.ledgers[String(p.id)] ?? []);
    case 'issueBrief': {
      await wait(400);
      const key = String(p.issueKey);
      for (const h of Object.values(state.handovers)) {
        if (h.status === 'draft') continue;
        const it = h.items.find((i) => i.key === key && i.include);
        if (it) {
          const brief: IssueBrief = {
            handover: { id: h.id, owner: h.owner, start: h.start, end: h.end, status: h.status, passedAt: h.passedAt, page: h.page },
            item: it,
            ledger: (state.ledgers[h.id] ?? []).filter((e) => e.issueKey === key),
            today: TODAY,
            viewer: h.owner.accountId === MANU.accountId ? 'owner' : 'cover',
          };
          return clone(brief);
        }
      }
      return null;
    }
    case 'loadDemoData': {
      await wait(2000);
      if (!p.projectKey) throw new Error('Pick a project first.');
      state.demoLoaded = true;
      return { created: ['SHOP-201', 'SHOP-202', 'SHOP-203', 'SHOP-204', 'SHOP-205', 'SHOP-206', 'SHOP-207', 'SHOP-208', 'page:889001'] };
    }
    case 'removeDemoData':
      await wait(1500);
      state.demoLoaded = false;
      return { removed: 9 };
    case 'simulateWhileAway': {
      await wait(1800);
      const h = must(p.id);
      if (h.status !== 'active') throw new Error('Pass the handover first, then Baton can simulate the time away.');
      const demo = h.items.filter((i) => i.kind === 'issue' && i.include && (i.facts.labels ?? []).includes('baton-demo'));
      if (!demo.length) throw new Error('None of the handed-over issues are Baton demo issues. Load the demo data, hand those issues over, then try again.');
      const now = new Date().toISOString();
      const k = demo[0]!.key!;
      (state.ledgers[h.id] ??= []).push(
        { handoverId: h.id, issueKey: k, type: 'commented', at: now, actor: PRIYA, excerpt: "Demo: (on behalf of Priya) Agreed: we'll go with the 3-retry limit." },
        { handoverId: h.id, issueKey: k, type: 'resolved', at: now, actor: MANU, from: 'In Progress', to: 'Done' },
      );
      if (noCover) {
        const done = [
          { step: 'Decision comment', ok: true, key: k },
          { step: 'Question to you', ok: true, key: k },
          { step: 'Move to Done', ok: true, key: k },
        ];
        return {
          steps: [...done, { step: 'Reassign back to you', ok: false, skipped: true, error: 'Skipped: nothing was assigned to a cover.' }],
          ok: done.length,
          failed: 0,
          message: `Simulated ${done.length} changes. (Hand-back skipped: nothing was assigned to a cover.)`,
        };
      }
      const steps = [
        { step: 'Decision comment', ok: true, key: k },
        { step: 'Question to you', ok: true, key: k },
        { step: 'Progress comment', ok: true, key: k },
        { step: 'Move to Done', ok: true, key: k },
        { step: 'Reassign back to you', ok: true, key: k },
      ];
      return { steps, ok: steps.length, failed: 0, message: `Simulated ${steps.length} changes. Jira events reach the ledger within about 3 minutes; the Welcome back recap reads Jira directly, so it shows them now.` };
    }
    case 'discardDraft':
      await wait(300);
      if (state.draftId === p.id) state.draftId = undefined;
      delete state.handovers[String(p.id)];
      return { ok: true };
    default:
      throw new Error(`Unknown resolver: ${name}`);
  }
}

export const mockPeople = { MANU, PRIYA, ARJUN, LEE, SAM, DANA };
