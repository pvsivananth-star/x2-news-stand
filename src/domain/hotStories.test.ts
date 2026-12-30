import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hotFirst, publisherName, publisherOf, withHeat } from './hotStories.ts';
import type { Article } from './types.ts';

const NOW = 1_800_000_000_000;
const HOUR = 3_600_000;
const story = (id: string, title: string, sources: string[], ageHours: number): Article => ({
  id,
  title,
  sourceName: sources[0],
  sourceLinks: sources.map((name, i) => ({ name, url: `https://${id}.example/${i}` })),
  publishedAt: NOW - ageHours * HOUR,
});

test('widely covered stories lead, and the rest stay in order', () => {
  const items = [
    story('new', 'Quiet council meeting ends', ['A'], 0),
    story('mid', 'Library opens downtown', ['B'], 1),
    story('big', 'Flydubai hijacking trial ordered', ['C', 'D', 'E'], 6),
  ];
  assert.equal(hotFirst(withHeat(items, NOW)).stories[0]?.id, 'big');
});

test('related headlines from other publishers raise heat', () => {
  const items = [
    story('a', 'Hacker steals Gemini source code', ['A'], 2),
    story('b', 'Gemini hacker traced by investigators', ['B'], 2),
    story('c', 'Library opens downtown', ['C'], 2),
  ];
  const [a, , c] = withHeat(items, NOW);
  assert.ok((a?.heat ?? 0) > (c?.heat ?? 0));
});

test('stories older than a day are never hot, and feeds of one publisher count once', () => {
  const [old] = withHeat([story('old', 'Old news', ['A', 'B'], 30)], NOW);
  assert.equal(old?.heat, 0);
  assert.equal(publisherOf('BBC News - World'), publisherOf('BBC News - Top stories'));
  assert.equal(publisherOf('News18 Viral'), publisherOf('News18 India'));
});

test('one topic takes one hot place', () => {
  const items = [
    story('a', 'Parliament winter session ends early', ['A', 'B'], 1),
    story('b', 'Winter session of Parliament adjourned', ['C'], 1),
    story('c', 'Library opens downtown', ['D'], 1),
  ];
  const { stories, hotCount } = hotFirst(withHeat(items, NOW));
  assert.equal(hotCount, 2);
  assert.deepEqual(stories.map((s) => s.id), ['a', 'c', 'b']);
});

test('publisher names drop the feed section', () => {
  assert.equal(publisherName('The Hindu - Home'), 'The Hindu');
  assert.equal(publisherName('The Economic Times - Top stories'), 'The Economic Times');
  assert.equal(publisherName('Al Jazeera English'), 'Al Jazeera English');
});

test('at most ten hot stories, and none are lost', () => {
  const items = Array.from({ length: 30 }, (_unused, i) => story(`s${i}`, `Unique${i} headline${i}`, [`P${i}`], i / 10));
  const { stories, hotCount } = hotFirst(withHeat(items, NOW));
  assert.equal(hotCount, 10);
  assert.equal(new Set(stories.map((s) => s.id)).size, 30);
});
