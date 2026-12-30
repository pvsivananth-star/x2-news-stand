import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractRssLink } from './rssLink.ts';

test('uses the link when a non-URL guid comes first', () => {
  const xml = '<guid isPermaLink="false">WP-1</guid><link><![CDATA[https://a.example/x?a=1&amp;b=2]]></link>';
  assert.equal(extractRssLink(xml), 'https://a.example/x?a=1&b=2');
});

test('falls back to a guid that is a URL, and never returns an internal ID', () => {
  assert.equal(extractRssLink('<guid>https://a.example/y</guid>'), 'https://a.example/y');
  assert.equal(extractRssLink('<guid>WP-1</guid>'), '');
});
