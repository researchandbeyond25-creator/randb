'use client';

import { useCallback, useSyncExternalStore } from 'react';

/**
 * GP-03 — interface preferences held in localStorage.
 *
 * Read through `useSyncExternalStore` rather than an effect. Reading storage inside an
 * effect and calling setState would make the first client render disagree with the
 * server render, and React 19 rejects the pattern outright. A store with a defined
 * server snapshot gives both renders the same value and the real value arrives on the
 * first client read.
 *
 * Only non-sensitive interface state is stored: whether the sidebar is collapsed,
 * which navigation groups are open, and the theme. No credential, customer record or
 * business content ever goes here.
 */

const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  // Another tab writing the same key should update this one too.
  window.addEventListener('storage', onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onChange);
  };
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    // Private browsing or storage disabled.
    return null;
  }
}

function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // The preference is simply not remembered; the UI still updates.
  }
  emit();
}

/** A boolean preference. Returns the fallback on the server and before the first read. */
export function useStoredFlag(key: string, fallback = false): [boolean, (next: boolean) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => {
      const raw = read(key);
      return raw === null ? fallback : raw === '1';
    },
    () => fallback,
  );

  const set = useCallback((next: boolean) => write(key, next ? '1' : '0'), [key]);
  return [value, set];
}

/**
 * A list preference, cached so the snapshot is referentially stable —
 * `useSyncExternalStore` re-renders forever if the getter returns a fresh array each
 * time it is called.
 */
const listCache = new Map<string, { raw: string | null; parsed: string[] }>();
const EMPTY: string[] = [];

export function useStoredList(key: string): [string[], (next: string[]) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => {
      const raw = read(key);
      const cached = listCache.get(key);
      if (cached && cached.raw === raw) return cached.parsed;
      let parsed: string[] = EMPTY;
      if (raw) {
        try {
          const json: unknown = JSON.parse(raw);
          if (Array.isArray(json)) parsed = json.filter((v): v is string => typeof v === 'string');
        } catch {
          // Corrupt value; treat it as unset rather than crashing the shell.
        }
      }
      listCache.set(key, { raw, parsed });
      return parsed;
    },
    () => EMPTY,
  );

  const set = useCallback((next: string[]) => write(key, JSON.stringify(next)), [key]);
  return [value, set];
}

/** Whether the dark theme is on. Shares the public site's `rb-theme` key. */
export function useDarkTheme(): [boolean, (next: boolean) => void] {
  const dark = useSyncExternalStore(
    subscribe,
    () => document.documentElement.classList.contains('dark'),
    () => false,
  );

  const set = useCallback((next: boolean) => {
    document.documentElement.classList.toggle('dark', next);
    write('rb-theme', next ? 'dark' : 'light');
  }, []);

  return [dark, set];
}
