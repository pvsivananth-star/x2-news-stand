import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categorizeStory } from './categorize.ts';

test('matches whole words only', () => {
  assert.equal(categorizeStory('Minister said rain will campaign on', 'She said it again', ['national']), 'national');
  assert.equal(categorizeStory('New AI model released', '', ['national']), 'technology');
});

test('a single-topic feed keeps its category', () => {
  assert.equal(categorizeStory('Company revenue rises on stock deal', '', ['sports']), 'sports');
});

test('general feeds are sorted by topic, in English and Tamil', () => {
  assert.equal(categorizeStory('India win cricket series', '', ['top-stories', 'national']), 'sports');
  assert.equal(categorizeStory('கிரிக்கெட்டில் இந்தியா வெற்றி', '', ['top-stories']), 'sports');
});

test('stories without a topic fall back to national or world', () => {
  assert.equal(categorizeStory('Fog delays trains in Delhi', '', ['national', 'world']), 'national');
  assert.equal(categorizeStory('Fog delays trains in Paris', '', ['national', 'world']), 'world');
  assert.equal(categorizeStory('Fog delays trains', '', ['top-stories']), 'top-stories');
});
