export type CategoryId =
  | 'top-stories'
  | 'local'
  | 'district'
  | 'national'
  | 'world'
  | 'markets'
  | 'business'
  | 'technology'
  | 'science'
  | 'health-medical'
  | 'politics'
  | 'sports'
  | 'entertainment'
  | 'lifestyle'
  | 'viral-trending';

export const ALL_CATEGORIES: readonly CategoryId[] = [
  'top-stories',
  'local',
  'district',
  'national',
  'world',
  'markets',
  'business',
  'technology',
  'science',
  'health-medical',
  'politics',
  'sports',
  'entertainment',
  'lifestyle',
  'viral-trending',
];

export interface SourceLink {
  name?: string;
  sourceName?: string;
  /** Headline as published by this source. */
  title?: string;
  url: string;
}

export interface RawItem {
  title: string;
  url: string;
  sourceName: string;
  publishedAt: number;
  categories: CategoryId[];
  summary?: string;
  imageUrl?: string;
  content?: string;
}

export interface Article {
  id: string;
  title: string;
  url?: string;
  summary?: string;
  sourceName?: string;
  sourceLinks: SourceLink[];
  publishedAt: number;
  category?: CategoryId;
  categories?: CategoryId[];
  /** How widely covered the story is right now. See hotStories.ts. */
  heat?: number;
  bookmarked?: boolean;
  imageUrl?: string;
  content?: string;
}

export interface Source {
  id: string;
  name: string;
  language: string;
  category: CategoryId;
  type: 'rss' | 'google-news-search';
  url: string;
  status: 'unverified' | 'verified' | 'disabled';
}
