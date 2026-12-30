import { memo, useCallback, useState } from 'react';
import { ActivityIndicator, Image, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { IconButton } from '@/src/components/IconButton';
import type { Palette } from '@/src/components/palette';
import { SelectableText } from '@/src/components/SelectableText';
import { SourceLinkList } from '@/src/components/SourceLinkList';
import type { Article } from '@/src/domain/types';
import type { ArticleDetailsState } from '@/src/hooks/useArticleDetails';

interface NewsCardProps {
  article: Article;
  expanded: boolean;
  details?: ArticleDetailsState;
  palette: Palette;
  onExpand: (article: Article) => void;
  onRetryDetails: (article: Article) => void;
  onOpenSource: (url: string) => void;
}

const COLLAPSED_STATE = { expanded: false };

function formatRelativeTime(timestamp: number): string {
  const diffMinutes = Math.max(1, Math.round((Date.now() - timestamp) / 60000));
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  return `${Math.round(diffHours / 24)}d ago`;
}

function countOtherSources(article: Article): number {
  const names = article.sourceLinks.map((link) => link.name ?? link.sourceName);
  return new Set(names.filter((name) => name !== article.sourceName)).size;
}

const NewsCardComponent = ({
  article,
  expanded,
  details,
  palette,
  onExpand,
  onRetryDetails,
  onOpenSource,
}: NewsCardProps) => {
  const primaryUrl = article.sourceLinks[0]?.url ?? article.url;
  const primaryName = article.sourceName || 'Source';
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
      <View style={styles.metaRow}>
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
              <Text style={bodyStyle}>This publisher does not provide a summary. Use the link icon to read the full story.</Text>
              <Pressable accessibilityRole="button" onPress={handleRetry} style={styles.retryButton}>
                <Text style={[styles.retry, { color: palette.link }]}>Try again</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <Text style={[styles.label, { color: palette.muted }]}>
                {loaded ? `Summary from ${loaded.sourceName ?? primaryName}` : `Feed text from ${primaryName}`}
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
  story: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 6,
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
    fontWeight: '700',
    flexShrink: 1,
  },
  meta: {
    fontSize: 13,
    lineHeight: 18,
  },
  title: {
    fontSize: 19,
    fontWeight: '700',
    lineHeight: 26,
    marginBottom: 6,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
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
    fontWeight: '600',
  },
});
