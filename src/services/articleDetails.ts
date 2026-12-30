import { titleTokens } from '../domain/normalize.ts';
import { summarizeArticle } from '../domain/summarize.ts';

export interface ArticleDetails {
  summary: string;
  imageUrl?: string;
}

const decodeEntities = (value: string): string =>
  value
    .replace(/&amp;/gi, '&')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&[lr]squo;/gi, '’')
    .replace(/&ldquo;/gi, '“')
    .replace(/&rdquo;/gi, '”')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&hellip;/gi, '…')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_match, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    );

const stripMarkup = (html: string): string =>
  decodeEntities(
    html
      .replace(/<(script|style|svg|noscript|template)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\b[^>]*\/?>/gi, ' ')
      .replace(/<\/(p|div|li|h[1-6])\s*>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();

const MIN_ARTICLE_CHARS = 400;
const MIN_BLOCK_CHARS = 150;
const BOILERPLATE =
  /^(?:also read|read more|read also|advertisement|follow us|subscribe|sign up|copyright|©|published\s*[-:]|updated\s*[-:]|click here|watch:|photo:|image credit)|all rights reserved|newsletter|terms (?:of use|and conditions)|privacy policy|download (?:the|our) app|whatsapp channel|^listen to the best|follow .{0,60} on (?:facebook|instagram|twitter|x)\b/i;

const textLength = (paragraphs: readonly string[]): number =>
  paragraphs.reduce((total, paragraph) => total + paragraph.length, 0);

/** The full article text that many publishers include as schema.org metadata for readers and search. */
const extractStructuredBody = (html: string): string[] => {
  const bodies = Array.from(html.matchAll(/"articleBody"\s*:\s*("(?:[^"\\]|\\.)*")/g)).map((match) => {
    try {
      const value: unknown = JSON.parse((match[1] ?? '""').replace(/[\n\r\t]/g, ' '));
      return typeof value === 'string' ? stripMarkup(decodeEntities(value)) : '';
    } catch {
      return '';
    }
  });
  const longest = bodies.reduce((best, body) => (body.length > best.length ? body : best), '');
  return longest ? [longest] : [];
};

const paragraphsIn = (markup: string): string[] =>
  Array.from(
    markup
      .replace(/<(script|style|nav|aside|header|footer|form|figure|button)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi),
  )
    .filter((match) => {
      const inner = match[1] ?? '';
      const linked = Array.from(inner.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)).map((link) => stripMarkup(link[1] ?? ''));
      return textLength(linked) < stripMarkup(inner).length * 0.6;
    })
    .map((match) => stripMarkup(match[1] ?? ''))
    .filter((paragraph) => paragraph.length >= 35 && !BOILERPLATE.test(paragraph));

const compact = (text: string): string => text.replace(/[^\p{L}\p{M}\p{N}]+/gu, '').toLowerCase();

/** Guards against summarising a different story that shares the page. Word starts allow for inflection. */
const matchesHeadline = (paragraphs: readonly string[], title: string): boolean => {
  const words = [...titleTokens(title)].filter((word) => word.length > 3);
  if (words.length === 0) return true;
  const text = paragraphs.join(' ').toLowerCase();
  const found = words.filter((word) => text.includes(word.slice(0, 5))).length;
  return found >= Math.min(2, words.length);
};

/**
 * Text is taken only from parts known to belong to this story. Other <article> blocks and loose
 * page paragraphs often hold different stories, so they are not mixed in.
 */
const extractParagraphs = (html: string, title: string): string[] => {
  const page = paragraphsIn(html);
  const structured = extractStructuredBody(html);
  const blocks = Array.from(html.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gi))
    .map((match) => paragraphsIn(match[1] ?? ''))
    .filter((paragraphs) => textLength(paragraphs) >= MIN_BLOCK_CHARS);
  const block = blocks.find((paragraphs) => matchesHeadline(paragraphs, title)) ?? [];

  if (textLength(structured) >= Math.max(MIN_ARTICLE_CHARS, textLength(block))) {
    // Page paragraphs that also appear in the metadata are cleaner: they leave out inline promos.
    const body = compact(structured[0] ?? '');
    const confirmed = page.filter((paragraph) => body.includes(compact(paragraph).slice(0, 60)));
    return textLength(confirmed) >= textLength(structured) * 0.4 ? confirmed : structured;
  }
  if (block.length > 0) return block;
  if (textLength(structured) >= MIN_BLOCK_CHARS) return structured;
  // Several blocks and none about this story: the loose paragraphs cannot be trusted either.
  return blocks.length < 2 && matchesHeadline(page, title) ? page : [];
};

const extractImageUrl = (html: string, articleUrl: string): string | undefined => {
  const metadata = Array.from(html.matchAll(/<meta\b[^>]*>/gi));
  const metaImage = metadata
    .map((match) => {
      const tag = match[0];
      const property = tag.match(/\b(?:property|name)=["'](og:image(?::url)?|twitter:image)["']/i)?.[1];
      if (!property) return undefined;
      return tag.match(/\bcontent=["']([^"']+)["']/i)?.[1];
    })
    .find((value): value is string => Boolean(value));

  const imageTag = (html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1] ?? html).match(/<img\b[^>]*>/i)?.[0];
  const inlineImage = imageTag?.match(/\b(?:src|data-src)=["']([^"']+)["']/i)?.[1];
  const candidate = metaImage ?? inlineImage;
  if (!candidate || candidate.startsWith('data:')) return undefined;

  try {
    const url = new URL(decodeEntities(candidate), articleUrl);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : undefined;
  } catch {
    return undefined;
  }
};

export const parseArticleDetails = (html: string, articleUrl: string, title = ''): ArticleDetails => {
  const summary = summarizeArticle(extractParagraphs(html, title), title);
  if (!summary) throw new Error('The original article did not contain enough text to summarize.');

  return { summary, imageUrl: extractImageUrl(html, articleUrl) };
};

export const fetchArticleDetails = async (articleUrl: string, title = ''): Promise<ArticleDetails> => {
  let response: Response;
  let html = '';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    response = await fetch(articleUrl, {
      headers: { Accept: 'text/html,application/xhtml+xml' },
      signal: controller.signal,
    });
    if (response.ok) html = await response.text();
  } catch (error) {
    throw new Error(
      `Could not load the original article: ${error instanceof Error ? error.message : 'network error'}`,
    );
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    throw new Error(`The publisher returned HTTP ${response.status} for the original article.`);
  }
  if (html.length > 5_000_000) {
    throw new Error('The original article page is too large to process.');
  }

  return parseArticleDetails(html, articleUrl, title);
};
