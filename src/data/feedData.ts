import type { Article, CategoryId, RawItem } from '@/src/domain/types';
import { mergeDuplicates } from '@/src/domain/dedupe';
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

const CATEGORY_KEYWORDS: Record<CategoryId, string[]> = {
  'top-stories': ['top stories', 'news', 'latest', 'breaking', 'updates'],
  local: ['chennai', 'tamil nadu', 'tn', 'local', 'city', 'district', 'municipality', 'traffic', 'water', 'council'],
  district: ['district', 'taluk', 'municipality', 'collector', 'village', 'block', 'rural', 'panchayat'],
  national: ['india', 'national', 'government', 'minister', 'parliament', 'delhi', 'state', 'union'],
  world: ['world', 'international', 'global', 'uk', 'us', 'europe', 'asia', 'africa', 'middle east', 'gaza', 'russia', 'china'],
  markets: ['market', 'stock', 'shares', 'nifty', 'sensex', 'equity', 'ipo', 'trading', 'bse', 'nse'],
  business: ['business', 'startup', 'company', 'revenue', 'industry', 'economy', 'trade', 'banking', 'corporate'],
  technology: ['technology', 'tech', 'ai', 'software', 'app', 'android', 'iphone', 'cloud', 'cyber', 'chip', 'digital'],
  science: ['science', 'research', 'scientist', 'space', 'satellite', 'lab', 'climate', 'study', 'astronomy'],
  'health-medical': ['health', 'medical', 'doctor', 'hospital', 'patient', 'fitness', 'wellness', 'disease', 'clinic', 'covid'],
  politics: ['politics', 'political', 'minister', 'election', 'campaign', 'government', 'policy', 'parliament'],
  sports: ['sports', 'cricket', 'football', 'tennis', 'match', 'team', 'tournament', 'league', 'cup', 'coach'],
  entertainment: ['film', 'movie', 'cinema', 'actor', 'actress', 'music', 'series', 'festival', 'theatre', 'entertainment'],
  lifestyle: ['lifestyle', 'travel', 'food', 'fashion', 'culture', 'wellbeing', 'home', 'garden', 'cooking'],
  'viral-trending': ['viral', 'trending', 'social media', 'reel', 'meme', 'internet', 'craze', 'popular', 'video'],
};

const scoreCategory = (text: string, category: CategoryId): number => {
  const normalized = text.toLowerCase();
  const keywords = CATEGORY_KEYWORDS[category] ?? [];
  return keywords.reduce((score, keyword) => score + (normalized.includes(keyword) ? 2 : 0), 0);
};

const toArticleCategory = (title: string, description: string, feedCategories: CategoryId[], fallbackIndex: number): CategoryId => {
  const candidateText = `${title} ${description}`.toLowerCase();
  const scored = (Object.keys(CATEGORY_KEYWORDS) as CategoryId[]).map((category) => ({
    category,
    score: scoreCategory(candidateText, category),
  })).sort((a, b) => b.score - a.score);

  const matched = scored.find((entry) => entry.score > 0)?.category;
  if (matched) return matched;

  const preferred = feedCategories.find((category) => category !== 'top-stories');
  return preferred ?? feedCategories[0] ?? 'top-stories';
};

const parseRssItems = (xml: string, feedName: string, feedCategories: CategoryId[]): RawItem[] => {
  const matches = Array.from(xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi));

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
    const category = toArticleCategory(`${title} ${storyText}`.trim(), storyText, feedCategories, index);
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
const MAX_STORIES = 80;
/** Limits the pairwise title comparison, which runs on the JS thread. */
const MAX_ITEMS_TO_MERGE = 240;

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
      .sort((a, b) => b.publishedAt - a.publishedAt)
      .slice(0, MAX_ITEMS_TO_MERGE);
    const sorted = mergeDuplicates(newestFirst).slice(0, MAX_STORIES);
    FEED_ARTICLES = sorted;
    return sorted;
  } catch {
    FEED_ARTICLES = [];
    return [];
  }
};
