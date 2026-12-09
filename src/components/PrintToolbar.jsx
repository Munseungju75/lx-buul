import React, { useState } from 'react';
import { PrintHeader } from './PrintHeader.jsx';

export function PrintToolbar({
  title = 'LX 부산울산 대시보드 현황',
  filterSummary = '전체 항목',
  buttonLabel = '인쇄하기',
}) {
  const [printedAt, setPrintedAt] = useState(() => new Date());

  const handlePrint = () => {
    const now = new Date();
    setPrintedAt(now);
    requestAnimationFrame(() => {
      window.print();
    });
  };

  return (
    <>
      <PrintHeader
        title={title}
        filterSummary={filterSummary}
        printedAt={printedAt}
      />
      <div className="print-toolbar no-print">
        <button
          type="button"
          onClick={handlePrint}
          className="print-trigger-btn"
        >
          {buttonLabel}
        </button>
      </div>
    </>
  );
}

export default PrintToolbar;
