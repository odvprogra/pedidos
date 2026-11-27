import { activeSection } from './active-section';

describe('activeSection', () => {
  it('starts with the first section while none has reached the top', () => {
    expect(activeSection([300, 900, 1500], 128)).toBe(0);
  });

  it('picks the last section whose title went past the top', () => {
    expect(activeSection([-400, 100, 700], 128)).toBe(1);
    expect(activeSection([-900, -300, 128], 128)).toBe(2);
  });

  it('keeps the first one when there are no sections', () => {
    expect(activeSection([], 128)).toBe(0);
  });
});
