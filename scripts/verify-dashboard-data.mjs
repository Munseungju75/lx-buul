import fs from 'node:fs/promises';
import path from 'node:path';

const DATA_PATH = path.resolve(process.cwd(), 'public/data/dashboard-data.json');
const API_KEY = process.env.PUBLIC_DATA_API_KEY?.trim() || '';
const API_URL = process.env.DASHBOARD_DATA_API_URL?.trim() || '';

async function fetchRemoteItems() {
  if (!API_KEY || !API_URL) {
    console.log('[SYNC SKIP] PUBLIC_DATA_API_KEY or DASHBOARD_DATA_API_URL not set; using local data.');
    return null;
  }

  const targetUrl = new URL(API_URL);
  if (!targetUrl.searchParams.has('serviceKey')) {
    targetUrl.searchParams.set('serviceKey', API_KEY);
  }

  const response = await fetch(targetUrl.toString(), {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} from ${targetUrl.origin}`);
  }

  const json = await response.json();
  if (Array.isArray(json)) return json;
  if (Array.isArray(json?.items)) return json.items;
  throw new Error('Remote API payload must be an array or contain an "items" array.');
}

function mergeItems(existingItems, remoteItems) {
  if (!Array.isArray(remoteItems)) return existingItems;

  const map = new Map();
  for (const item of existingItems) {
    map.set(item.id, item);
  }
  for (const item of remoteItems) {
    if (item && typeof item.id === 'string' && item.id.trim() !== '') {
      const prev = map.get(item.id) || {};
      map.set(item.id, { ...prev, ...item });
    }
  }
  return Array.from(map.values());
}

async function main() {
  let raw;
  try {
    raw = await fs.readFile(DATA_PATH, 'utf8');
  } catch (error) {
    console.error(`[VERIFY FAIL] Cannot read ${DATA_PATH}:`, error.message);
    process.exit(1);
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    console.error('[VERIFY FAIL] Invalid JSON format in dashboard-data.json:', error.message);
    process.exit(1);
  }

  const baseItems = Array.isArray(parsed) ? parsed : parsed?.items;
  if (!Array.isArray(baseItems)) {
    console.error('[VERIFY FAIL] Expected an array or object with an "items" array.');
    process.exit(1);
  }

  let mergedItems = baseItems;
  try {
    const remoteItems = await fetchRemoteItems();
    mergedItems = mergeItems(baseItems, remoteItems);
  } catch (error) {
    console.warn(`[SYNC WARN] Remote sync failed, keeping local items: ${error.message}`);
  }

  for (const [idx, item] of mergedItems.entries()) {
    if (!item || typeof item !== 'object') {
      console.error(`[VERIFY FAIL] Item at index ${idx} is not an object.`);
      process.exit(1);
    }
    if (typeof item.id !== 'string' || item.id.trim() === '') {
      console.error(`[VERIFY FAIL] Item at index ${idx} missing valid string "id".`);
      process.exit(1);
    }
  }

  const nowIso = new Date().toISOString();
  const updatedPayload = Array.isArray(parsed)
    ? mergedItems
    : {
        ...parsed,
        verifiedAt: nowIso,
        itemCount: mergedItems.length,
        items: mergedItems,
      };

  await fs.writeFile(DATA_PATH, `${JSON.stringify(updatedPayload, null, 2)}\n`, 'utf8');
  console.log(`[VERIFY OK] Verified ${mergedItems.length} dashboard items at ${nowIso}.`);
}

main();
