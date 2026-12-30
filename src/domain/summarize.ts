import { jaccard, titleTokens } from './normalize.ts';

const MAX_SENTENCES = 9;
const TARGET_CHARS = 1300;
const MIN_SENTENCE_CHARS = 25;
const MAX_SENTENCE_CHARS = 600;
const LEAD_SENTENCES = 2;
const DUPLICATE_SIMILARITY = 0.6;

const ABBREVIATION = /(?:^|[\s("“])(?:Mr|Mrs|Ms|Dr|Prof|St|Sr|Jr|Rs|No|vs|Gen|Col|Lt|Sen|Rep|Gov|Justice|[A-Z]|(?:[A-Z]\.)+[A-Z])\.$/;

/** Splits text into sentences without breaking after common abbreviations and initials. */
export function splitSentences(text: string): string[] {
  const parts = text
    .replace(/([a-z0-9]{2}[.!?]["”’]?)([A-Z“])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?।]["”’)]?)\s+/);
  const sentences: string[] = [];
  let pending = '';
  for (const part of parts) {
    pending = pending ? `${pending} ${part}` : part;
    if (ABBREVIATION.test(pending)) continue;
    sentences.push(pending.trim());
    pending = '';
  }
  if (pending.trim()) sentences.push(pending.trim());
  return sentences;
}

interface Candidate {
  index: number;
  text: string;
  tokens: Set<string>;
  score: number;
}

/**
 * Extractive summary: keeps the opening sentences, then adds the ones that share the most
 * vocabulary with the headline and the rest of the article. Sentences are never rewritten
 * and stay in the publisher's order.
 */
export function summarizeArticle(paragraphs: readonly string[], title = ''): string {
  const candidates: Candidate[] = paragraphs
    .flatMap(splitSentences)
    .filter((text) => text.length >= MIN_SENTENCE_CHARS && text.length <= MAX_SENTENCE_CHARS)
    .map((text, index) => ({ index, text, tokens: titleTokens(text), score: 0 }));
  if (candidates.length === 0) return '';

  const frequency = new Map<string, number>();
  for (const { tokens } of candidates) {
    for (const token of tokens) frequency.set(token, (frequency.get(token) ?? 0) + 1);
  }
  const headline = titleTokens(title);

  for (const candidate of candidates) {
    let shared = 0;
    let inHeadline = 0;
    for (const token of candidate.tokens) {
      if (token.length > 2) shared += Math.log(frequency.get(token) ?? 1);
      if (headline.has(token)) inHeadline += 1;
    }
    candidate.score =
      shared / Math.sqrt(candidate.tokens.size + 1) +
      inHeadline * 0.5 +
      1.5 * (1 - candidate.index / candidates.length);
  }

  const lead = candidates.slice(0, LEAD_SENTENCES);
  const rest = candidates.slice(LEAD_SENTENCES).sort((a, b) => b.score - a.score);
  const selected: Candidate[] = [];
  let length = 0;
  for (const candidate of [...lead, ...rest]) {
    if (selected.length >= MAX_SENTENCES || length >= TARGET_CHARS) break;
    if (selected.some((s) => jaccard(s.tokens, candidate.tokens) >= DUPLICATE_SIMILARITY)) continue;
    selected.push(candidate);
    length += candidate.text.length;
  }

  const ordered = selected.sort((a, b) => a.index - b.index).map((s) => s.text);
  const perParagraph = ordered.length <= 6 ? 2 : 3;
  const output: string[] = [];
  for (let i = 0; i < ordered.length; i += perParagraph) {
    output.push(ordered.slice(i, i + perParagraph).join(' '));
  }
  return output.join('\n\n');
}
