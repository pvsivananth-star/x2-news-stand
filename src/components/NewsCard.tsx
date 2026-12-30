import { memo, useCallback, useState } from 'react';
import { ActivityIndicator, Image, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { IconButton } from '@/src/components/IconButton';
import type { Palette } from '@/src/components/palette';
import { SelectableText } from '@/src/components/SelectableText';
import { SourceLinkList } from '@/src/components/SourceLinkList';
import { fonts } from '@/src/components/typography';
import { publisherName, publisherOf } from '@/src/domain/hotStories';
import type { Article } from '@/src/domain/types';
import type { ArticleDetailsState } from '@/src/hooks/useArticleDetails';

interface NewsCardProps {
  article: Article;
  expanded: boolean;
  /** Position in the hot list, from 1. */
  rank?: number;
  /** Section title shown above this story. */
  heading?: string;
  details?: ArticleDetailsState;
  palette: Palette;
  onExpand: (article: Article) => void;
  onRetryDetails: (article: Article) => void;
  onOpenSource: (url: string) => void;
}

const COLLAPSED_STATE = { expanded: false };

function formatRelativeTime(timestamp: number): string {
  const diffMinutes = Math.max(1, Math.round((Date.now() - timestamp) / 60000));
  if (diffMinutes < 60) return `${diffMinutes}m`;

  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h`;

  return `${Math.round(diffHours / 24)}d`;
}

function countOtherSources(article: Article): number {
  const lead = publisherOf(article.sourceName);
  const names = article.sourceLinks.map((link) => publisherOf(link.name ?? link.sourceName));
  return new Set(names.filter((name) => name !== lead)).size;
}

const NewsCardComponent = ({
  article,
  expanded,
  rank,
  heading,
  details,
  palette,
  onExpand,
  onRetryDetails,
  onOpenSource,
}: NewsCardProps) => {
  const primaryUrl = article.sourceLinks[0]?.url ?? article.url;
  const primaryName = publisherName(article.sourceName) || 'Source';
  const otherSources = countOtherSources(article);
  const description = article.summary?.trim() ?? '';
  const loaded = details?.status === 'success' ? details : undefined;
  const summary = loaded?.details.summary ?? (description || article.content || '');
  const imageUrl = loaded?.details.imageUrl ?? article.imageUrl;
  const publishedLabel = formatRelativeTime(article.publishedAt);
  const titleStyle = [styles.title, { color: palette.title }];
  const bodyStyle = [styles.body, { color: palette.body }];

  const handleExpand = useCallback(() => onExpand(article), [article, onExpand]);
  const handleRetry = useCallback(() => onRetryDetails(article), [article, onRetryDetails]);
  const [linksVisible, setLinksVisible] = useState(false);
  const hasSeveralLinks = article.sourceLinks.length > 1;
  const handleLinkPress = useCallback(() => {
    if (hasSeveralLinks) setLinksVisible((visible) => !visible);
    else if (primaryUrl) onOpenSource(primaryUrl);
  }, [hasSeveralLinks, onOpenSource, primaryUrl]);
  const handleSelectSource = useCallback((url: string) => {
    setLinksVisible(false);
    onOpenSource(url);
  }, [onOpenSource]);
  const handleShare = useCallback(() => {
    void Share.share({ message: [article.title, primaryUrl].filter(Boolean).join('\n'), url: primaryUrl });
  }, [article.title, primaryUrl]);

  return (
    <View style={[styles.story, { borderBottomColor: palette.border }]}>
      {heading ? (
        <Text accessibilityRole="header" style={[styles.heading, { color: palette.title }]}>
          {heading}
        </Text>
      ) : null}
      <View style={styles.metaRow}>
        {rank ? (
          <Text
            accessibilityLabel={`Hot story number ${rank}`}
            style={[styles.rank, { backgroundColor: palette.accent, color: palette.onAccent }]}
          >
            {rank}
          </Text>
        ) : null}
        <Text style={[styles.source, { color: palette.link }]} numberOfLines={1}>
          {primaryName}
        </Text>
        <Text style={[styles.meta, { color: palette.muted }]} numberOfLines={1}>
          {otherSources > 0
            ? `${publishedLabel} · +${otherSources} ${otherSources === 1 ? 'source' : 'sources'}`
            : publishedLabel}
        </Text>
        <View style={styles.actions}>
          <IconButton
            name="link-outline"
            label={hasSeveralLinks ? 'Choose a publisher to open' : `Open original story from ${primaryName}`}
            role={hasSeveralLinks ? 'button' : 'link'}
            color={palette.link}
            onPress={handleLinkPress}
          />
          <IconButton
            name="share-social-outline"
            label="Share article"
            role="button"
            color={palette.link}
            onPress={handleShare}
          />
        </View>
      </View>

      {hasSeveralLinks && linksVisible ? (
        <SourceLinkList links={article.sourceLinks} palette={palette} onOpenSource={handleSelectSource} />
      ) : null}

      {!expanded ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={article.title}
          accessibilityHint="Shows the summary"
          accessibilityState={COLLAPSED_STATE}
          onPress={handleExpand}
        >
          <Text style={titleStyle}>{article.title}</Text>
          {description ? (
            <Text style={bodyStyle} numberOfLines={3}>
              {description}
            </Text>
          ) : null}
        </Pressable>
      ) : (
        <View>
          <SelectableText value={article.title} style={titleStyle} />
          {imageUrl ? (
            <Image
              source={{ uri: imageUrl }}
              style={[styles.image, { backgroundColor: palette.soft }]}
              resizeMode="cover"
            />
          ) : null}

          {details?.status === 'loading' ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color={palette.accent} />
              <Text style={[styles.meta, { color: palette.muted }]}>Loading summary…</Text>
            </View>
          ) : details?.status === 'error' && !description ? (
            <View>
              <Text style={bodyStyle}>No summary is available for this story. Use the link icon to read it.</Text>
              <Pressable accessibilityRole="button" onPress={handleRetry} style={styles.retryButton}>
                <Text style={[styles.retry, { color: palette.link }]}>Try again</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <Text style={[styles.label, { color: palette.muted }]}>
                {loaded ? `Summary from ${publisherName(loaded.sourceName) || primaryName}` : `Feed text from ${primaryName}`}
              </Text>
              <SelectableText value={summary} style={bodyStyle} />
            </>
          )}
        </View>
      )}
    </View>
  );
};

export const NewsCard = memo(NewsCardComponent);

const styles = StyleSheet.create({
  heading: {
    fontSize: 22,
    ...fonts.bold,
    lineHeight: 30,
    marginTop: 12,
  },
  rank: {
    minWidth: 24,
    borderRadius: 12,
    overflow: 'hidden',
    paddingHorizontal: 6,
    paddingVertical: 2,
    fontSize: 13,
    ...fonts.bold,
    textAlign: 'center',
  },
  story: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 8,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actions: {
    flexDirection: 'row',
    marginLeft: 'auto',
    marginRight: -12,
  },
  source: {
    fontSize: 13,
    ...fonts.semiBold,
    flexShrink: 1,
  },
  meta: {
    ...fonts.regular,
    flexShrink: 0,
    fontSize: 13,
    lineHeight: 18,
  },
  title: {
    fontSize: 20,
    ...fonts.semiBold,
    lineHeight: 28,
    marginBottom: 6,
  },
  body: {
    ...fonts.regular,
    fontSize: 16,
    lineHeight: 25,
    marginBottom: 8,
  },
  label: {
    fontSize: 13,
    ...fonts.semiBold,
    marginBottom: 4,
  },
  image: {
    width: '100%',
    height: 200,
    borderRadius: 8,
    marginTop: 2,
    marginBottom: 10,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
  },
  retryButton: {
    minHeight: 44,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  retry: {
    fontSize: 14,
    ...fonts.semiBold,
  },
});
