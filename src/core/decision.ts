// Decision language detection for the recap "Decided" section. Pure.
import { excerpt } from './adf';

export const DECISION_PHRASES = [
  'decided',
  "we'll go with",
  'we will go with',
  'agreed',
  'going with',
  'signed off',
  'approved',
  "let's go with",
  'final call',
  "won't do",
  'will not do',
  'ship it',
];

const norm = (s: string): string => s.toLowerCase().replace(/[‘’ʼ]/g, "'");

// Word-bounded so "disagreed" or "unapproved" do not count.
const PATTERNS = DECISION_PHRASES.map(
  (ph) => new RegExp(`(^|[^\\p{L}\\p{N}'])${ph.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u'),
);

const hasPhrase = (s: string): boolean => {
  const n = norm(s);
  return PATTERNS.some((re) => re.test(n));
};

/** The sentence that carries the decision (max 200 chars), or null when there is none. */
export function findDecision(text: string): string | null {
  if (!text || !hasPhrase(text)) return null;
  const sentences = text
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?])\s+(?=\S)/))
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const hit = sentences.find(hasPhrase);
  return hit ? excerpt(hit, 200) : null;
}
