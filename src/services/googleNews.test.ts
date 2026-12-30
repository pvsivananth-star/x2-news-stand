import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isGoogleNewsUrl, parseGoogleNewsCredit } from './googleNews.ts';

test('restores the published headline and credits the original publisher', () => {
  const xml = '<source url="https://www.polimernews.com">Polimer &amp; News</source>';
  assert.deepEqual(parseGoogleNewsCredit(xml, 'Rain - what next - Polimer & News'), {
    title: 'Rain - what next',
    publisher: 'Polimer & News',
  });
  assert.equal(parseGoogleNewsCredit('<title>x</title>', 'x'), null);
});

test('recognises only Google News links', () => {
  assert.equal(isGoogleNewsUrl('https://news.google.com/rss/articles/abc'), true);
  assert.equal(isGoogleNewsUrl('https://example.com/?u=https://news.google.com/'), false);
});
