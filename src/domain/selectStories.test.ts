import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectStories } from './selectStories.ts';
import type { CategoryId } from './types.ts';

const story = (category: CategoryId, sourceName: string, publishedAt: number) => ({ category, sourceName, publishedAt });
const limits = { total: 10, perCategory: 3, perSourceInCategory: 2 };

test('a quiet category keeps its place beside a busy one', () => {
  const busy = Array.from({ length: 50 }, (_unused, i) => story('national', `s${i % 5}`, 1000 + i));
  const out = selectStories([...busy, story('science', 'x', 1)], limits);
  assert.equal(out.length, 10);
  assert.ok(out.some((s) => s.category === 'science'));
  assert.deepEqual(out.map((s) => s.publishedAt), [...out.map((s) => s.publishedAt)].sort((a, b) => b - a));
});

test('one publisher does not crowd out others, but fills unused places', () => {
  const items = [story('sports', 'a', 9), story('sports', 'a', 8), story('sports', 'a', 7), story('sports', 'b', 1)];
  assert.deepEqual(selectStories(items, { ...limits, total: 3 }).map((s) => s.publishedAt), [9, 8, 1]);
  assert.equal(selectStories(items.slice(0, 3), { ...limits, total: 3 }).length, 3);
});
