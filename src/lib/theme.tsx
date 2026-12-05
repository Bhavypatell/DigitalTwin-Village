import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type ThemeMode = 'light' | 'dark';

export interface ChartPalette {
  grid: string;
  axisText: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
  forest: string;
  olive: string;
  blueprint: string;
  signal: string;
  critical: string;
  ok: string;
  graphite: string;
  limestone: string;
}

interface ThemeContextValue {
  theme: ThemeMode;
  isDark: boolean;
  toggleTheme: () => void;
  setTheme: (mode: ThemeMode) => void;
  chartPalette: ChartPalette;
}

const STORAGE_KEY = 'terraform2070-theme';

const LIGHT_CHARTS: ChartPalette = {
  grid: '#CFC9B8',
  axisText: '#525C44',
  tooltipBg: '#F5F3EA',
  tooltipBorder: '#292E29',
  tooltipText: '#17251E',
  forest: '#17251E',
  olive: '#687354',
  blueprint: '#647F91',
  signal: '#D87943',
  critical: '#A63A2B',
  ok: '#3B6247',
  graphite: '#292E29',
  limestone: '#E9E5D8',
};

const DARK_CHARTS: ChartPalette = {
  grid: '#2E4036',
  axisText: '#A9B29B',
  tooltipBg: '#1F2F27',
  tooltipBorder: '#687354',
  tooltipText: '#F5F3EA',
  forest: '#E9E5D8',
  olive: '#879471',
  blueprint: '#8BA8B9',
  signal: '#D87943',
  critical: '#E06D58',
  ok: '#7FA987',
  graphite: '#A9B29B',
  limestone: '#E9E5D8',
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Fallback to light limestone mode
  }
  return 'light';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(readInitialTheme);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota issues
    }
  }, [theme]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      isDark: theme === 'dark',
      toggleTheme: () => setThemeState((prev) => (prev === 'light' ? 'dark' : 'light')),
      setTheme: (mode: ThemeMode) => setThemeState(mode),
      chartPalette: theme === 'dark' ? DARK_CHARTS : LIGHT_CHARTS,
    }),
    [theme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
