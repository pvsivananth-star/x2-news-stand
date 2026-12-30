import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitSentences, summarizeArticle } from './summarize.ts';

test('does not split after titles and initials', () => {
  assert.deepEqual(splitSentences('Mr. Rao met Dr. K. Iyer today. They discussed the U.S. trade deal.'), [
    'Mr. Rao met Dr. K. Iyer today.',
    'They discussed the U.S. trade deal.',
  ]);
});

test('keeps the lead, prefers sentences about the story, and keeps published order and wording', () => {
  const filler = Array.from({ length: 12 }, (_unused, i) => `Unconnected remark ${'xyzabcdefghij'[i]}${i} mentions something else entirely here.`);
  const key = 'The rain relief package will pay Chennai families within ten days.';
  const paragraphs = ['The state approved a rain relief package for Chennai on Monday.', 'Families in Chennai had asked for relief since the rain began.', ...filler, key];
  const summary = summarizeArticle(paragraphs, 'Rain relief package for Chennai families');
  assert.ok(summary.startsWith(paragraphs[0]!));
  assert.ok(summary.includes(key));
  assert.ok(summary.endsWith(key));
});

test('returns nothing when there is no usable text', () => {
  assert.equal(summarizeArticle(['Short.'], 'Title'), '');
});
