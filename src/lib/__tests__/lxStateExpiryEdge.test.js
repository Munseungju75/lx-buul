import { describe, it, expect, beforeEach } from 'vitest';
import { saveLxState, loadLxState, sanitizeStatePayload } from '../lxStateStorage.js';
import { cleanupExpiredLocalStorage, EXPIRY_MS } from '../lxStateCleanup.js';

describe('lx_state boundary and sanitization edge cases', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('truncates memo to 1000 chars and drops out-of-range b values', () => {
    const longMemo = '가'.repeat(1200);
    const cleaned = sanitizeStatePayload({
      c: true,
      m: longMemo,
      b: 99,
    });

    expect(cleaned.m.length).toBe(1000);
    expect(cleaned.b).toBeUndefined();
    expect(cleaned.c).toBe(true);
  });

  it('expires entries at or before cutoffMs and keeps entries newer than cutoffMs', async () => {
    const now = 1_800_000_000_000;
    const exactCutoff = now - EXPIRY_MS;
    const oneMsNewer = now - EXPIRY_MS + 1;

    await saveLxState('p_exact_180d', { c: false }, exactCutoff);
    await saveLxState('s_newer_180d', { c: true }, oneMsNewer);

    const res = cleanupExpiredLocalStorage(now);
    expect(res.removedKeys).toContain('p_exact_180d');
    expect(res.skippedKeys).toContain('s_newer_180d');
    expect(await loadLxState('p_exact_180d')).toBeNull();
    expect(await loadLxState('s_newer_180d')).toEqual({ c: true });
  });
});
