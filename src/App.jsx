import React, { useEffect, useMemo, useState } from 'react';
import './styles/print.css';
import dashboardSeed from '../public/data/dashboard-data.json';
import { runDailyLxStateCleanup } from './lib/scheduleLxCleanup.js';
import { PrintToolbar } from './components/PrintToolbar.jsx';
import { LxStateItemCard } from './components/LxStateItemCard.jsx';

export function App() {
  const [regionFilter, setRegionFilter] = useState('전체');
  const [statusFilter, setStatusFilter] = useState('전체');

  useEffect(() => {
    runDailyLxStateCleanup();
  }, []);

  const items = Array.isArray(dashboardSeed?.items) ? dashboardSeed.items : [];

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchesRegion =
        regionFilter === '전체' || String(item.title || '').includes(regionFilter);
      const matchesStatus =
        statusFilter === '전체' || item.status === statusFilter;
      return matchesRegion && matchesStatus;
    });
  }, [items, regionFilter, statusFilter]);

  const filterSummary = useMemo(
    () => `지역: ${regionFilter} / 상태: ${statusFilter} / 건수: ${filteredItems.length}건`,
    [regionFilter, statusFilter, filteredItems.length]
  );

  return (
    <main className="dashboard-container">
      <PrintToolbar
        title="LX 부산울산 대시보드 현황"
        filterSummary={filterSummary}
        buttonLabel="인쇄하기"
      />

      <section className="no-print" aria-label="대시보드 필터">
        <label>
          지역
          <select value={regionFilter} onChange={(e) => setRegionFilter(e.target.value)}>
            <option value="전체">전체</option>
            <option value="부산">부산</option>
            <option value="울산">울산</option>
          </select>
        </label>

        <label>
          상태
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="전체">전체</option>
            <option value="진행중">진행중</option>
            <option value="완료">완료</option>
          </select>
        </label>
      </section>

      <section className="dashboard-grid" aria-label="대시보드 항목 목록">
        {filteredItems.map((item) => (
          <LxStateItemCard
            key={item.id}
            docId={item.id}
            title={item.title}
            status={item.status}
          />
        ))}
      </section>
    </main>
  );
}

export default App;
