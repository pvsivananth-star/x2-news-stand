import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Palette } from '@/src/components/palette';
import { fonts } from '@/src/components/typography';
import { publisherName } from '@/src/domain/hotStories';
import type { SourceLink } from '@/src/domain/types';

interface SourceLinkListProps {
  palette: Palette;
  links: SourceLink[];
  onOpenSource: (url: string) => void;
}

interface SourceLinkRowProps {
  palette: Palette;
  link: SourceLink;
  onOpenSource: (url: string) => void;
}

const SourceLinkRow = memo(({ link, palette, onOpenSource }: SourceLinkRowProps) => {
  const name = publisherName(link.name ?? link.sourceName) || 'Source';
  const handlePress = useCallback(() => onOpenSource(link.url), [link.url, onOpenSource]);

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Open full story from ${name}${link.title ? `: ${link.title}` : ''}`}
      onPress={handlePress}
      style={styles.row}
    >
      <View style={styles.rowText}>
        <Text style={[styles.name, { color: palette.link }]}>{name}</Text>
        {link.title ? (
          <Text style={[styles.title, { color: palette.title }]} numberOfLines={2}>
            {link.title}
          </Text>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={palette.muted} />
    </Pressable>
  );
});
SourceLinkRow.displayName = 'SourceLinkRow';

export const SourceLinkList = memo(({ links, palette, onOpenSource }: SourceLinkListProps) => {
  if (links.length === 0) return null;

  return (
    <View style={styles.list}>
      <Text style={[styles.heading, { color: palette.muted }]}>Open the full story</Text>
      {links.map((link) => (
        <SourceLinkRow key={link.url} link={link} palette={palette} onOpenSource={onOpenSource} />
      ))}
    </View>
  );
});
SourceLinkList.displayName = 'SourceLinkList';

const styles = StyleSheet.create({
  list: {
    marginTop: 2,
  },
  heading: {
    fontSize: 13,
    ...fonts.semiBold,
  },
  row: {
    minHeight: 44,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rowText: {
    flex: 1,
  },
  name: {
    fontSize: 13,
    ...fonts.semiBold,
  },
  title: {
    ...fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 2,
  },
});
