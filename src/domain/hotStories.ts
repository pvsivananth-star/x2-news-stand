import { titleTokens } from './normalize.ts';
import type { Article } from './types';

export const HOT_COUNT = 10;
const HOT_WINDOW_MS = 24 * 60 * 60 * 1000;
const HALF_LIFE_MS = 12 * 60 * 60 * 1000;
const RELATED_WEIGHT = 0.5;
const MAX_RELATED = 10;
const MIN_SHARED_WORDS = 2;
const MIN_WORD_LENGTH = 4;
/** Words in more headlines than this ("india", "2026") say nothing about a shared topic. */
const MAX_WORD_STORIES = 25;
const MAX_PER_PUBLISHER = 3;

/** The publisher without its feed section: "The Hindu - Home" becomes "The Hindu". */
export function publisherName(sourceName: string | undefined): string {
  const name = (sourceName ?? '').split(' - ')[0]?.trim() ?? '';
  return name.match(/^(?:NDTV|News18)(?= (?:India|World|Politics|Viral|Sports)$)/)?.[0] ?? name;
}

/** One key per publisher, so several feeds of the same publisher count once. */
export const publisherOf = (sourceName: string | undefined): string => publisherName(sourceName).toLowerCase();

const topicWords = (article: Article): string[] =>
  [...titleTokens(article.title)].filter((word) => word.length >= MIN_WORD_LENGTH);

const publishersOf = (article: Article): Set<string> =>
  new Set([article.sourceName, ...article.sourceLinks.map((link) => link.name ?? link.sourceName)].map(publisherOf));

/**
 * Adds a `heat` score: publishers reporting the story, plus half a point for each other publisher
 * with a closely related headline, halved every 12 hours. Stories older than a day score 0.
 */
export function withHeat(articles: readonly Article[], now: number): Article[] {
  const publishers = articles.map(publishersOf);
  const words = articles.map(topicWords);
  const storiesByWord = new Map<string, number[]>();
  words.forEach((list, index) => {
    for (const word of list) {
      const stories = storiesByWord.get(word);
      if (stories) stories.push(index);
      else storiesByWord.set(word, [index]);
    }
  });

  return articles.map((article, index) => {
    const age = Math.max(0, now - article.publishedAt);
    if (age > HOT_WINDOW_MS) return { ...article, heat: 0 };

    const shared = new Map<number, number>();
    for (const word of words[index] ?? []) {
      const stories = storiesByWord.get(word) ?? [];
      if (stories.length > MAX_WORD_STORIES) continue;
      for (const other of stories) if (other !== index) shared.set(other, (shared.get(other) ?? 0) + 1);
    }
    const own = publishers[index] ?? new Set<string>();
    const related = new Set<string>();
    for (const [other, count] of shared) {
      if (count < MIN_SHARED_WORDS) continue;
      for (const name of publishers[other] ?? []) if (!own.has(name)) related.add(name);
    }
    const coverage = own.size + Math.min(MAX_RELATED, related.size) * RELATED_WEIGHT;
    return { ...article, heat: coverage * Math.pow(0.5, age / HALF_LIFE_MS) };
  });
}

/** Two headlines are about the same topic when they share at least two words and a quarter of the shorter one. */
const isSameTopic = (a: readonly string[], b: readonly string[]): boolean => {
  const shared = a.filter((word) => b.includes(word)).length;
  return shared >= MIN_SHARED_WORDS && shared >= Math.min(a.length, b.length) * 0.25;
};

/** The hottest stories: one per topic, and at most three with the same lead publisher. */
export function pickHot(articles: readonly Article[], count: number = HOT_COUNT): Article[] {
  const perPublisher = new Map<string, number>();
  const hot: Article[] = [];
  const topics: string[][] = [];
  const ranked = articles
    .filter((article) => (article.heat ?? 0) > 0)
    .sort((a, b) => (b.heat ?? 0) - (a.heat ?? 0) || b.publishedAt - a.publishedAt);
  for (const article of ranked) {
    if (hot.length >= count) break;
    const publisher = publisherOf(article.sourceName);
    const used = perPublisher.get(publisher) ?? 0;
    if (used >= MAX_PER_PUBLISHER) continue;
    const words = topicWords(article);
    if (topics.some((topic) => isSameTopic(topic, words))) continue;
    topics.push(words);
    perPublisher.set(publisher, used + 1);
    hot.push(article);
  }
  return hot;
}

export interface HotFirst {
  stories: Article[];
  hotCount: number;
}

/** Hot stories first, then everything else in its existing order. */
export function hotFirst(articles: readonly Article[]): HotFirst {
  const hot = pickHot(articles);
  const hotIds = new Set(hot.map((article) => article.id));
  return { stories: [...hot, ...articles.filter((article) => !hotIds.has(article.id))], hotCount: hot.length };
}
