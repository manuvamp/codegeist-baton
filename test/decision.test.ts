import { describe, expect, it } from 'vitest';
import { DECISION_PHRASES, findDecision } from '../src/core/decision';

describe('findDecision', () => {
  it('returns the sentence that holds the decision', () => {
    expect(findDecision('Talked to Arjun. Agreed with him: we\'ll go with three retries. Shipping tomorrow.')).toBe(
      "Agreed with him: we'll go with three retries.",
    );
  });

  it.each(DECISION_PHRASES)('detects "%s"', (ph) => {
    expect(findDecision(`Context first. So ${ph} the smaller option.`)).toBe(`So ${ph} the smaller option.`);
  });

  it('is case-insensitive and accepts curly apostrophes', () => {
    expect(findDecision('WE’LL GO WITH plan B')).toBe('WE’LL GO WITH plan B');
    expect(findDecision('Ship it!')).toBe('Ship it!');
  });

  it('ignores words that only contain a phrase', () => {
    expect(findDecision('I disagreed with that.')).toBeNull();
    expect(findDecision('The request is unapproved.')).toBeNull();
    expect(findDecision('Undecided for now.')).toBeNull();
    expect(findDecision('Can we ship items faster?')).toBeNull();
  });

  it('returns null for empty or plain text', () => {
    expect(findDecision('')).toBeNull();
    expect(findDecision('Looks good, will check tomorrow.')).toBeNull();
  });

  it('splits on new lines and caps the quote at 200 chars', () => {
    expect(findDecision('Notes\nFinal call: drop the PDF export\nThanks')).toBe('Final call: drop the PDF export');
    const long = 'We decided ' + 'that the long option wins '.repeat(20) + 'today.';
    const q = findDecision(long)!;
    expect(q.length).toBeLessThanOrEqual(200);
    expect(q.startsWith('We decided')).toBe(true);
    expect(q.endsWith('…')).toBe(true);
  });
});
