import { Platform, type StyleProp, StyleSheet, Text, TextInput, type TextStyle } from 'react-native';

interface SelectableTextProps {
  value: string;
  style: StyleProp<TextStyle>;
}

/** iOS can only copy a whole <Text>, so a read-only input is used there to allow selecting part of it. */
export function SelectableText({ value, style }: SelectableTextProps) {
  if (Platform.OS === 'ios') {
    return <TextInput value={value} editable={false} multiline scrollEnabled={false} style={[styles.input, style]} />;
  }
  return (
    <Text selectable style={style}>
      {value}
    </Text>
  );
}

const styles = StyleSheet.create({
  input: {
    padding: 0,
    paddingTop: 0,
  },
});
