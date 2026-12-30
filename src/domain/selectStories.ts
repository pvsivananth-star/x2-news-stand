import type { CategoryId } from './types';

interface Selectable {
  sourceName?: string;
  publishedAt: number;
  category?: CategoryId;
  categories?: CategoryId[];
}

export interface SelectionLimits {
  total: number;
  perCategory: number;
  perSourceInCategory: number;
}

/**
 * Keeps the pinned stories, gives every category its newest stories first, spread across publishers, then fills the
 * remaining places with the newest stories overall. The result is ordered newest first.
 */
export function selectStories<T extends Selectable>(stories: readonly T[], limits: SelectionLimits, pinned: readonly T[] = []): T[] {
  const newestFirst = [...stories].sort((a, b) => b.publishedAt - a.publishedAt);
  const byCategory = new Map<CategoryId, T[]>();
  for (const story of newestFirst) {
    const category = story.category ?? story.categories?.[0] ?? 'top-stories';
    const list = byCategory.get(category);
    if (list) list.push(story);
    else byCategory.set(category, [story]);
  }

  const selected = new Set<T>(pinned);
  for (const list of byCategory.values()) {
    const perSource = new Map<string, number>();
    const overflow: T[] = [];
    let taken = 0;
    for (const story of list) {
      if (taken >= limits.perCategory) break;
      const source = story.sourceName ?? '';
      const count = perSource.get(source) ?? 0;
      if (count >= limits.perSourceInCategory) {
        overflow.push(story);
        continue;
      }
      perSource.set(source, count + 1);
      selected.add(story);
      taken += 1;
    }
    for (const story of overflow.slice(0, limits.perCategory - taken)) selected.add(story);
  }

  for (const story of newestFirst) {
    if (selected.size >= limits.total) break;
    selected.add(story);
  }
  return newestFirst.filter((story) => selected.has(story));
}
