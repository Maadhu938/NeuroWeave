import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark' | 'system';
const key = 'neuroweave_theme';
const system = window.matchMedia('(prefers-color-scheme: dark)');
const root = document.documentElement;
const event = 'neuroweave:themeChanged';

export function preference(): Theme {
  const stored = localStorage.getItem(key);
  return stored === 'dark' || stored === 'light' ? stored : 'system';
}

function subscribe(refresh: () => void) {
  window.addEventListener(event, refresh);
  return () => window.removeEventListener(event, refresh);
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, preference);
  const dark = useSyncExternalStore(subscribe, () => root.classList.contains('dark'));
  return { theme, dark, toggle: () => chooseTheme(dark ? 'light' : 'dark') };
}

function apply(animate: boolean) {
  const theme = preference();
  const dark = theme === 'system' ? system.matches : theme === 'dark';
  const update = () => {
    root.classList.toggle('dark', dark);
    root.classList.toggle('light', !dark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#081326' : '#f8faff');
    window.dispatchEvent(new Event(event));
  };
  if (!animate || dark === root.classList.contains('dark') ||
      matchMedia('(prefers-reduced-motion: reduce)').matches) {
    update();
  } else if (document.startViewTransition) {
    document.startViewTransition(update);
  } else {
    root.classList.add('changing-theme');
    update();
    window.setTimeout(() => root.classList.remove('changing-theme'), 320);
  }
}

export function chooseTheme(theme: Theme) {
  localStorage.setItem(key, theme);
  apply(true);
}

export function watchTheme() {
  const refresh = () => apply(true);
  const sync = (e: StorageEvent) => { if (e.key === key || !e.key) refresh(); };
  system.addEventListener('change', refresh);
  window.addEventListener('storage', sync);
  return () => {
    system.removeEventListener('change', refresh);
    window.removeEventListener('storage', sync);
  };
}

apply(false);
