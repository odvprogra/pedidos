import { formatDateTime, formatTime } from './format-date-time';

const LA_PAZ = 'America/La_Paz';

describe('formatDateTime', () => {
  it('shows the local day and time with a 24-hour clock', () => {
    expect(formatDateTime('2026-11-26T20:34:00Z', LA_PAZ)).toBe('26 nov 2026, 16:34');
  });
});

describe('formatTime', () => {
  it('shows only the local time with a 24-hour clock', () => {
    expect(formatTime('2026-11-26T20:34:00Z', LA_PAZ)).toBe('16:34');
    expect(formatTime('2026-11-27T03:05:00Z', LA_PAZ)).toBe('23:05');
  });
});
