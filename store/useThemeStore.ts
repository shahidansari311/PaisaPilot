import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Appearance, useColorScheme } from 'react-native';
import { Colors, ThemePalette } from '../constants/Colors';

export type ThemeMode = 'system' | 'light' | 'dark' | 'amoled';

interface ThemeState {
  themeMode: ThemeMode;
  isDark: boolean;
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const resolveIsDark = (mode: ThemeMode): boolean => {
  if (mode === 'system') {
    return Appearance.getColorScheme() === 'dark';
  }
  return mode === 'dark' || mode === 'amoled';
};

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      themeMode: 'system',
      isDark: resolveIsDark('system'),
      setThemeMode: (mode) =>
        set({
          themeMode: mode,
          isDark: resolveIsDark(mode),
        }),
      toggleTheme: () => {
        const nextDark = !get().isDark;
        set({
          themeMode: nextDark ? 'dark' : 'light',
          isDark: nextDark,
        });
      },
    }),
    {
      name: 'theme-storage',
      storage: createJSONStorage(() => AsyncStorage),
      onRehydrateStorage: () => (state) => {
        if (state && state.themeMode === 'system') {
          state.isDark = resolveIsDark('system');
        }
      },
    }
  )
);

export function useAppTheme(): {
  theme: ThemePalette;
  isDark: boolean;
  isAmoled: boolean;
  themeMode: ThemeMode;
} {
  const systemScheme = useColorScheme();
  const { themeMode } = useThemeStore();

  const resolvedDark =
    themeMode === 'system'
      ? systemScheme === 'dark'
      : themeMode === 'dark' || themeMode === 'amoled';
  const isAmoled = themeMode === 'amoled';

  const theme = isAmoled
    ? Colors.amoled
    : resolvedDark
      ? Colors.dark
      : Colors.light;

  return { theme, isDark: resolvedDark, isAmoled, themeMode };
}
