import { TestBed } from '@angular/core/testing';
import { CLOCK_TICK_MS, Clock, NOW } from './clock';

describe('Clock', () => {
  let time: number;

  beforeEach(() => {
    vi.useFakeTimers();
    time = Date.parse('2026-11-26T20:00:00Z');
    TestBed.configureTestingModule({ providers: [{ provide: NOW, useValue: () => time }] });
  });

  afterEach(() => vi.useRealTimers());

  it('starts at the current time', () => {
    expect(TestBed.inject(Clock).now()).toBe(time);
  });

  it('moves forward every tick, not before', () => {
    const clock = TestBed.inject(Clock);
    const start = time;
    time += 45_000;

    vi.advanceTimersByTime(CLOCK_TICK_MS - 1);
    expect(clock.now()).toBe(start);

    vi.advanceTimersByTime(1);
    expect(clock.now()).toBe(start + 45_000);
  });

  it('stops ticking when the app is destroyed', () => {
    const clock = TestBed.inject(Clock);
    const start = time;
    TestBed.resetTestingModule();
    time += 60_000;

    vi.advanceTimersByTime(CLOCK_TICK_MS);

    expect(clock.now()).toBe(start);
  });
});
