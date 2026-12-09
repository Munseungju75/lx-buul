import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import { saveLxState, loadLxState } from '../lxStateStorage.js';

const DATA_PATH = path.resolve(process.cwd(), 'public/data/dashboard-data.json');

describe('dashboard data file and lxState integration', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('validates public/data/dashboard-data.json structure and item IDs', async () => {
    const raw = await fs.readFile(DATA_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    const items = Array.isArray(parsed) ? parsed : parsed.items;

    expect(Array.isArray(items)).toBe(true);
    expect(items.length).toBeGreaterThan(0);

    for (const item of items) {
      expect(typeof item.id).toBe('string');
      expect(item.id.trim().length).toBeGreaterThan(0);
    }
  });

  it('persists boolean c, string m, and integer b (1..15) cleanly', async () => {
    const now = 1_800_000_000_000;
    await saveLxState('s_201', { c: true, m: '기준점 확인 완료', b: 12 }, now);
    const loaded = await loadLxState('s_201');

    expect(loaded).toEqual({
      c: true,
      m: '기준점 확인 완료',
      b: 12,
    });
  });
});
