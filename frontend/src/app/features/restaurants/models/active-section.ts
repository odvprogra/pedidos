export function activeSection(tops: number[], offset: number): number {
  let active = 0;
  tops.forEach((top, index) => {
    if (top <= offset) {
      active = index;
    }
  });
  return active;
}
