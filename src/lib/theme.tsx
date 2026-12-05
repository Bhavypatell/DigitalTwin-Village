import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'dtv-theme';

export interface ChartPalette {
  surface: string;
  surfaceAlt: string;
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  border: string;
  borderStrong: string;
  grid: string;
  axisText: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
  accent: string;
  accentSecondary: string;
  accentInk: string;
  burgundy: string;
  archGreen: string;
  blueprint: string;
  earth: string;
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
  preference: ThemePreference;
  theme: ResolvedTheme;
  isDark: boolean;
  setTheme: (mode: ThemePreference) => void;
  toggleTheme: () => void;
  chartPalette: ChartPalette;
}

const SWISS_LIGHT_CHARTS: ChartPalette = {
  surface: '#FFFFFF',
  surfaceAlt: '#F0F1EA',
  ink: '#242923',
  inkSecondary: '#5E645A',
  inkMuted: '#74796F',
  border: '#D9DDD4',
  borderStrong: '#BEC4B8',
  grid: '#D9DDD4',
  axisText: '#74796F',
  tooltipBg: '#FFFFFF',
  tooltipBorder: '#D9DDD4',
  tooltipText: '#242923',
  accent: '#365C45',
  accentSecondary: '#748B72',
  accentInk: '#FFFFFF',
  burgundy: '#365C45',
  archGreen: '#748B72',
  blueprint: '#607C8C',
  earth: '#A58B6C',
  primary: '#365C45',
  sage: '#748B72',
  water: '#607C8C',
  terracotta: '#A58B6C',
  forest: '#365C45',
  olive: '#748B72',
  signal: '#365C45',
  warning: '#B58A4D',
  critical: '#A94E45',
  ok: '#587C5B',
  graphite: '#5E645A',
  limestone: '#F5F5F0',
};

const SWISS_DARK_CHARTS: ChartPalette = {
  surface: '#252C27',
  surfaceAlt: '#2B342D',
  ink: '#E8EAE3',
  inkSecondary: '#A7AEA3',
  inkMuted: '#7F897F',
  border: '#3B453D',
  borderStrong: '#4F5C52',
  grid: '#3B453D',
  axisText: '#A7AEA3',
  tooltipBg: '#252C27',
  tooltipBorder: '#3B453D',
  tooltipText: '#E8EAE3',
  accent: '#91AE91',
  accentSecondary: '#A6B99A',
  accentInk: '#171B18',
  burgundy: '#91AE91',
  archGreen: '#A6B99A',
  blueprint: '#8AA6B6',
  earth: '#B49A79',
  primary: '#91AE91',
  sage: '#A6B99A',
  water: '#8AA6B6',
  terracotta: '#B49A79',
  forest: '#91AE91',
  olive: '#A6B99A',
  signal: '#91AE91',
  warning: '#D1A86B',
  critical: '#D17D72',
  ok: '#8EAF8C',
  graphite: '#A7AEA3',
  limestone: '#171B18',
};

function readInitialPreference(): ThemePreference {
  if (typeof window === 'undefined') return 'light';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  } catch {
    // ignore storage access issues
  }
  return 'light';
}

function getSystemDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreference] = useState<ThemePreference>(readInitialPreference);
  const [systemDark, setSystemDark] = useState<boolean>(getSystemDark);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    setSystemDark(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme: ResolvedTheme =
    preference === 'system' ? (systemDark ? 'dark' : 'light') : preference;
  const isDark = resolvedTheme === 'dark';

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    root.dataset.themePreference = preference;
    root.dataset.resolvedTheme = resolvedTheme;
    root.style.colorScheme = resolvedTheme;
    try {
      window.localStorage.setItem(STORAGE_KEY, preference);
    } catch {
      // ignore storage write failures
    }
  }, [isDark, preference, resolvedTheme]);

  const setTheme = useCallback((mode: ThemePreference) => {
    setPreference(mode);
  }, []);

  const toggleTheme = useCallback(() => {
    setPreference((prev) => {
      if (prev === 'light') return 'dark';
      if (prev === 'dark') return 'system';
      return 'light';
    });
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      theme: resolvedTheme,
      isDark,
      setTheme,
      toggleTheme,
      chartPalette: isDark ? SWISS_DARK_CHARTS : SWISS_LIGHT_CHARTS,
    }),
    [preference, resolvedTheme, isDark, setTheme, toggleTheme],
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
