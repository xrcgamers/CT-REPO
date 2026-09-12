import type { TextStyle } from 'react-native';

import {
  fontFamily,
  fontFamilyMedium,
} from './tokens';

type TypographyToken =
  | 'display'
  | 'titleLarge'
  | 'title'
  | 'headline'
  | 'body'
  | 'bodyMedium'
  | 'label'
  | 'caption'
  | 'button'
  | 'pageTitle'
  | 'sectionTitle'
  | 'cardTitle'
  | 'secondary'
  | 'status';

const display: TextStyle = {
  fontFamily: fontFamilyMedium,
  fontSize: 32,
  lineHeight: 38,
  fontWeight: '700',
  letterSpacing: -0.45,
};

const titleLarge: TextStyle = {
  fontFamily: fontFamilyMedium,
  fontSize: 28,
  lineHeight: 34,
  fontWeight: '700',
  letterSpacing: -0.35,
};

const title: TextStyle = {
  fontFamily: fontFamilyMedium,
  fontSize: 21,
  lineHeight: 27,
  fontWeight: '700',
  letterSpacing: -0.18,
};

const headline: TextStyle = {
  fontFamily: fontFamilyMedium,
  fontSize: 17,
  lineHeight: 22,
  fontWeight: '600',
};

const body: TextStyle = {
  fontFamily,
  fontSize: 16,
  lineHeight: 23,
  fontWeight: '400',
};

const bodyMedium: TextStyle = {
  fontFamily: fontFamilyMedium,
  fontSize: 16,
  lineHeight: 23,
  fontWeight: '500',
};

const label: TextStyle = {
  fontFamily: fontFamilyMedium,
  fontSize: 13,
  lineHeight: 18,
  fontWeight: '600',
};

const caption: TextStyle = {
  fontFamily,
  fontSize: 12,
  lineHeight: 16,
  fontWeight: '400',
};

const button: TextStyle = {
  fontFamily: fontFamilyMedium,
  fontSize: 16,
  lineHeight: 20,
  fontWeight: '600',
};

const pageTitle: TextStyle = {
  fontFamily: fontFamilyMedium,
  fontSize: 28,
  lineHeight: 34,
  fontWeight: '700',
  letterSpacing: -0.35,
};

const sectionTitle: TextStyle = {
  fontFamily: fontFamilyMedium,
  fontSize: 20,
  lineHeight: 26,
  fontWeight: '700',
  letterSpacing: -0.15,
};

const cardTitle: TextStyle = {
  fontFamily: fontFamilyMedium,
  fontSize: 17,
  lineHeight: 22,
  fontWeight: '600',
};

const secondary: TextStyle = {
  fontFamily,
  fontSize: 14,
  lineHeight: 20,
  fontWeight: '400',
};

const status: TextStyle = {
  fontFamily: fontFamilyMedium,
  fontSize: 12,
  lineHeight: 16,
  fontWeight: '600',
  letterSpacing: 0.1,
};

export const typography: Record<TypographyToken, TextStyle> = {
  display,
  titleLarge,
  title,
  headline,
  body,
  bodyMedium,
  label,
  caption,
  button,
  pageTitle,
  sectionTitle,
  cardTitle,
  secondary,
  status,
};

export function scaledTypography(
  token:
    | 'pageTitle'
    | 'sectionTitle'
    | 'cardTitle'
    | 'body'
    | 'secondary'
    | 'button'
    | 'caption'
    | 'status',
  scale: number,
): TextStyle {
  const source = typography[token];

  return {
    ...source,
    fontSize:
      typeof source.fontSize === 'number'
        ? source.fontSize * scale
        : source.fontSize,
    lineHeight:
      typeof source.lineHeight === 'number'
        ? source.lineHeight * scale
        : source.lineHeight,
  };
}
