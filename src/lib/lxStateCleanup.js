import {
  collection,
  getDocs,
  deleteDoc,
  doc,
} from 'firebase/firestore';
import { getFirestoreClient } from './lxStateStorage.js';

export const EXPIRY_DAYS = 180;
export const EXPIRY_MS = EXPIRY_DAYS * 24 * 60 * 60 * 1000;

const LOCAL_PREFIX = 'lx_state_fallback:';
const DOC_ID_PATTERN = /^(p|s)_.+$/;

function parseTimestampMs(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  if (value && typeof value.toMillis === 'function') {
    return value.toMillis();
  }
  return null;
}

function isExpiredEntry(entry, cutoffMs) {
  if (!entry || typeof entry !== 'object') return false;
  const ts =
    parseTimestampMs(entry.updatedAt) ??
    parseTimestampMs(entry.lastUpdated) ??
    parseTimestampMs(entry.timestamp);
  if (ts === null) return false;
  return ts <= cutoffMs;
}

export function cleanupExpiredLocalStorage(nowMs = Date.now()) {
  const cutoffMs = nowMs - EXPIRY_MS;
  const removedKeys = [];
  const skippedKeys = [];

  try {
    const keysToCheck = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith(LOCAL_PREFIX)) {
        keysToCheck.push(key);
      }
    }

    for (const key of keysToCheck) {
      const docId = key.slice(LOCAL_PREFIX.length);
      if (!DOC_ID_PATTERN.test(docId)) continue;

      try {
        const raw = localStorage.getItem(key);
        const parsed = raw ? JSON.parse(raw) : null;
        if (isExpiredEntry(parsed, cutoffMs)) {
          localStorage.removeItem(key);
          removedKeys.push(docId);
        } else {
          skippedKeys.push(docId);
        }
      } catch {
        skippedKeys.push(docId);
      }
    }
  } catch (error) {
    console.warn('[lx_state] localStorage cleanup failed:', error);
  }

  return { removedKeys, skippedKeys, cutoffMs };
}

export async function cleanupExpiredFirestore(nowMs = Date.now()) {
  const cutoffMs = nowMs - EXPIRY_MS;
  const db = getFirestoreClient();

  if (!db) {
    return {
      skipped: true,
      reason: 'firestore-not-initialized',
      deletedIds: [],
      keptIds: [],
      cutoffMs,
    };
  }

  const deletedIds = [];
  const keptIds = [];
  const failedIds = [];

  const snapshot = await getDocs(collection(db, 'lx_state'));

  for (const snap of snapshot.docs) {
    const docId = snap.id;
    if (!DOC_ID_PATTERN.test(docId)) continue;

    const data = snap.data();
    if (isExpiredEntry(data, cutoffMs)) {
      try {
        await deleteDoc(doc(db, 'lx_state', docId));
        deletedIds.push(docId);
      } catch (error) {
        console.warn(`[lx_state] Failed to delete expired doc ${docId}:`, error);
        failedIds.push(docId);
      }
    } else {
      keptIds.push(docId);
    }
  }

  return {
    skipped: false,
    deletedIds,
    keptIds,
    failedIds,
    cutoffMs,
  };
}

export async function runLxStateExpiryCleanup(nowMs = Date.now()) {
  const localResult = cleanupExpiredLocalStorage(nowMs);
  let firestoreResult;

  try {
    firestoreResult = await cleanupExpiredFirestore(nowMs);
  } catch (error) {
    console.warn('[lx_state] Firestore cleanup error:', error);
    firestoreResult = {
      skipped: true,
      reason: 'firestore-error',
      deletedIds: [],
      keptIds: [],
      failedIds: [],
      error,
    };
  }

  return {
    expiryDays: EXPIRY_DAYS,
    cutoffIso: new Date(nowMs - EXPIRY_MS).toISOString(),
    localStorage: localResult,
    firestore: firestoreResult,
  };
}
