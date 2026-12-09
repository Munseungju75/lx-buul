import { describe, it, expect, beforeEach } from 'vitest';
import { saveLxState, loadLxState, deleteLxState } from '../lxStateStorage.js';
import { cleanupExpiredLocalStorage, EXPIRY_MS } from '../lxStateCleanup.js';
import { runDailyLxStateCleanup } from '../scheduleLxCleanup.js';

describe('lx_state storage, 180-day cleanup, and daily schedule', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('saves and sanitizes c, m, b fields into localStorage fallback', async () => {
    const now = 1_700_000_000_000;
    const res = await saveLxState(
      'p_101',
      {
        c: true,
        m: '현장 점검 완료',
        b: 7,
        extraIgnored: 'should-drop',
      },
      now
    );

    expect(res.source).toBe('localStorage');
    expect(res.data).toMatchObject({
      c: true,
      m: '현장 점검 완료',
      b: 7,
      updatedAt: now,
    });

    const loaded = await loadLxState('p_101');
    expect(loaded).toEqual({
      c: true,
      m: '현장 점검 완료',
      b: 7,
    });
  });

  it('rejects invalid docId formats', async () => {
    await expect(saveLxState('invalid_101', { c: true })).rejects.toThrow(/Invalid lx_state docId/);
  });

  it('removes entries older than 180 days and keeps recent ones', async () => {
    const baseNow = 1_800_000_000_000;
    const expiredTs = baseNow - EXPIRY_MS - 1000;
    const freshTs = baseNow - 10 * 24 * 60 * 60 * 1000;

    await saveLxState('p_old', { c: false, m: '오래된 메모' }, expiredTs);
    await saveLxState('s_new', { c: true, m: '최근 메모' }, freshTs);

    const result = cleanupExpiredLocalStorage(baseNow);
    expect(result.removedKeys).toEqual(['p_old']);
    expect(result.skippedKeys).toContain('s_new');
    expect(await loadLxState('p_old')).toBeNull();
    expect(await loadLxState('s_new')).toEqual({ c: true, m: '최근 메모' });
  });

  it('throttles daily cleanup within 24 hours unless forced', async () => {
    const t0 = 1_800_000_000_000;
    await saveLxState('p_exp', { c: true }, t0 - EXPIRY_MS - 10);

    const firstRun = await runDailyLxStateCleanup({ nowMs: t0 });
    expect(firstRun.skipped).toBe(false);
    expect(await loadLxState('p_exp')).toBeNull();

    await saveLxState('p_exp2', { c: true }, t0 - EXPIRY_MS - 10);
    const secondRun = await runDailyLxStateCleanup({ nowMs: t0 + 60_000 });
    expect(secondRun.skipped).toBe(true);
    expect(secondRun.reason).toBe('within-24h-interval');

    const forcedRun = await runDailyLxStateCleanup({ force: true, nowMs: t0 + 60_000 });
    expect(forcedRun.skipped).toBe(false);
    expect(await loadLxState('p_exp2')).toBeNull();
  });

  it('deletes entries cleanly', async () => {
    await saveLxState('s_del', { b: 3 });
    await deleteLxState('s_del');
    expect(await loadLxState('s_del')).toBeNull();
  });
});
