import type { Article, RawItem, SourceLink } from './types';
import { canonicalUrl, titleTokens } from './normalize';

export const DEFAULT_TITLE_THRESHOLD = 0.45;

interface Group {
  primary: RawItem;
  tokens: Set<string>;
  sourceLinks: SourceLink[];
  categories: Set<RawItem['categories'][number]>;
  urls: Set<string>;
}

function addToGroup(g: Group, item: RawItem): void {
  const url = canonicalUrl(item.url);
  if (!g.urls.has(url)) {
    g.sourceLinks.push({ name: item.sourceName, title: item.title, url: item.url });
  }
  for (const c of item.categories) g.categories.add(c);
  g.urls.add(url);
}

export function mergeDuplicates(items: readonly RawItem[], threshold: number = DEFAULT_TITLE_THRESHOLD): Article[] {
  const groups: Group[] = [];
  const groupByUrl = new Map<string, Group>();
  const groupsByToken = new Map<string, number[]>();

  /** First group whose title is similar enough. Only groups that share a word are compared. */
  const findByTitle = (tokens: Set<string>): Group | undefined => {
    const shared = new Map<number, number>();
    for (const token of tokens) {
      for (const index of groupsByToken.get(token) ?? []) shared.set(index, (shared.get(index) ?? 0) + 1);
    }
    let first = -1;
    for (const [index, count] of shared) {
      const size = groups[index]?.tokens.size ?? 0;
      const similarity = count / (tokens.size + size - count);
      if (similarity >= threshold && (first < 0 || index < first)) first = index;
    }
    return groups[first];
  };

  for (const item of items) {
    const url = canonicalUrl(item.url);
    const byUrl = groupByUrl.get(url);
    if (byUrl) {
      addToGroup(byUrl, item);
      continue;
    }
    const tokens = titleTokens(item.title);
    const byTitle = findByTitle(tokens);
    if (byTitle) {
      addToGroup(byTitle, item);
      groupByUrl.set(url, byTitle);
      continue;
    }

    const g: Group = { primary: item, tokens, sourceLinks: [], categories: new Set(), urls: new Set() };
    addToGroup(g, item);
    groupByUrl.set(url, g);
    for (const token of tokens) {
      const list = groupsByToken.get(token);
      if (list) list.push(groups.length);
      else groupsByToken.set(token, [groups.length]);
    }
    groups.push(g);
  }

  return groups.map((g) => ({
    id: canonicalUrl(g.primary.url),
    title: g.primary.title,
    url: g.primary.url,
    sourceLinks: g.sourceLinks,
    publishedAt: g.primary.publishedAt,
    categories: [...g.categories],
    summary: g.primary.summary ?? '',
    sourceName: g.primary.sourceName,
    category: g.primary.categories[0] ?? 'top-stories',
    imageUrl: g.primary.imageUrl,
    content: g.primary.content,
  }));
}
