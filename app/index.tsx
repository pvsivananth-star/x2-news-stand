import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  type ViewToken,
} from 'react-native';
import { ArticleBrowser } from '@/src/components/ArticleBrowser';
import { CategoryPill } from '@/src/components/CategoryPill';
import { FeedPlaceholder } from '@/src/components/FeedPlaceholder';
import { NewsCard } from '@/src/components/NewsCard';
import { getPalette } from '@/src/components/palette';
import { fonts } from '@/src/components/typography';
import { CATEGORY_OPTIONS, FEED_ARTICLES, refreshFeedArticles, type CategoryOption } from '@/src/data/feedData';
import { hotFirst } from '@/src/domain/hotStories';
import type { Article, CategoryId } from '@/src/domain/types';
import { useArticleDetails } from '@/src/hooks/useArticleDetails';
import { useAppSettings } from '@/src/hooks/useAppSettings';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { hydrateSettings } from '@/src/state/appSettings';
import { onBrowserTranslatorReady, translateLongText, translateText } from '@/src/services/translation';

const DEFAULT_CATEGORY: CategoryId = 'top-stories';
/** Stories translated at once, so a long feed does not flood the translator. */
const TRANSLATION_WORKERS = 4;
/** Only stories near the reader are translated: the free services limit how much can be sent. */
const TRANSLATE_AHEAD = 20;
const getItemId = (item: { id: string }): string => item.id;

export default function HomeScreen() {
  const [activeCategory, setActiveCategory] = useState<CategoryId>(DEFAULT_CATEGORY);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [items, setItems] = useState<Article[]>(FEED_ARTICLES);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<number>(Date.now());
  const [selectedSourceUrl, setSelectedSourceUrl] = useState<string | null>(null);
  const [settingsReady, setSettingsReady] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [initialLoading, setInitialLoading] = useState(FEED_ARTICLES.length === 0);
  const refreshTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const { detailsByArticleId, loadArticleDetails } = useArticleDetails();
  const { themeMode } = useAppTheme();
  const router = useRouter();

  const { enabledCategories, refreshIntervalMinutes, translationLanguage } = useAppSettings();
  const visibleCategories = useMemo(
    () => CATEGORY_OPTIONS.filter((option) => enabledCategories[option.id] !== false),
    [enabledCategories],
  );
  const [translatedArticleMap, setTranslatedArticleMap] = useState<Record<string, { title: string; summary: string }>>({});
  const [translationRetry, setTranslationRetry] = useState(0);
  const [translationFailed, setTranslationFailed] = useState(false);
  const [translateLimit, setTranslateLimit] = useState(TRANSLATE_AHEAD);
  const [translatedDetailMap, setTranslatedDetailMap] = useState<Record<string, string>>({});
  const translationCacheRef = useRef<Map<string, string>>(new Map());
  const detailTranslationQueueRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    translationCacheRef.current.clear();
    detailTranslationQueueRef.current.clear();
    setTranslationFailed(false);
    setTranslatedArticleMap({});
    setTranslatedDetailMap({});
  }, [translationLanguage]);

  useEffect(() => onBrowserTranslatorReady(() => setTranslationRetry((count) => count + 1)), []);

  const palette = getPalette(themeMode);

  const refreshFeed = useCallback(async (options?: { force?: boolean; silent?: boolean }) => {
    if (isRefreshing) {
      return;
    }

    if (options?.force || !options?.silent) {
      setIsRefreshing(true);
    }

    try {
      const refreshed = await refreshFeedArticles();
      if (refreshed.length > 0) {
        setItems(refreshed);
        setLastRefreshedAt(Date.now());
      }
    } finally {
      setInitialLoading(false);
      if (options?.force || !options?.silent) {
        setIsRefreshing(false);
      }
    }
  }, [isRefreshing]);

  const restartRefreshTimer = useCallback(() => {
    if (refreshTimerRef.current) {
      clearInterval(refreshTimerRef.current);
    }

    refreshTimerRef.current = setInterval(() => {
      void refreshFeed({ silent: true });
    }, Math.max(1, refreshIntervalMinutes) * 60 * 1000);
  }, [refreshIntervalMinutes, refreshFeed]);

  const translateTextSnapshot = useCallback(async (value: string): Promise<string> => {
    const cleanText = value?.trim() ?? '';
    if (!cleanText || !translationLanguage) {
      return value;
    }

    const cacheKey = `${translationLanguage}:${cleanText}`;
    const cached = translationCacheRef.current.get(cacheKey);
    if (cached !== undefined) {
      return cached;
    }

    try {
      const translated = await translateText(cleanText, translationLanguage);
      setTranslationFailed(translated === null);
      if (translated === null) {
        return value;
      }
      if (translated !== cleanText) {
        translationCacheRef.current.set(cacheKey, translated);
      }
      return translated;
    } catch {
      return value;
    }
  }, [translationLanguage]);

  const translateArticle = useCallback(async (article: Article): Promise<Article> => {
    if (!translationLanguage) {
      return article;
    }

    const titleText = article.title?.trim() ?? '';
    const summaryText = article.summary?.trim() || article.content?.trim() || '';

    try {
      const [translatedTitle, translatedSummary] = await Promise.all([
        titleText ? translateTextSnapshot(titleText) : Promise.resolve(titleText),
        summaryText ? translateTextSnapshot(summaryText) : Promise.resolve(summaryText),
      ]);

      return {
        ...article,
        title: translatedTitle || article.title,
        summary: translatedSummary || article.summary,
        content: translatedSummary || article.content,
      };
    } catch {
      return article;
    }
  }, [translationLanguage, translateTextSnapshot]);

  useEffect(() => {
    if (!translationLanguage) {
      return;
    }

    const detailTasks = Object.entries(detailsByArticleId).map(async ([articleId, detailState]) => {
      if (detailState.status !== 'success' || !detailState.details.summary || detailTranslationQueueRef.current.has(articleId)) {
        return;
      }

      detailTranslationQueueRef.current.add(articleId);
      try {
        const translated = await translateLongText(detailState.details.summary, translateTextSnapshot);
        setTranslatedDetailMap((current) => ({
          ...current,
          [articleId]: translated,
        }));
      } finally {
        detailTranslationQueueRef.current.delete(articleId);
      }
    });

    void Promise.allSettled(detailTasks);
  }, [detailsByArticleId, translationLanguage, translateTextSnapshot, translationRetry]);

  useEffect(() => {
    void hydrateSettings().then(() => {
      setSettingsReady(true);
    });
    void refreshFeed({ silent: true });
  }, []);

  useEffect(() => {
    if (visibleCategories.length === 0) {
      setActiveCategory(DEFAULT_CATEGORY);
      return;
    }

    const activeIsVisible = visibleCategories.some((option) => option.id === activeCategory);
    if (!activeIsVisible) {
      setActiveCategory(visibleCategories[0].id);
    }
  }, [activeCategory, visibleCategories]);

  useEffect(() => {
    restartRefreshTimer();
    return () => {
      if (refreshTimerRef.current) {
        clearInterval(refreshTimerRef.current);
      }
    };
  }, [restartRefreshTimer]);

  const filteredItems = useMemo(
    () => items.filter((item) => {
      const categories = item.categories ?? [item.category ?? 'top-stories'];
      const categoryAllowed = categories.some((category) => enabledCategories[category] ?? true);

      if (!categoryAllowed) {
        return false;
      }

      return activeCategory === 'top-stories'
        ? true
        : categories.includes(activeCategory);
    }),
    [items, activeCategory, enabledCategories],
  );

  const { stories, hotCount } = useMemo(() => hotFirst(filteredItems), [filteredItems]);

  useEffect(() => {
    if (!translationLanguage) {
      return;
    }

    let cancelled = false;
    const queue = stories.slice(0, translateLimit).values();
    const translateNext = async (): Promise<void> => {
      for (const article of queue) {
        if (cancelled) return;
        const translated = await translateArticle(article);
        if (cancelled) return;
        const next = { title: translated.title, summary: translated.summary ?? '' };
        setTranslatedArticleMap((current) => {
          const known = current[article.id];
          return known?.title === next.title && known.summary === next.summary
            ? current
            : { ...current, [article.id]: next };
        });
      }
    };
    for (let worker = 0; worker < TRANSLATION_WORKERS; worker += 1) void translateNext();

    return () => {
      cancelled = true;
    };
  }, [stories, translateLimit, translationLanguage, translateArticle, translationRetry]);

  const selectCategory = useCallback((id: CategoryId) => {
    setActiveCategory(id);
    setTranslateLimit(TRANSLATE_AHEAD);
  }, []);
  const handleViewableChange = useCallback(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const last = viewableItems[viewableItems.length - 1]?.index ?? 0;
    // Grows in steps, so scrolling does not restart translation for every story.
    setTranslateLimit((current) => (last + TRANSLATE_AHEAD / 2 > current ? last + TRANSLATE_AHEAD : current));
  }, []);

  const loadDetails = useCallback(
    (article: Article) => void loadArticleDetails(article.id, article.sourceLinks),
    [loadArticleDetails],
  );

  const expandArticle = useCallback((article: Article) => {
    setExpandedIds((current) => ({ ...current, [article.id]: true }));
    loadDetails(article);
  }, [loadDetails]);

  const isLoadingFeed = items.length === 0 && (initialLoading || isRefreshing);
  const placeholderStatus = !settingsReady || isLoadingFeed ? 'loading' : items.length === 0 ? 'failed' : 'empty';
  const updatedLabel = isLoadingFeed
    ? 'Loading…'
    : items.length === 0
      ? 'Not updated'
      : `Updated ${new Date(lastRefreshedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  const translationLabel = translationFailed ? 'Translation unavailable' : 'Translated';
  const statusLabel = translationLanguage ? `${updatedLabel} · ${translationLabel}` : updatedLabel;
  const showRefreshSpinner = isRefreshing || isLoadingFeed;
  const retryFeed = useCallback(() => void refreshFeed(), [refreshFeed]);

  const openSettings = useCallback(() => router.push('/settings'), [router]);
  const handlePullToRefresh = useCallback(() => {
    void refreshFeed({ force: true });
    restartRefreshTimer();
  }, [refreshFeed, restartRefreshTimer]);
  const renderCategory = useCallback(({ item }: { item: CategoryOption }) => (
    <CategoryPill
      id={item.id}
      label={item.label}
      active={activeCategory === item.id}
      palette={palette}
      onSelect={selectCategory}
    />
  ), [activeCategory, palette]);
  const closeSource = useCallback(() => setSelectedSourceUrl(null), []);

  const renderArticle = useCallback(({ item, index }: { item: Article; index: number }) => {
    const translatedArticle = translatedArticleMap[item.id]
      ? {
          ...item,
          title: translatedArticleMap[item.id].title || item.title,
          // Without a summary of its own, the text is the headline again: keep the summary empty.
          summary: item.summary?.trim() ? translatedArticleMap[item.id].summary || item.summary : item.summary,
          content: translatedArticleMap[item.id].summary || item.content,
        }
      : item;

    const articleDetails = detailsByArticleId[item.id];
    const translatedDetails = articleDetails?.status === 'success' && translatedDetailMap[item.id]
      ? {
          ...articleDetails,
          details: {
            ...articleDetails.details,
            summary: translatedDetailMap[item.id],
          },
        }
      : articleDetails;

    return (
      <NewsCard
        article={translatedArticle}
        rank={index < hotCount ? index + 1 : undefined}
        heading={index === 0 && hotCount > 0 ? 'Hot today' : index === hotCount ? 'More news' : undefined}
        expanded={Boolean(expandedIds[item.id])}
        details={translatedDetails}
        palette={palette}
        onExpand={expandArticle}
        onRetryDetails={loadDetails}
        onOpenSource={setSelectedSourceUrl}
      />
    );
  }, [detailsByArticleId, expandArticle, expandedIds, hotCount, loadDetails, palette, translatedArticleMap, translatedDetailMap]);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: palette.surface }]}>
      <StatusBar
        backgroundColor={palette.surface}
        barStyle={themeMode === 'dark' ? 'light-content' : 'dark-content'}
      />

      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open settings"
          onPress={openSettings}
          style={[styles.iconButton, { backgroundColor: palette.soft }]}
        >
          <Ionicons name="settings-outline" size={21} color={palette.title} />
        </Pressable>

        <View style={styles.titleWrap}>
          <Text style={[styles.title, { color: palette.title }]} numberOfLines={1}>X2 News</Text>
          <Text style={[styles.status, { color: palette.muted }]} numberOfLines={1}>{statusLabel}</Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Refresh feeds"
          accessibilityState={{ busy: showRefreshSpinner }}
          onPress={retryFeed}
          disabled={showRefreshSpinner}
          style={[styles.iconButton, { backgroundColor: palette.soft }]}
        >
          {showRefreshSpinner ? (
            <ActivityIndicator size="small" color={palette.accent} />
          ) : (
            <Ionicons name="refresh" size={22} color={palette.title} />
          )}
        </Pressable>
      </View>

      <FlatList
        key={activeCategory}
        style={styles.feed}
        data={stories}
        keyExtractor={getItemId}
        contentContainerStyle={styles.feedList}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handlePullToRefresh}
            tintColor={palette.accent}
            colors={[palette.accent]}
          />
        }
        renderItem={renderArticle}
        onViewableItemsChanged={handleViewableChange}
        removeClippedSubviews={false}
        ListEmptyComponent={
          <FeedPlaceholder status={placeholderStatus} palette={palette} onRetry={retryFeed} />
        }
      />

      <View style={[styles.categoryBar, { backgroundColor: palette.surface, borderTopColor: palette.border }]}>
        <FlatList
          data={visibleCategories}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryList}
          keyExtractor={getItemId}
          renderItem={renderCategory}
        />
      </View>

      <ArticleBrowser url={selectedSourceUrl} onClose={closeSource} palette={palette} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  titleWrap: {
    flex: 1,
  },
  title: {
    fontSize: 24,
    ...fonts.bold,
    lineHeight: 29,
  },
  status: {
    ...fonts.regular,
    fontSize: 13,
    lineHeight: 18,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feed: {
    flex: 1,
  },
  feedList: {
    paddingHorizontal: 14,
    paddingBottom: 12,
  },
  categoryBar: {
    borderTopWidth: 1,
    paddingVertical: 8,
  },
  categoryList: {
    paddingLeft: 16,
    paddingRight: 8,
  },
});
