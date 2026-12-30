import { useFocusEffect, useRouter } from 'expo-router';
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
} from 'react-native';
import { ArticleBrowser } from '@/src/components/ArticleBrowser';
import { CategoryPill } from '@/src/components/CategoryPill';
import { FeedPlaceholder } from '@/src/components/FeedPlaceholder';
import { NewsCard } from '@/src/components/NewsCard';
import { getPalette } from '@/src/components/palette';
import { CATEGORY_OPTIONS, FEED_ARTICLES, refreshFeedArticles, type CategoryOption } from '@/src/data/feedData';
import type { Article, CategoryId } from '@/src/domain/types';
import { useArticleDetails } from '@/src/hooks/useArticleDetails';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { appSettings, DEFAULT_CATEGORY_STATE, hydrateSettings } from '@/src/state/appSettings';
import { translateText } from '@/src/services/translation';

const DEFAULT_CATEGORY: CategoryId = 'top-stories';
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

  const enabledCategories = appSettings.enabledCategories ?? DEFAULT_CATEGORY_STATE;
  const visibleCategories = useMemo(
    () => CATEGORY_OPTIONS.filter((option) => enabledCategories[option.id] !== false),
    [enabledCategories],
  );
  const translationLanguage = appSettings.translationLanguage ?? '';
  const [translatedArticleMap, setTranslatedArticleMap] = useState<Record<string, { title: string; summary: string }>>({});
  const [translatedDetailMap, setTranslatedDetailMap] = useState<Record<string, string>>({});
  const translationCacheRef = useRef<Map<string, string>>(new Map());
  const articleTranslationQueueRef = useRef<Set<string>>(new Set());
  const detailTranslationQueueRef = useRef<Set<string>>(new Set());
  const translationExecutionRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    translationCacheRef.current.clear();
    articleTranslationQueueRef.current.clear();
    detailTranslationQueueRef.current.clear();
    setTranslatedArticleMap({});
    setTranslatedDetailMap({});
  }, [translationLanguage]);

  useFocusEffect(
    useCallback(() => {
      void hydrateSettings();
    }, []),
  );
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
    }, Math.max(1, appSettings.refreshIntervalMinutes) * 60 * 1000);
  }, [appSettings.refreshIntervalMinutes, refreshFeed]);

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
      translationExecutionRef.current.clear();
      return;
    }

    const pendingArticleIds = new Set(items.map((article) => article.id));
    const articleTasks = items.map(async (article) => {
      if (articleTranslationQueueRef.current.has(article.id)) {
        return;
      }

      articleTranslationQueueRef.current.add(article.id);
      translationExecutionRef.current.add(article.id);

      try {
        const translated = await translateArticle(article);
        setTranslatedArticleMap((current) => ({
          ...current,
          [article.id]: {
            title: translated.title ?? article.title,
            summary: translated.summary ?? translated.content ?? article.summary ?? '',
          },
        }));
      } finally {
        articleTranslationQueueRef.current.delete(article.id);
        translationExecutionRef.current.delete(article.id);
        pendingArticleIds.delete(article.id);
      }
    });

    void Promise.allSettled(articleTasks);
  }, [items, translationLanguage, translateArticle]);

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
        const translated = await translateTextSnapshot(detailState.details.summary);
        setTranslatedDetailMap((current) => ({
          ...current,
          [articleId]: translated,
        }));
      } finally {
        detailTranslationQueueRef.current.delete(articleId);
      }
    });

    void Promise.allSettled(detailTasks);
  }, [detailsByArticleId, translationLanguage, translateTextSnapshot]);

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
  const statusLabel = translationLanguage ? `${updatedLabel} · Translated` : updatedLabel;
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
      onSelect={setActiveCategory}
    />
  ), [activeCategory, palette]);
  const closeSource = useCallback(() => setSelectedSourceUrl(null), []);

  const renderArticle = useCallback(({ item }: { item: Article }) => {
    const translatedArticle = translatedArticleMap[item.id]
      ? {
          ...item,
          title: translatedArticleMap[item.id].title || item.title,
          summary: translatedArticleMap[item.id].summary || item.summary,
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
        expanded={Boolean(expandedIds[item.id])}
        details={translatedDetails}
        palette={palette}
        onExpand={expandArticle}
        onRetryDetails={loadDetails}
        onOpenSource={setSelectedSourceUrl}
      />
    );
  }, [detailsByArticleId, expandArticle, expandedIds, loadDetails, palette, translatedArticleMap, translatedDetailMap]);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: palette.surface }]}>
      <StatusBar barStyle={themeMode === 'dark' ? 'light-content' : 'dark-content'} />

      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open settings"
          onPress={openSettings}
          style={[styles.iconButton, { backgroundColor: palette.soft }]}
        >
          <Text style={[styles.iconText, { color: palette.title }]}>☰</Text>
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
            <Text style={[styles.iconText, { color: palette.title }]}>↻</Text>
          )}
        </Pressable>
      </View>

      <FlatList
        key={activeCategory}
        style={styles.feed}
        data={filteredItems}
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
    fontSize: 22,
    fontWeight: '800',
  },
  status: {
    fontSize: 13,
    marginTop: 1,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: {
    fontSize: 20,
    fontWeight: '700',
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
