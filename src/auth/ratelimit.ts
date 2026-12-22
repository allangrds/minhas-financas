const MAX = 5;
const WINDOW = 15 * 60 * 1000;
const attempts = new Map<string, { count: number; until: number }>();

export function blocked(key: string, now = Date.now()) {
  const a = attempts.get(key);
  if (a && now > a.until) attempts.delete(key);
  return (attempts.get(key)?.count ?? 0) >= MAX;
}
export function failed(key: string, now = Date.now()) {
  if (attempts.size > 1000) attempts.clear();
  attempts.set(key, { count: (attempts.get(key)?.count ?? 0) + 1, until: now + WINDOW });
}
export const succeeded = (key: string) => void attempts.delete(key);
