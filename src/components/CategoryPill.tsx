import { memo, useCallback } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import type { Palette } from '@/src/components/palette';
import { fonts } from '@/src/components/typography';
import type { CategoryId } from '@/src/domain/types';

interface CategoryPillProps {
  id: CategoryId;
  label: string;
  active: boolean;
  palette: Palette;
  onSelect: (id: CategoryId) => void;
}

export const CategoryPill = memo(({ id, label, active, palette, onSelect }: CategoryPillProps) => {
  const handlePress = useCallback(() => onSelect(id), [id, onSelect]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Filter by ${label}`}
      accessibilityState={{ selected: active }}
      onPress={handlePress}
      style={[styles.pill, { backgroundColor: active ? palette.accent : palette.soft }]}
    >
      <Text style={[styles.label, { color: active ? palette.onAccent : palette.body }]}>{label}</Text>
    </Pressable>
  );
});
CategoryPill.displayName = 'CategoryPill';

const styles = StyleSheet.create({
  pill: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 22,
    marginRight: 8,
  },
  label: {
    fontSize: 14,
    ...fonts.semiBold,
  },
});
