import { useEffect, useState } from 'react';
import { useCameraSettings, useThemePreference } from '@/stores/useSettingsStore';

/** Subscribe to a CSS media query. */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => (typeof window !== 'undefined' ? window.matchMedia(query).matches : false));
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = (e: MediaQueryListEvent) => setMatches(e.matches);
    setMatches(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

export type ResolvedTheme = 'dark' | 'light';

/** Resolve the "system" preference into a concrete theme. */
export function useResolvedTheme(): ResolvedTheme {
  const theme = useThemePreference();
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)');
  if (theme === 'system') return systemDark ? 'dark' : 'light';
  return theme;
}

/** Effective "reduce motion": explicit setting wins, otherwise the OS preference. */
export function useReduceMotion(): boolean {
  const { reduceMotion } = useCameraSettings();
  const system = useMediaQuery('(prefers-reduced-motion: reduce)');
  if (reduceMotion === 'on') return true;
  if (reduceMotion === 'off') return false;
  return system;
}

/** Apply the resolved theme to <html> and the browser chrome colour. */
export function useApplyTheme(): ResolvedTheme {
  const resolved = useResolvedTheme();
  const reduceMotion = useReduceMotion();
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', resolved);
    root.setAttribute('data-reduced-motion', String(reduceMotion));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0f1420' : '#eef3f8');
    document.title = 'Bomvo — Universe';
  }, [resolved, reduceMotion]);
  return resolved;
}
