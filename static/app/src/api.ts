// Typed wrappers around the Baton resolvers (docs/DESIGN.md "Resolver API").
// Inside Jira they go through @forge/bridge; in `npm run dev`, outside an Atlassian
// iframe, or with ?mock=1 they go to the in-memory mock backend.
// @forge/bridge throws at load time outside an Atlassian iframe, so it is only imported when needed.
import { useEffect, useState } from 'react';
type Bridge = typeof import('@forge/bridge');
let bridgeP: Promise<Bridge> | undefined;
const loadBridge = () => (bridgeP ??= import('@forge/bridge'));
import type {
  Handover,
  IssueBrief,
  ItemPatch,
  LedgerEntry,
  PassResult,
  Person,
  Reason,
  Recap,
  TakeBackPlan,
  ISODate,
} from '../../../src/core/types';
import * as mock from './mock/backend';

export interface AppContext {
  me: Person;
  siteUrl: string;
  rovoAgentKey: string;
  today: ISODate;
  draft?: Handover;
  active?: Handover;
  covering: Handover[];
  returned?: Handover;
}

export interface DemoStep { step: string; ok: boolean; skipped?: boolean; key?: string; error?: string }
export interface SimulateResult { steps: DemoStep[]; ok: number; failed: number; message: string }
export interface Space { id: string; key: string; name: string; type?: string }
export interface Project { key: string; name: string; projectTypeKey?: string }
export interface GatherInput { reason: Reason; start: ISODate; end?: ISODate; defaultCover?: Person; note?: string }
export interface HandoverPatch { defaultCover?: Person; start?: ISODate; end?: ISODate; note?: string; spaceId?: string }

const params = new URLSearchParams(window.location.search);
const inIframe = (() => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
})();

export const IS_MOCK: boolean = import.meta.env.DEV || params.has('mock') || !inIframe;

async function call<T>(name: string, payload?: Record<string, unknown>): Promise<T> {
  if (IS_MOCK) return mock.handle(name, payload ?? {}) as Promise<T>;
  try {
    const bridge = await loadBridge();
    return (await bridge.invoke(name, payload ?? {})) as T;
  } catch (e) {
    throw new Error(readableError(e));
  }
}

export function readableError(e: unknown): string {
  if (e instanceof Error) return e.message.replace(/^Error:\s*/, '') || 'Something went wrong.';
  if (typeof e === 'string') return e;
  return 'Something went wrong. Please try again.';
}

export const api = {
  getContext: () => call<AppContext>('getContext'),
  searchUsers: (query: string) => call<Person[]>('searchUsers', { query }),
  listSpaces: () => call<Space[]>('listSpaces'),
  listProjects: () => call<Project[]>('listProjects'),
  gather: (input: GatherInput) => call<Handover>('gather', { ...input }),
  getHandover: (id: string) => call<Handover>('getHandover', { id }),
  updateItems: (id: string, items: ItemPatch[]) => call<Handover>('updateItems', { id, items }),
  updateHandover: (id: string, patch: HandoverPatch) => call<Handover>('updateHandover', { id, patch }),
  previewPage: (id: string) => call<{ title: string; storageHtml: string }>('previewPage', { id }),
  pass: (id: string, spaceId?: string) => call<Handover>('pass', spaceId ? { id, spaceId } : { id }),
  retryFailed: (id: string) => call<Handover>('retryFailed', { id }),
  recap: (id: string) => call<Recap>('recap', { id }),
  takeBack: (id: string, itemIds?: string[]) =>
    call<{ handover: Handover; results: PassResult[] }>('takeBack', itemIds ? { id, itemIds } : { id }),
  issueBrief: (issueKey: string) => call<IssueBrief | null>('issueBrief', { issueKey }),
  loadDemoData: (projectKey: string, spaceId?: string) =>
    call<{ created: string[] }>('loadDemoData', spaceId ? { projectKey, spaceId } : { projectKey }),
  removeDemoData: () => call<{ removed: number }>('removeDemoData'),
  discardDraft: (id: string) => call<{ ok: true }>('discardDraft', { id }),
  simulateWhileAway: (id: string) => call<SimulateResult>('simulateWhileAway', { id }),

  /** Resolver `takeBackPlan { id } -> TakeBackPlan` (fresh issue data), so the confirm dialog lists the plan before acting. */
  takeBackPlan: async (h: Handover): Promise<TakeBackPlan> => {
    try {
      return await call<TakeBackPlan>('takeBackPlan', { id: h.id });
    } catch {
      return fallbackPlan(h);
    }
  },
  /** Resolver `getLedger { id } -> LedgerEntry[]` for the Covering tab ("Since the handover"). */
  getLedger: async (id: string): Promise<LedgerEntry[]> => {
    try {
      return await call<LedgerEntry[]>('getLedger', { id });
    } catch {
      return [];
    }
  },
};

function fallbackPlan(h: Handover): TakeBackPlan {
  const cover = (p?: Person) => p?.displayName?.split(' ')[0] || 'your cover';
  return {
    steps: h.items
      .filter((i) => i.include && i.kind === 'issue')
      .map((i) =>
        i.mode === 'assign'
          ? { itemId: i.id, key: i.key, title: i.title, action: 'reassign_to_owner' as const, why: `Still with ${cover(i.cover)}, assigned by Baton` }
          : { itemId: i.id, key: i.key, title: i.title, action: 'leave_alone' as const, why: 'Watch only' },
      ),
  };
}

// ---------- Rovo ----------
type RovoBridge = { open?: (o: Record<string, unknown>) => Promise<void>; isEnabled?: () => Promise<boolean> };
const rovoBridge = async (): Promise<RovoBridge | undefined> => ((await loadBridge()) as unknown as { rovo?: RovoBridge }).rovo;

async function rovoEnabledNow(): Promise<boolean> {
  if (IS_MOCK) return mock.rovoEnabled();
  try {
    const r = await rovoBridge();
    if (!r?.isEnabled) return false;
    return Boolean(await r.isEnabled());
  } catch {
    return false;
  }
}

let rovoP: Promise<boolean> | undefined;
/** Asked once per page load; every button that opens Rovo checks this first. */
export const rovoEnabled = (): Promise<boolean> => (rovoP ??= rovoEnabledNow());

/** true / false once known, null while asking: render a Rovo button only when it is true. */
export function useRovo(): boolean | null {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => { let live = true; void rovoEnabled().then((v) => live && setOn(v)); return () => { live = false; }; }, []);
  return on;
}

export async function openRovo(prompt: string): Promise<void> {
  if (IS_MOCK) return mock.openRovo(prompt);
  let r: RovoBridge | undefined;
  try {
    r = await rovoBridge();
  } catch {
    r = undefined;
  }
  if (!r?.open) throw new Error('Rovo is not available on this site.');
  try {
    await r.open({ type: 'forge', agentKey: 'baton-agent', agentName: 'Baton', prompt });
  } catch (e) {
    throw new Error(readableError(e));
  }
}

// ---------- Where are we rendered ----------
export interface Placement { view: 'page' | 'panel'; issueKey?: string }

export async function getPlacement(): Promise<Placement> {
  if (IS_MOCK) {
    return params.get('view') === 'panel'
      ? { view: 'panel', issueKey: params.get('issue') ?? 'SHOP-142' }
      : { view: 'page' };
  }
  try {
    const bridge = await loadBridge();
    const ctx = (await bridge.view.getContext()) as {
      moduleKey?: string;
      extension?: { issue?: { key?: string } };
    };
    if (ctx.moduleKey === 'baton-issue-panel') return { view: 'panel', issueKey: ctx.extension?.issue?.key };
    return { view: 'page' };
  } catch {
    return { view: 'page' };
  }
}

export async function enableTheme(): Promise<void> {
  const forced = params.get('theme');
  const { setGlobalTheme } = await import('@atlaskit/tokens/set-global-theme');
  if (!IS_MOCK && !forced) {
    // Inside Jira, follow Jira's theme (not the OS one).
    try {
      const bridge = await loadBridge();
      await (bridge.view as unknown as { theme: { enable: () => Promise<void> } }).theme.enable();
      return;
    } catch {
      /* fall through */
    }
  }
  const colorMode = forced === 'dark' || forced === 'light' ? forced : 'auto';
  await setGlobalTheme({ colorMode, light: 'light', dark: 'dark' });
}

export function openLink(url: string): void {
  if (IS_MOCK) {
    window.open(url, '_blank', 'noopener');
    return;
  }
  loadBridge()
    .then((b) => b.router.open(url))
    .catch(() => window.open(url, '_blank', 'noopener'));
}

export const MOCK_PARAMS = params;
