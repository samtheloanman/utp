export const ANON_DAILY_LIMIT = 10;
export const AUTH_DAILY_LIMIT = 50;
const DAY_MS = 24 * 60 * 60 * 1000;

interface QuotaBucket {
  count: number;
  resetAt: number;
}

const dailyQuota = new Map<string, QuotaBucket>();

export function resetChatQuotaForTests() {
  dailyQuota.clear();
}

export function checkDailyQuota(key: string, limit: number): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const existing = dailyQuota.get(key);
  if (!existing || existing.resetAt <= now) {
    dailyQuota.set(key, { count: 1, resetAt: now + DAY_MS });
    return { allowed: true, remaining: limit - 1 };
  }
  if (existing.count >= limit) {
    return { allowed: false, remaining: 0 };
  }
  existing.count += 1;
  return { allowed: true, remaining: limit - existing.count };
}
