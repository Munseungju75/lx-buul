import React from 'react';
import { useLxStateItem } from '../hooks/useLxStateItem.js';

const PRIORITY_LEVELS = Array.from({ length: 15 }, (_, idx) => idx + 1);

export function LxStateItemCard({ docId, title, status }) {
  const { state, loading, saving, syncSource, updateState, resetState } = useLxStateItem(docId);

  return (
    <article className="card item-card print-card">
      <div className="item-card-header">
        <label className="item-check-label">
          <input
            type="checkbox"
            checked={state.c}
            disabled={loading || saving}
            onChange={(e) => updateState({ c: e.target.checked })}
          />
          <span className="item-title">{title}</span>
        </label>
        <span className="item-meta no-print">
          [{docId}] {status} · {syncSource}
          {saving ? ' (저장 중)' : ''}
        </span>
      </div>

      <div className="item-card-controls no-print">
        <label>
          등급(1~15)
          <select
            value={state.b}
            disabled={loading || saving}
            onChange={(e) => updateState({ b: Number(e.target.value) })}
          >
            {PRIORITY_LEVELS.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          disabled={loading || saving}
          onClick={resetState}
        >
          초기화
        </button>
      </div>

      <div className="item-card-memo">
        <label className="no-print" htmlFor={`memo-${docId}`}>
          메모
        </label>
        <textarea
          id={`memo-${docId}`}
          rows={2}
          maxLength={1000}
          value={state.m}
          disabled={loading || saving}
          placeholder="현장 점검 또는 측량 메모를 입력하세요"
          onChange={(e) => updateState({ m: e.target.value })}
        />
      </div>
    </article>
  );
}

export default LxStateItemCard;
