import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, deleteDoc } from 'firebase/firestore';

const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');
const HAS_EMULATOR = Boolean(process.env.FIRESTORE_EMULATOR_HOST);

describe.runIf(HAS_EMULATOR)('firestore.rules lx_state validation', () => {
  let testEnv;

  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: 'demo-lx-dashboard',
      firestore: {
        rules: fs.readFileSync(RULES_PATH, 'utf8'),
      },
    });
  });

  afterAll(async () => {
    if (testEnv) {
      await testEnv.cleanup();
    }
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
  });

  it('allows valid p_* and s_* writes, reads, and deletes', async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    const ref = doc(db, 'lx_state', 'p_101');

    await assertSucceeds(
      setDoc(ref, {
        c: true,
        m: '점검 완료',
        b: 5,
        updatedAt: 1765123200000,
      })
    );
    await assertSucceeds(getDoc(ref));
    await assertSucceeds(deleteDoc(ref));
  });

  it('rejects invalid document IDs and out-of-range or extra fields', async () => {
    const db = testEnv.unauthenticatedContext().firestore();

    await assertFails(setDoc(doc(db, 'lx_state', 'bad_101'), { c: true }));
    await assertFails(setDoc(doc(db, 'lx_state', 's_201'), { b: 16 }));
    await assertFails(setDoc(doc(db, 'lx_state', 's_201'), { c: true, extra: 'nope' }));
  });
});
