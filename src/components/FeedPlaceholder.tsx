import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Palette } from '@/src/components/palette';
import { fonts } from '@/src/components/typography';

export type FeedPlaceholderStatus = 'loading' | 'failed' | 'empty';

interface FeedPlaceholderProps {
  status: FeedPlaceholderStatus;
  palette: Palette;
  onRetry: () => void;
}

const SKELETON_CARDS = [0, 1, 2] as const;

export function FeedPlaceholder({ status, palette, onRetry }: FeedPlaceholderProps) {
  if (status === 'loading') {
    const bar = { backgroundColor: palette.soft };
    return (
      <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading the latest news">
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={palette.accent} />
          <Text style={[styles.loadingText, { color: palette.title }]}>Loading the latest news…</Text>
        </View>
        {SKELETON_CARDS.map((card) => (
          <View key={card} style={styles.skeletonCard}>
            <View style={[styles.titleBar, bar]} />
            <View style={[styles.titleBar, styles.shortBar, bar]} />
            <View style={[styles.bodyBar, bar]} />
            <View style={[styles.bodyBar, bar]} />
            <View style={[styles.bodyBar, styles.shortBar, bar]} />
          </View>
        ))}
      </View>
    );
  }

  const failed = status === 'failed';
  return (
    <View style={[styles.message, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      <Text style={[styles.messageTitle, { color: palette.title }]}>
        {failed ? 'Could not load news' : 'No stories in this view'}
      </Text>
      <Text style={[styles.messageBody, { color: palette.body }]}>
        {failed
          ? 'Check your connection and try again.'
          : 'Try another category or turn a feed back on in Settings.'}
      </Text>
      {failed ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Try loading news again"
          onPress={onRetry}
          style={[styles.retryButton, { backgroundColor: palette.soft }]}
        >
          <Text style={[styles.retryText, { color: palette.title }]}>Try again</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 20,
  },
  loadingText: {
    fontSize: 16,
    ...fonts.semiBold,
  },
  skeletonCard: {
    paddingVertical: 14,
  },
  titleBar: {
    height: 22,
    borderRadius: 6,
    marginBottom: 10,
  },
  bodyBar: {
    height: 13,
    borderRadius: 5,
    marginBottom: 8,
  },
  shortBar: {
    width: '60%',
  },
  message: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
    marginTop: 28,
  },
  messageTitle: {
    fontSize: 20,
    ...fonts.semiBold,
    marginBottom: 8,
  },
  messageBody: {
    ...fonts.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  retryButton: {
    minHeight: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
  },
  retryText: {
    fontSize: 15,
    ...fonts.semiBold,
  },
});
