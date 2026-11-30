import { countBadge, describePending } from './count-badge';

describe('countBadge', () => {
  it('shows nothing when there is nothing to count', () => {
    expect(countBadge(null)).toBeNull();
    expect(countBadge(0)).toBeNull();
  });

  it('shows the count up to 99 and caps it after that', () => {
    expect(countBadge(1)).toBe('1');
    expect(countBadge(99)).toBe('99');
    expect(countBadge(100)).toBe('99+');
  });
});

describe('describePending', () => {
  it('says how many orders wait, in singular or plural', () => {
    expect(describePending(1)).toBe('1 pendiente');
    expect(describePending(4)).toBe('4 pendientes');
  });
});
