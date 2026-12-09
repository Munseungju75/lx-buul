import { runLxStateExpiryCleanup } from './lxStateCleanup.js';

const LAST_CLEANUP_KEY = 'lx_state_last_cleanup_at';
const CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;

export async function runDailyLxStateCleanup({ force = false, nowMs = Date.now() } = {}) {
  try {
    if (!force) {
      const lastRunRaw = localStorage.getItem(LAST_CLEANUP_KEY);
      const lastRunMs = lastRunRaw ? Number(lastRunRaw) : 0;
      if (Number.isFinite(lastRunMs) && nowMs - lastRunMs < CLEANUP_INTERVAL_MS) {
        return { skipped: true, reason: 'within-24h-interval', lastRunMs };
      }
    }

    const result = await runLxStateExpiryCleanup(nowMs);
    try {
      localStorage.setItem(LAST_CLEANUP_KEY, String(nowMs));
    } catch {
      // 스토리지 접근 실패 무시
    }

    return { skipped: false, result };
  } catch (error) {
    console.warn('[lx_state] Daily cleanup scheduling failed:', error);
    return { skipped: true, reason: 'error', error };
  }
}
