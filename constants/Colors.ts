export const Colors = {
  light: {
    background: '#F6F6FA',
    card: '#FFFFFF',
    elevated: '#FFFFFF',
    border: '#E4E4EE',
    ink: '#111827',
    muted: '#64748B',
    primary: '#9333EA', // Purple (original preserved)
    primaryGradient: ['#9333EA', '#7E22CE'] as const,
    headerGradient: ['#9333EA', '#7E22CE'] as const,
    success: '#10B981', // Clean Emerald (original preserved)
    successGradient: ['#10B981', '#059669'] as const,
    danger: '#EF4444', // Clean Red (original preserved)
    dangerGradient: ['#EF4444', '#DC2626'] as const,
    warning: '#F59E0B',
    warningGradient: ['#F59E0B', '#D97706'] as const,
    surface: '#EFEFF5',
  },
  dark: {
    background: '#07070A',
    card: '#121217',
    elevated: '#20202A',
    border: '#262632',
    ink: '#FAFAFA',
    muted: '#A1A1AA',
    primary: '#A78BFA', // Soft Violet for comfortable night legibility
    primaryGradient: ['#9333EA', '#6D28D9'] as const,
    headerGradient: ['#4C1D95', '#1E1B4B'] as const,
    success: '#34D399', // Desaturated Emerald
    successGradient: ['#10B981', '#059669'] as const,
    danger: '#FB7185', // Soft Coral Red
    dangerGradient: ['#F43F5E', '#E11D48'] as const,
    warning: '#FBBF24',
    warningGradient: ['#F59E0B', '#D97706'] as const,
    surface: '#1C1C24',
  },
  amoled: {
    background: '#000000',
    card: '#0B0B0F',
    elevated: '#16161E',
    border: '#22222E',
    ink: '#FAFAFA',
    muted: '#9CA3AF',
    primary: '#A78BFA',
    primaryGradient: ['#9333EA', '#6D28D9'] as const,
    headerGradient: ['#3B0764', '#0B0B0F'] as const,
    success: '#34D399',
    successGradient: ['#10B981', '#059669'] as const,
    danger: '#FB7185',
    dangerGradient: ['#F43F5E', '#E11D48'] as const,
    warning: '#FBBF24',
    warningGradient: ['#F59E0B', '#D97706'] as const,
    surface: '#16161E',
  },
};

export type ThemePalette =
  | typeof Colors.light
  | typeof Colors.dark
  | typeof Colors.amoled;

export const Typography = {
  display: 'FjallaOne_400Regular',
  body: 'Inter_400Regular',
  bodySemiBold: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
} as const;

// Define standard gradient directions
export const Gradients = {
  diagonal: { start: { x: 0, y: 0 }, end: { x: 1, y: 1 } },
  horizontal: { start: { x: 0, y: 0 }, end: { x: 1, y: 0 } },
};
