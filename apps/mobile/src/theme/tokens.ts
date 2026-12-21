export const COLORS = {
  primary: '#0F766E',
  primaryDark: '#0D5C55',
  primaryPressed: '#115E59',
  primarySoft: '#F0FDFA',
  primaryBorder: '#99F6E4',
  primaryAccent: '#14B8A6',

  surface: '#FFFFFF',
  surfaceMuted: '#F8FAFC',
  surfacePressed: '#F1F5F9',
  surfaceTrack: '#F1F5F9',

  border: '#E2E8F0',
  borderStrong: '#CBD5E1',

  textPrimary: '#0F172A',
  textSecondary: '#1E293B',
  textLabel: '#334155',
  textBody: '#475569',
  textMuted: '#64748B',
  textPlaceholder: '#94A3B8',

  success: '#059669',
  successBg: '#ECFDF5',
  successBorder: '#A7F3D0',
  successTextDark: '#064E3B',
  successText: '#065F46',

  warningBg: '#FEF3C7',
  warningText: '#92400E',

  danger: '#E11D48',
  dangerBg: '#FFF1F2',

  darkAction: '#0F172A',
  white: '#FFFFFF',
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

/**
 * Standardized Border Radius System: 8 / 12 / 16 / 20
 * Nested geometry: innerRadius = outerRadius - padding
 */
export const RADII = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const TYPOGRAPHY = {
  heroTitle: { fontSize: 25, fontWeight: '800' as const, lineHeight: 32 },
  heading: { fontSize: 20, fontWeight: '800' as const, lineHeight: 26 },
  subheading: { fontSize: 14, fontWeight: '400' as const, lineHeight: 21 },
  label: { fontSize: 13, fontWeight: '600' as const },
  button: { fontSize: 15, fontWeight: '700' as const },
  caption: { fontSize: 12, fontWeight: '500' as const, lineHeight: 17 },
  micro: { fontSize: 11, fontWeight: '500' as const, lineHeight: 16 },
} as const;
