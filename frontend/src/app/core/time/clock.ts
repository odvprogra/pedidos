import { DestroyRef, Injectable, InjectionToken, Signal, inject, signal } from '@angular/core';

export const CLOCK_TICK_MS = 30_000;

export const NOW = new InjectionToken<() => number>('NOW', {
  providedIn: 'root',
  factory: () => () => Date.now(),
});

@Injectable({ providedIn: 'root' })
export class Clock {
  private readonly read = inject(NOW);
  private readonly current = signal(this.read());

  readonly now: Signal<number> = this.current.asReadonly();

  constructor() {
    const timer = setInterval(() => this.current.set(this.read()), CLOCK_TICK_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
