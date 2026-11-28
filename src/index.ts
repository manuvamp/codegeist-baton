// Forge entry point. Handler names here match `function` entries in manifest.yml (index.<name>).
import { buildResolver } from './forge/resolvers';

/** Custom UI resolver for jira:globalPage baton-page and jira:issuePanel baton-issue-panel. */
export const resolver = buildResolver().getDefinitions();

/** Rovo actions (and rovo:mcp tools). */
export {
  getHandoverDraft,
  saveStateOfPlay,
  getHandoverSummary,
  whatsWaitingOnMe,
  changesSince,
  getIssueBrief,
  getRecap,
} from './forge/actions';

/** Product-event trigger and the hourly scheduled trigger. */
export { onIssueEvent, sweep } from './forge/triggers';
