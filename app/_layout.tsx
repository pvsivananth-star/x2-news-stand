import { HindMadurai_400Regular } from '@expo-google-fonts/hind-madurai/400Regular';
import { HindMadurai_500Medium } from '@expo-google-fonts/hind-madurai/500Medium';
import { HindMadurai_600SemiBold } from '@expo-google-fonts/hind-madurai/600SemiBold';
import { HindMadurai_700Bold } from '@expo-google-fonts/hind-madurai/700Bold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { getPalette } from '@/src/components/palette';
import { useAppTheme } from '@/src/hooks/useAppTheme';

const FONT_FILES = {
  HindMadurai_400Regular,
  HindMadurai_500Medium,
  HindMadurai_600SemiBold,
  HindMadurai_700Bold,
};
const SCREEN_OPTIONS = { headerShown: false };

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  const { themeMode } = useAppTheme();
  const palette = getPalette(themeMode);

  // If a font fails to load, the app still opens with the system font.
  if (!fontsLoaded && !fontError) {
    return (
      <View style={[styles.loading, { backgroundColor: palette.surface }]}>
        <ActivityIndicator accessibilityLabel="Loading" color={palette.accent} />
      </View>
    );
  }
  return <Stack screenOptions={SCREEN_OPTIONS} />;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
