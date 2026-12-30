import { ALL_CATEGORIES, type Article, type CategoryId, type RawItem } from '@/src/domain/types';
import { categorizeStory } from '@/src/domain/categorize';
import { mergeDuplicates } from '@/src/domain/dedupe';
import { pickHot, withHeat } from '@/src/domain/hotStories';
import { selectStories, type SelectionLimits } from '@/src/domain/selectStories';
import feedFile from '../../feeds.json';
import { activeFeeds, parseFeedConfig } from '@/src/config/feeds';
import { extractRssDescription } from '@/src/services/rssDescription';
import { isGoogleNewsUrl, parseGoogleNewsCredit } from '@/src/services/googleNews';
import { extractRssLink } from '@/src/services/rssLink';

export interface CategoryOption {
  id: CategoryId;
  label: string;
}

export const CATEGORY_OPTIONS: CategoryOption[] = [
  { id: 'top-stories', label: 'Top' },
  { id: 'local', label: 'Local' },
  { id: 'district', label: 'District' },
  { id: 'national', label: 'National' },
  { id: 'world', label: 'World' },
  { id: 'markets', label: 'Markets' },
  { id: 'business', label: 'Business' },
  { id: 'technology', label: 'Technology' },
  { id: 'science', label: 'Science' },
  { id: 'health-medical', label: 'Health' },
  { id: 'politics', label: 'Politics' },
  { id: 'sports', label: 'Sports' },
  { id: 'entertainment', label: 'Entertainment' },
  { id: 'lifestyle', label: 'Lifestyle' },
  { id: 'viral-trending', label: 'Viral' },
];

const XML_ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'",
  '&#39;': "'",
  '&nbsp;': ' ',
};

const decodeXmlText = (value: string | null | undefined): string => {
  if (!value) return '';

  let text = value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  text = text.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
  text = text.replace(/&#x([0-9a-fA-F]+);/g, (_, code) => String.fromCharCode(Number.parseInt(code, 16)));

  for (const [entity, decoded] of Object.entries(XML_ENTITY_MAP)) {
    text = text.replace(new RegExp(entity, 'g'), decoded);
  }

  return text.trim();
};

const stripHtml = (value: string | null | undefined): string => {
  if (!value) return '';

  let text = decodeXmlText(value)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
};

const firstMatch = (source: string, pattern: RegExp): string => {
  const match = source.match(pattern);
  return match ? decodeXmlText(match[1]) : '';
};

const extractArticleText = (itemXml: string): string => {
  const candidates = [
    /<(?:content:encoded|content)\b[^>]*>([\s\S]*?)<\/(?:content:encoded|content)>/i,
    /<(?:description|summary)\b[^>]*>([\s\S]*?)<\/(?:description|summary)>/i,
  ];

  for (const pattern of candidates) {
    const value = firstMatch(itemXml, pattern);
    if (value) {
      const stripped = stripHtml(value);
      if (stripped) return stripped;
    }
  }

  return '';
};

const extractImageUrl = (itemXml: string): string | undefined => {
  const patterns = [
    /<(?:media:content|media:thumbnail|enclosure)\b[^>]*\b(?:url|src)=["']([^"']+)["'][^>]*>/i,
    /<img\b[^>]*\b(?:src|data-src)=["']([^"']+)["'][^>]*>/i,
  ];

  for (const pattern of patterns) {
    const match = itemXml.match(pattern);
    if (match) {
      const candidate = decodeXmlText(match[1]).replace(/\s+/g, '');
      if (candidate) return candidate;
    }
  }

  return undefined;
};

const buildParagraphs = (text: string, maxParagraphs = 4): string[] => {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];

  const sentences = cleaned.split(/(?<=[.!?])\s+/).filter(Boolean);
  if (sentences.length === 0) return [cleaned];
  if (sentences.length === 1) return [sentences[0]];

  const targetParagraphs = Math.min(maxParagraphs, Math.max(2, Math.min(sentences.length, 4)));
  const paragraphs: string[] = [];
  const size = Math.ceil(sentences.length / targetParagraphs);

  for (let index = 0; index < sentences.length; index += size) {
    const chunk = sentences.slice(index, index + size).join(' ').trim();
    if (chunk) paragraphs.push(chunk);
    if (paragraphs.length >= maxParagraphs) break;
  }

  return paragraphs.length > 0 ? paragraphs : [cleaned];
};

const parsePublishedAt = (rawDate: string | null | undefined, fallbackIndex: number): number => {
  const candidate = rawDate ? rawDate.trim() : '';
  if (candidate) {
    const parsed = new Date(candidate);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.getTime();
    }
  }

  return Date.now() - fallbackIndex * 60 * 60 * 1000;
};

/** Feeds list newest first; some carry 200 items. */
const MAX_ITEMS_PER_FEED = 60;

const parseRssItems = (xml: string, feedName: string, feedCategories: CategoryId[]): RawItem[] => {
  const matches = Array.from(xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)).slice(0, MAX_ITEMS_PER_FEED);

  const articles: RawItem[] = [];
  for (const [index, match] of matches.entries()) {
    const itemXml = match[1] ?? '';
    const feedTitle = firstMatch(itemXml, /<(?:title)\b[^>]*>([\s\S]*?)<\/(?:title)>/i);
    const publishedRaw = firstMatch(itemXml, /<(?:pubDate|published|updated|dc:date)\b[^>]*>([\s\S]*?)<\/(?:pubDate|published|updated|dc:date)>/i);
    const articleUrl = extractRssLink(itemXml);

    if (!feedTitle || !articleUrl) continue;

    // Google's description is a list of related headlines, not text from the publisher.
    const isGoogle = isGoogleNewsUrl(articleUrl);
    const credit = isGoogle ? parseGoogleNewsCredit(itemXml, feedTitle) : null;
    const title = credit?.title ?? feedTitle;
    const storyText = isGoogle ? '' : extractArticleText(itemXml);
    const contentText = storyText || title;
    const paragraphs = buildParagraphs(contentText, 4);
    const imageUrl = extractImageUrl(itemXml);
    const summaryText = isGoogle ? '' : extractRssDescription(itemXml);
    const category = categorizeStory(title, summaryText, feedCategories);
    articles.push({
      title,
      url: articleUrl,
      summary: summaryText,
      sourceName: credit?.publisher ?? feedName,
      publishedAt: parsePublishedAt(publishedRaw, index),
      categories: [category],
      imageUrl,
      content: paragraphs.join('\n\n'),
    });
  }

  return articles;
};

const FEED_TIMEOUT_MS = 10_000;
const MAX_AGE_MS = 72 * 60 * 60 * 1000;
const STORY_LIMITS: SelectionLimits = { total: 300, perCategory: 25, perSourceInCategory: 6 };

const fetchFeedXml = async (url: string): Promise<string> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FEED_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/rss+xml, application/xml, text/xml;q=0.9,*/*;q=0.8' },
      signal: controller.signal,
    });
    return response.ok ? await response.text() : '';
  } finally {
    clearTimeout(timeout);
  }
};

export let FEED_ARTICLES: Article[] = [];

export const refreshFeedArticles = async (): Promise<Article[]> => {
  try {
    const config = parseFeedConfig(feedFile);
    const feeds = activeFeeds(config);

    const articleLists = await Promise.all(
      feeds.map(async (feed) => {
        try {
          const xml = await fetchFeedXml(feed.url);
          return parseRssItems(xml, feed.name, feed.categories as CategoryId[]);
        } catch {
          return [];
        }
      }),
    );

    const newestFirst = articleLists
      .flat()
      .filter((item) => item.publishedAt >= Date.now() - MAX_AGE_MS)
      .sort((a, b) => b.publishedAt - a.publishedAt);
    const stories = withHeat(mergeDuplicates(newestFirst), Date.now());
    const hot = [
      ...pickHot(stories),
      ...ALL_CATEGORIES.flatMap((id) => pickHot(stories.filter((story) => story.categories?.includes(id)))),
    ];
    const sorted = selectStories(stories, STORY_LIMITS, hot);
    FEED_ARTICLES = sorted;
    return sorted;
  } catch {
    FEED_ARTICLES = [];
    return [];
  }
};
