import { getFirestoreClient } from './lxStateStorage.js';
import { runLxStateExpiryCleanup, EXPIRY_DAYS } from './lxStateCleanup.js';

const LOCAL_STORAGE_PREFIX = 'lx_state_fallback:';

export function getLxStateRuntimeSummary() {
  const db = getFirestoreClient();
  let fallbackCount = 0;

  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith(LOCAL_STORAGE_PREFIX)) {
        fallbackCount += 1;
      }
    }
  } catch {
    fallbackCount = -1;
  }

  return {
    firestoreInitialized: Boolean(db),
    localFallbackCount: fallbackCount,
    expiryDays: EXPIRY_DAYS,
    envFlags: {
      apiKey: Boolean(import.meta.env.VITE_FIREBASE_API_KEY),
      authDomain: Boolean(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN),
      projectId: Boolean(import.meta.env.VITE_FIREBASE_PROJECT_ID),
      storageBucket: Boolean(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET),
      messagingSenderId: Boolean(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID),
      appId: Boolean(import.meta.env.VITE_FIREBASE_APP_ID),
    },
  };
}

export async function runDiagnosticsAndCleanup(nowMs = Date.now()) {
  const before = getLxStateRuntimeSummary();
  const cleanup = await runLxStateExpiryCleanup(nowMs);
  const after = getLxStateRuntimeSummary();

  return {
    before,
    cleanup,
    after,
  };
}
