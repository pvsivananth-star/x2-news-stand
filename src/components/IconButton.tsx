import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet } from 'react-native';

interface IconButtonProps {
  name: ComponentProps<typeof Ionicons>['name'];
  label: string;
  role: 'button' | 'link';
  color: string;
  onPress: () => void;
}

export function IconButton({ name, label, role, color, onPress }: IconButtonProps) {
  return (
    <Pressable accessibilityRole={role} accessibilityLabel={label} onPress={onPress} style={styles.button}>
      <Ionicons name={name} size={20} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
