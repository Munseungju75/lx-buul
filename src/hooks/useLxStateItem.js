import { useCallback, useEffect, useState } from 'react';
import {
  loadLxState,
  saveLxState,
  deleteLxState,
} from '../lib/lxStateStorage.js';

export function useLxStateItem(docId, initialState = {}) {
  const [state, setState] = useState(() => ({
    c: typeof initialState.c === 'boolean' ? initialState.c : false,
    m: typeof initialState.m === 'string' ? initialState.m : '',
    b: typeof initialState.b === 'number' ? initialState.b : 1,
  }));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncSource, setSyncSource] = useState('localStorage');
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    loadLxState(docId)
      .then((loaded) => {
        if (!active || !loaded) return;
        setState((prev) => ({
          c: typeof loaded.c === 'boolean' ? loaded.c : prev.c,
          m: typeof loaded.m === 'string' ? loaded.m : prev.m,
          b: typeof loaded.b === 'number' ? loaded.b : prev.b,
        }));
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [docId]);

  const updateState = useCallback(
    async (patch) => {
      const next = {
        ...state,
        ...patch,
      };
      setState(next);
      setSaving(true);
      setError(null);

      try {
        const result = await saveLxState(docId, next);
        setSyncSource(result.source);
        return result;
      } catch (err) {
        setError(err);
        setSyncSource('localStorage');
        return null;
      } finally {
        setSaving(false);
      }
    },
    [docId, state]
  );

  const resetState = useCallback(async () => {
    setSaving(true);
    setError(null);
    try {
      const result = await deleteLxState(docId);
      setSyncSource(result.source);
      setState({
        c: false,
        m: '',
        b: 1,
      });
      return result;
    } catch (err) {
      setError(err);
      return null;
    } finally {
      setSaving(false);
    }
  }, [docId]);

  return {
    state,
    loading,
    saving,
    syncSource,
    error,
    updateState,
    resetState,
  };
}
