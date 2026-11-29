// Custom UI resolvers (docs/DESIGN.md "Resolver API"). The caller is req.context.accountId;
// payload ids are only lookups, never proof of who is asking.
import Resolver from '@forge/resolver';
import type { Handover, ItemPatch, Person } from '../core/types';
import { renderHandoverPage } from '../core/render';
import { failedSteps } from '../core/results';
import { isAuthError, todayUTC } from './http';
import * as jira from './jira';
import * as confluence from './confluence';
import {
  AGENT_KEY,
  applyPatches,
  callerFrom,
  computeRecap,
  defaultDeps,
  gatherHandover,
  issueBriefFor,
  ledgerFor,
  takeBackPlanFor,
  loadDemoData,
  loadOwned,
  loadReadable,
  removeDemoData,
  runPass,
  runTakeBack,
  scopeFor,
  simulateWhileAway,
  siteUrlFor,
  type Caller,
  type Deps,
  type GatherPayload,
} from './service';

type Handler = (payload: any, caller: Caller) => Promise<unknown>;

export function createHandlers(deps: Deps = defaultDeps()): Record<string, Handler> {
  const nowIso = () => deps.clock().toISOString();

  return {
    async getContext(_payload, caller) {
      const [me, siteUrl] = await Promise.all([jira.myself('user'), siteUrlFor(caller)]);
      const idx = await deps.repo.getOwnerIndex(caller.accountId);
      const get = async (id?: string) => (id ? deps.repo.getHandover(id) : undefined);
      const [draft, active, covering] = await Promise.all([get(idx.draftId), get(idx.activeId), deps.repo.listCovering(caller.accountId)]);
      const lastId = idx.history?.[idx.history.length - 1];
      const returned = await get(lastId);
      return {
        me,
        siteUrl,
        rovoAgentKey: AGENT_KEY,
        today: todayUTC(deps.clock()),
        ...(draft?.status === 'draft' ? { draft } : {}),
        ...(active?.status === 'active' ? { active } : {}),
        covering: covering
          .filter((h) => h.status === 'active' && h.owner.accountId !== caller.accountId)
          .map((h) => scopeFor(h, caller.accountId))
          .filter((h): h is Handover => !!h),
        ...(returned?.status === 'returned' ? { returned } : {}),
      };
    },

    async searchUsers(payload: { query?: string }, caller) {
      const q = String(payload?.query ?? '').trim();
      if (q.length === 1) return [];
      const people = await jira.searchUsers('user', q.slice(0, 100), 11);
      return people.filter((p: Person) => p.accountId !== caller.accountId).slice(0, 10);
    },

    async listSpaces() {
      try {
        return await confluence.listCreatableSpaces('user', 25);
      } catch (e) {
        if (isAuthError(e)) throw e;
        throw new Error('Confluence is not reachable from Baton on this site. Baton will skip the handover page.');
      }
    },

    async gather(payload: GatherPayload, caller) {
      return gatherHandover(deps, caller, payload);
    },

    async getHandover(payload: { id: string }, caller) {
      return loadReadable(deps, payload?.id, caller);
    },

    async updateItems(payload: { id: string; items: ItemPatch[] }, caller) {
      const h = await loadOwned(deps, payload?.id, caller);
      if (h.status !== 'draft') throw new Error('This handover has been passed already, so its items are locked.');
      const next = applyPatches(h, payload.items, nowIso());
      await deps.repo.saveHandover(next);
      return next;
    },

    async updateHandover(payload: { id: string; patch: { defaultCover?: Person | null; start?: string; end?: string | null; note?: string; spaceId?: string } }, caller) {
      const h = await loadOwned(deps, payload?.id, caller);
      if (h.status !== 'draft') throw new Error('This handover has been passed already.');
      const patch = payload.patch ?? {};
      const next: Handover = { ...h };
      const date = /^\d{4}-\d{2}-\d{2}$/;
      if (patch.start !== undefined) {
        if (!date.test(patch.start)) throw new Error('The start date must look like 2026-12-23.');
        next.start = patch.start;
      }
      if (patch.end !== undefined) {
        if (patch.end === null || patch.end === '') delete next.end;
        else if (!date.test(patch.end)) throw new Error('The back date must look like 2027-01-04.');
        else next.end = patch.end;
      }
      if (next.end && next.end < next.start) throw new Error('The back date is before the start date.');
      if (patch.note !== undefined) next.note = String(patch.note).slice(0, 500) || undefined;
      if (patch.spaceId !== undefined) {
        if (!/^\d{1,20}$/.test(String(patch.spaceId))) throw new Error('That Confluence space is not valid.');
        next.spaceId = String(patch.spaceId);
      }
      if (patch.defaultCover === null) delete next.defaultCover;
      else if (patch.defaultCover) {
        if (patch.defaultCover.accountId === caller.accountId) throw new Error('Pick someone other than yourself as cover.');
        next.defaultCover = { accountId: String(patch.defaultCover.accountId), displayName: String(patch.defaultCover.displayName ?? '').slice(0, 200), avatarUrl: patch.defaultCover.avatarUrl };
      }
      await deps.repo.saveHandover(next);
      return next;
    },

    async previewPage(payload: { id: string }, caller) {
      const h = await loadOwned(deps, payload?.id, caller);
      return renderHandoverPage(h, { today: todayUTC(deps.clock()), siteUrl: await siteUrlFor(caller) });
    },

    async pass(payload: { id: string; spaceId?: string }, caller) {
      let h = await loadOwned(deps, payload?.id, caller);
      if (payload?.spaceId !== undefined && payload.spaceId !== null && payload.spaceId !== '') {
        if (h.status !== 'draft') throw new Error('This handover has been passed already.');
        if (!/^\d{1,20}$/.test(String(payload.spaceId))) throw new Error('That Confluence space is not valid.');
        if (!h.page) {
          h = { ...h, spaceId: String(payload.spaceId) };
          await deps.repo.saveHandover(h);
        }
      }
      return runPass(deps, h, await siteUrlFor(caller));
    },

    async retryFailed(payload: { id: string }, caller) {
      const h = await loadOwned(deps, payload?.id, caller);
      if (h.status !== 'active') throw new Error('Only a passed handover can retry failed steps.');
      if (!failedSteps(h.results).length) return h; // nothing to retry: steps skipped on purpose are not retried
      return runPass(deps, h, await siteUrlFor(caller));
    },

    async recap(payload: { id: string }, caller) {
      const h = await loadOwned(deps, payload?.id, caller);
      return computeRecap(deps, h, await siteUrlFor(caller));
    },

    async takeBackPlan(payload: { id: string }, caller) {
      const h = await loadOwned(deps, payload?.id, caller);
      return takeBackPlanFor(h);
    },

    async getLedger(payload: { id: string }, caller) {
      const h = await loadReadable(deps, payload?.id, caller);
      return ledgerFor(deps, h, caller);
    },

    async takeBack(payload: { id: string; itemIds?: string[] }, caller) {
      const h = await loadOwned(deps, payload?.id, caller);
      const ids = Array.isArray(payload.itemIds) ? payload.itemIds.filter((x) => typeof x === 'string') : undefined;
      return runTakeBack(deps, h, ids);
    },

    async issueBrief(payload: { issueKey: string }, caller) {
      return issueBriefFor(deps, payload?.issueKey, caller);
    },

    async loadDemoData(payload: { projectKey: string; spaceId?: string }, caller) {
      return loadDemoData(deps, caller, payload);
    },

    async removeDemoData(_payload, caller) {
      return removeDemoData(deps, caller);
    },

    async simulateWhileAway(payload: { id: string }, caller) {
      return simulateWhileAway(deps, caller, payload);
    },

    async listProjects() {
      return jira.listCreatableProjects('user');
    },

    async discardDraft(payload: { id: string }, caller) {
      const h = await loadOwned(deps, payload?.id, caller);
      if (h.status !== 'draft') throw new Error('Only a draft can be discarded.');
      await deps.repo.deleteHandover(h.id);
      const idx = await deps.repo.getOwnerIndex(caller.accountId);
      if (idx.draftId === h.id) await deps.repo.setOwnerIndex(caller.accountId, { ...idx, draftId: undefined });
      return { ok: true };
    },
  };
}

/** Wires every handler into @forge/resolver; errors reach the UI as plain messages. */
export function buildResolver(deps?: Deps): Resolver {
  const handlers = createHandlers(deps);
  const resolver = new Resolver();
  for (const [name, fn] of Object.entries(handlers)) {
    resolver.define(name, async (req) => fn(req.payload ?? {}, callerFrom(req.context)));
  }
  return resolver;
}
