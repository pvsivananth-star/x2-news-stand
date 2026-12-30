import { useCallback, useRef } from 'react';
import { Modal, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import WebView, { type WebViewProps } from 'react-native-webview';
import type { Palette } from '@/src/components/palette';

interface ArticleBrowserProps {
  url: string | null;
  onClose: () => void;
  palette: Palette;
}

type NavigationHandler = NonNullable<WebViewProps['onShouldStartLoadWithRequest']>;

function parseWebUrl(value: string): URL | null {
  try {
    const parsed = new URL(value);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed : null;
  } catch {
    return null;
  }
}

/** Ignores http/https and www/mobile variants, which publishers redirect between. */
const siteOf = (url: URL): string => url.hostname.replace(/^(?:www|m|mobile|amp)\./, '');

const isGoogleHost = (host: string): boolean => host === 'google.com' || host.endsWith('.google.com');

export function ArticleBrowser({ url, onClose, palette }: ArticleBrowserProps) {
  // Google News links redirect to the publisher, so the first publisher reached becomes the allowed site.
  const redirect = useRef<{ from: string; site: string } | null>(null);
  const handleNavigation = useCallback<NavigationHandler>(
    (request) => {
      if (!url) return false;
      const article = parseWebUrl(url);
      const next = parseWebUrl(request.url);
      if (!article || !next) return request.url === url;
      if (siteOf(next) === siteOf(article)) return true;
      if (article.hostname !== 'news.google.com') return false;
      if (redirect.current?.from === url) return siteOf(next) === redirect.current.site;
      if (request.isTopFrame === false) return false;
      if (!isGoogleHost(next.hostname)) redirect.current = { from: url, site: siteOf(next) };
      return true;
    },
    [url],
  );

  return (
    <Modal visible={url !== null} animationType="slide" transparent={false} onRequestClose={onClose}>
      <SafeAreaView style={[styles.fill, { backgroundColor: palette.background }]}>
        {url ? (
          <WebView
            source={{ uri: url }}
            startInLoadingState
            style={styles.fill}
            onShouldStartLoadWithRequest={handleNavigation}
          />
        ) : null}

        <View style={styles.footer}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close story"
            onPress={onClose}
            style={[styles.closeButton, { backgroundColor: palette.soft, borderColor: palette.border }]}
          >
            <Text style={[styles.closeText, { color: palette.title }]}>✕</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 22,
    alignItems: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.12)',
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  closeText: {
    fontSize: 18,
    fontWeight: '800',
    lineHeight: 18,
  },
});
