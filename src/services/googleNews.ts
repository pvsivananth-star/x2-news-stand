import { extractRssDescription } from './rssDescription.ts';

/** Google News links are redirect pages: they open in a browser but hold no article text. */
export const isGoogleNewsUrl = (url: string): boolean => /^https?:\/\/news\.google\.com\//i.test(url);

export interface GoogleNewsCredit {
  title: string;
  publisher: string;
}

/** Google adds " - Publisher" to each headline. This restores the published headline and the real publisher. */
export const parseGoogleNewsCredit = (itemXml: string, title: string): GoogleNewsCredit | null => {
  const source = itemXml.match(/<source\b[^>]*>([\s\S]*?)<\/source>/i)?.[1];
  // Reuses the description decoder for entities and CDATA.
  const publisher = source ? extractRssDescription(`<description>${source}</description>`) : '';
  if (!publisher) return null;

  const suffix = ` - ${publisher}`;
  return { publisher, title: title.endsWith(suffix) ? title.slice(0, -suffix.length).trim() : title };
};
