export const COUNT_BADGE_LIMIT = 99;

export function countBadge(count: number | null): string | null {
  if (!count || count < 1) {
    return null;
  }
  return count > COUNT_BADGE_LIMIT ? `${COUNT_BADGE_LIMIT}+` : String(count);
}

export function describePending(count: number): string {
  return count === 1 ? '1 pendiente' : `${count} pendientes`;
}
