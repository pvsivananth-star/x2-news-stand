import { useCallback, useRef, useState } from 'react';
import { fetchArticleDetails } from '@/src/services/articleDetails';
import type { ArticleDetails } from '@/src/services/articleDetails';
import { isGoogleNewsUrl } from '@/src/services/googleNews';
import type { SourceLink } from '@/src/domain/types';

export type ArticleDetailsState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; details: ArticleDetails; sourceName?: string };

/** Uses the first source with a readable article; throws the first error if none has one. */
async function fetchFirstReadable(
  sources: readonly SourceLink[],
): Promise<{ details: ArticleDetails; sourceName?: string }> {
  let firstError: unknown;
  for (const source of sources.filter(({ url }) => !isGoogleNewsUrl(url))) {
    try {
      const details = await fetchArticleDetails(source.url, source.title);
      return { details, sourceName: source.name ?? source.sourceName };
    } catch (error) {
      firstError ??= error;
    }
  }
  throw firstError ?? new Error('No source with readable article text.');
}

export function useArticleDetails() {
  const [detailsByArticleId, setDetailsByArticleId] = useState<
    Record<string, ArticleDetailsState>
  >({});
  const loadingIds = useRef(new Set<string>());

  const loadArticleDetails = useCallback(
    async (articleId: string, sources: readonly SourceLink[]): Promise<void> => {
      if (detailsByArticleId[articleId]?.status === 'success' || loadingIds.current.has(articleId)) {
        return;
      }

      if (sources.length === 0) {
        setDetailsByArticleId((current) => ({
          ...current,
          [articleId]: { status: 'error', message: 'No original article link is available.' },
        }));
        return;
      }

      loadingIds.current.add(articleId);
      setDetailsByArticleId((current) => ({
        ...current,
        [articleId]: { status: 'loading' },
      }));

      try {
        const { details, sourceName } = await fetchFirstReadable(sources);
        setDetailsByArticleId((current) => ({
          ...current,
          [articleId]: { status: 'success', details, sourceName },
        }));
      } catch (error) {
        setDetailsByArticleId((current) => ({
          ...current,
          [articleId]: {
            status: 'error',
            message: error instanceof Error ? error.message : 'Could not load article details.',
          },
        }));
      } finally {
        loadingIds.current.delete(articleId);
      }
    },
    [detailsByArticleId],
  );

  return { detailsByArticleId, loadArticleDetails };
}
