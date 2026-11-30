import {
  DestroyRef,
  InjectionToken,
  Signal,
  assertInInjectionContext,
  inject,
  signal,
} from '@angular/core';

export type MatchMedia = (query: string) => MediaQueryList | null;

export const MATCH_MEDIA = new InjectionToken<MatchMedia>('MATCH_MEDIA', {
  providedIn: 'root',
  factory: () => (query) =>
    typeof window === 'undefined' || typeof window.matchMedia !== 'function'
      ? null
      : window.matchMedia(query),
});

export function mediaQuery(query: string, fallback = true): Signal<boolean> {
  assertInInjectionContext(mediaQuery);
  const list = inject(MATCH_MEDIA)(query);
  if (!list) {
    return signal(fallback).asReadonly();
  }
  const matches = signal(list.matches);
  const listener = (event: MediaQueryListEvent) => matches.set(event.matches);
  list.addEventListener('change', listener);
  inject(DestroyRef).onDestroy(() => list.removeEventListener('change', listener));
  return matches.asReadonly();
}
