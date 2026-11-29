// Reading the results of a pass: a step that was left out on purpose is not a failure. Pure.
import type { PassResult } from './types';

/** A step that did not go through and should be fixed (and can be retried). */
export const isFailed = (r: PassResult): boolean => !r.ok && !wasSkipped(r);

/** A step Baton left out on purpose (no Confluence, no cover). Never counted as a failure, never retried. */
export const isSkipped = (r: PassResult): boolean => !r.ok && wasSkipped(r);

// Results stored before the `skipped` flag existed carry the same words in `error`.
const wasSkipped = (r: PassResult): boolean => !!r.skipped || /^Skipped:/.test(r.error ?? '');

export const failedSteps = (results?: PassResult[]): PassResult[] => (results ?? []).filter(isFailed);
export const skippedSteps = (results?: PassResult[]): PassResult[] => (results ?? []).filter(isSkipped);

/**
 * One sentence that says what was skipped and why, for the success view. undefined when nothing was skipped.
 * "The handover page was skipped because this site has no Confluence; everything else is done."
 */
export function skippedSummary(results?: PassResult[]): string | undefined {
  const skipped = skippedSteps(results);
  if (!skipped.length) return undefined;
  const page = skipped.some((r) => r.itemId === 'page' && r.action === 'page');
  const others = skipped.length - (page ? 1 : 0);
  const pageText = 'the handover page was skipped because this site has no Confluence';
  const otherText = `${others === 1 ? '1 step was' : `${others} steps were`} skipped because no cover was chosen for ${others === 1 ? 'it' : 'them'}`;
  const text = page && others ? `${cap(pageText)}, and ${otherText}` : cap(page ? pageText : otherText);
  return `${text}; everything else is done.`;
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
