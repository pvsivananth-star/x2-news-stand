import type { TextStyle } from 'react-native';

/**
 * Hind Madurai draws Latin and Tamil as one matching set. Each weight is its own font file, so
 * styles use these entries and never `fontWeight`, which would fake a second layer of bold.
 */
const face = (fontFamily: string): Pick<TextStyle, 'fontFamily' | 'includeFontPadding'> => ({
  fontFamily,
  includeFontPadding: false,
});

export const fonts = {
  regular: face('HindMadurai_400Regular'),
  medium: face('HindMadurai_500Medium'),
  semiBold: face('HindMadurai_600SemiBold'),
  bold: face('HindMadurai_700Bold'),
};
