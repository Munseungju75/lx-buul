import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getFirestore,
  doc,
  setDoc,
  deleteDoc,
  getDoc,
} from 'firebase/firestore';

const LOCAL_STORAGE_PREFIX = 'lx_state_fallback:';
const DOC_ID_PATTERN = /^(p|s)_.+$/;

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

function hasCompleteFirebaseConfig(cfg) {
  return Boolean(
    cfg.apiKey &&
      cfg.authDomain &&
      cfg.projectId &&
      cfg.storageBucket &&
      cfg.messagingSenderId &&
      cfg.appId
  );
}

let dbInstance = null;

export function getFirestoreClient() {
  if (!hasCompleteFirebaseConfig(firebaseConfig)) {
    return null;
  }
  if (!dbInstance) {
    const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    dbInstance = getFirestore(app);
  }
  return dbInstance;
}

export function sanitizeStatePayload(raw = {}) {
  const payload = {};

  if (typeof raw.c === 'boolean') {
    payload.c = raw.c;
  }
  if (typeof raw.m === 'string') {
    payload.m = raw.m.slice(0, 1000);
  }
  if (typeof raw.b === 'number' && Number.isInteger(raw.b) && raw.b >= 1 && raw.b <= 15) {
    payload.b = raw.b;
  }

  return payload;
}

function writeLocalFallback(docId, payload, updatedAt = Date.now()) {
  try {
    const record = {
      ...payload,
      updatedAt,
    };
    localStorage.setItem(`${LOCAL_STORAGE_PREFIX}${docId}`, JSON.stringify(record));
    return record;
  } catch {
    return { ...payload, updatedAt };
  }
}

function readLocalFallback(docId) {
  try {
    const raw = localStorage.getItem(`${LOCAL_STORAGE_PREFIX}${docId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const data = sanitizeStatePayload(parsed);
    return {
      ...data,
      updatedAt: typeof parsed?.updatedAt === 'number' ? parsed.updatedAt : null,
    };
  } catch {
    return null;
  }
}

function removeLocalFallback(docId) {
  try {
    localStorage.removeItem(`${LOCAL_STORAGE_PREFIX}${docId}`);
  } catch {
    // 예외 무시
  }
}

export async function saveLxState(docId, rawState, nowMs = Date.now()) {
  if (!DOC_ID_PATTERN.test(docId)) {
    throw new Error(`Invalid lx_state docId: ${docId}`);
  }

  const timestamp = Number.isFinite(nowMs) ? Math.floor(nowMs) : Date.now();
  const payload = sanitizeStatePayload(rawState);
  const localRecord = writeLocalFallback(docId, payload, timestamp);

  if (Object.keys(payload).length === 0) {
    return { synced: false, source: 'localStorage', data: localRecord };
  }

  const remotePayload = {
    ...payload,
    updatedAt: timestamp,
  };

  const db = getFirestoreClient();
  if (!db) {
    return { synced: false, source: 'localStorage', data: localRecord };
  }

  try {
    await setDoc(doc(db, 'lx_state', docId), remotePayload, { merge: true });
    return { synced: true, source: 'firestore', data: localRecord };
  } catch (error) {
    console.warn('[lx_state] Firestore setDoc fallback to localStorage:', error);
    return { synced: false, source: 'localStorage', data: localRecord, error };
  }
}

export async function loadLxState(docId) {
  if (!DOC_ID_PATTERN.test(docId)) {
    return null;
  }

  const localRecord = readLocalFallback(docId);
  const db = getFirestoreClient();

  if (!db) {
    return localRecord ? sanitizeStatePayload(localRecord) : null;
  }

  try {
    const snap = await getDoc(doc(db, 'lx_state', docId));
    if (snap.exists()) {
      const remoteData = sanitizeStatePayload(snap.data());
      writeLocalFallback(docId, remoteData, localRecord?.updatedAt ?? Date.now());
      return remoteData;
    }
    return localRecord ? sanitizeStatePayload(localRecord) : null;
  } catch (error) {
    console.warn('[lx_state] Firestore getDoc fallback to localStorage:', error);
    return localRecord ? sanitizeStatePayload(localRecord) : null;
  }
}

export async function deleteLxState(docId) {
  if (!DOC_ID_PATTERN.test(docId)) {
    throw new Error(`Invalid lx_state docId: ${docId}`);
  }

  removeLocalFallback(docId);

  const db = getFirestoreClient();
  if (!db) {
    return { synced: false, source: 'localStorage' };
  }

  try {
    await deleteDoc(doc(db, 'lx_state', docId));
    return { synced: true, source: 'firestore' };
  } catch (error) {
    console.warn('[lx_state] Firestore deleteDoc fallback to localStorage:', error);
    return { synced: false, source: 'localStorage', error };
  }
}
