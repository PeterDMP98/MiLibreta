/**
 * Design tokens for MiLibreta.
 * Strict 4-color palette + reading neutrals + derived translucent tints.
 * Never use raw hex colors directly inside screens or components.
 */
export const colors = {
  // Color 1: Fondo base (Gris Hielo)
  backgroundStart: '#F2F5F9',
  backgroundEnd: '#E2E8F0',

  // Color 2: Acento principal (Azul Pizarra)
  primary: '#2563EB',
  primarySoft: 'rgba(37, 99, 235, 0.12)',

  // Color 3: Deuda / Cargo (Coral Suave)
  debt: '#E11D48',
  debtSoft: 'rgba(225, 29, 72, 0.12)',

  // Color 4: Abono / Al día (Verde Esmeralda)
  payment: '#059669',
  paymentSoft: 'rgba(5, 150, 105, 0.12)',

  // Neutros de lectura y contraste
  textPrimary: '#1E293B',
  textSecondary: '#64748B',
  white: '#FFFFFF',
  neutralSoft: 'rgba(100, 116, 139, 0.12)',

  // Superficies semitransparentes (Glassmorphism ligero)
  glassIos: 'rgba(255, 255, 255, 0.72)',
  glassAndroid: 'rgba(255, 255, 255, 0.84)',
  glassBorder: 'rgba(255, 255, 255, 0.92)',
  glassShadow: 'rgba(15, 23, 42, 0.08)',

  // Overlays derivados de neutros
  modalBackdrop: 'rgba(30, 41, 59, 0.45)',
  viewerBackdrop: 'rgba(15, 23, 42, 0.94)',
} as const;

export const glass = {
  iosBlurIntensity: 24,
  borderWidth: 1,
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 1,
  shadowRadius: 16,
  androidElevation: 2,
} as const;

export const radii = {
  card: 20,
  control: 14,
  thumbnail: 10,
  pill: 999,
} as const;

export const spacing = {
  xs: 6,
  sm: 12,
  md: 16,
  lg: 24,
  screenPadding: 16,
} as const;

export const layout = {
  minTouchTarget: 48,
  thumbnailSize: 48,
} as const;

export const typography = {
  balanceHero: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '700' as const,
  },
  heading: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700' as const,
  },
  title: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600' as const,
  },
  body: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '400' as const,
  },
  bodyStrong: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '600' as const,
  },
  caption: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '400' as const,
  },
  captionStrong: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600' as const,
  },
  micro: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '600' as const,
  },
  tabularVariant: ['tabular-nums'] as const,
} as const;

export const tokens = {
  colors,
  glass,
  radii,
  spacing,
  layout,
  typography,
} as const;

export type ThemeTokens = typeof tokens;
