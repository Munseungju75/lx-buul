import React from 'react';

export function PrintHeader({
  title = 'LX 부산울산 대시보드 현황',
  filterSummary = '전체 항목',
  printedAt = new Date(),
}) {
  const formattedDate =
    printedAt instanceof Date
      ? printedAt.toLocaleString('ko-KR', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      : String(printedAt);

  return (
    <header className="print-only-header" aria-label="인쇄 헤더">
      <div className="print-header-top">
        <h1 className="print-title">{title}</h1>
        <span className="print-timestamp">출력 일시: {formattedDate}</span>
      </div>
      <p className="print-filter-summary">필터 조건: {filterSummary}</p>
    </header>
  );
}

export default PrintHeader;
