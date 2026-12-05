import React, { createContext, useContext, useEffect, useMemo } from 'react';

export type ThemeMode = 'light';

export interface ChartPalette {
  grid: string;
  axisText: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
  burgundy: string;
  archGreen: string;
  blueprint: string;
  primary: string;
  sage: string;
  water: string;
  terracotta: string;
  forest: string;
  olive: string;
  signal: string;
  warning: string;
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

const EDITORIAL_CHARTS: ChartPalette = {
  grid: '#D8D2C8',
  axisText: '#77736D',
  tooltipBg: '#FAF9F5',
  tooltipBorder: '#D8D2C8',
  tooltipText: '#282725',
  burgundy: '#A34F42',
  archGreen: '#687B65',
  blueprint: '#526B7A',
  primary: '#687B65',
  sage: '#687B65',
  water: '#526B7A',
  terracotta: '#A34F42',
  forest: '#607E60',
  olive: '#687B65',
  signal: '#A34F42',
  warning: '#C18B43',
  critical: '#B64F45',
  ok: '#607E60',
  graphite: '#53504B',
  limestone: '#F0EDE5',
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    document.documentElement.classList.remove('dark');
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme: 'light',
      isDark: false,
      toggleTheme: () => {},
      setTheme: () => {},
      chartPalette: EDITORIAL_CHARTS,
    }),
    [],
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
