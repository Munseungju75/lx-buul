import React, { useEffect, useMemo, useState } from 'react';
import './styles/print.css';

const STORAGE_KEY = 'lx_buul_sales_crm_v1';

const STATUS_OPTIONS = ['미접촉', '담당자 접촉', '제안·협의중', '수주완료', '제외'];
const ORG_TYPES = ['전체', '중앙부처', '지자체', '공기업·공단', '기타 공공기관'];
const REGIONS = ['전체', '부산', '울산', '부산·울산 광역'];
const SOURCES = ['전체', '토지이음(고시공고)', '나라장터(API)', '지자체 고시공고', '중앙부처 고시'];

export default function App() {
  const [data, setData] = useState({ updatedAt: '', items: [] });
  const [loading, setLoading] = useState(true);

  // 세종 대시보드형 옵션 및 가중치 상태
  const [regionFilter, setRegionFilter] = useState('전체');
  const [orgTypeFilter, setOrgTypeFilter] = useState('전체');
  const [sourceFilter, setSourceFilter] = useState('전체');
  const [gradeFilter, setGradeFilter] = useState('전체');
  const [searchText, setSearchText] = useState('');
  const [onlyHighPriority, setOnlyHighPriority] = useState(false);

  const [weights, setWeights] = useState({
    scale: 35,
    surveyFit: 45,
    recency: 20,
  });

  // 지사·담당자별 영업 진행상태 및 메모 로컬 저장
  const [crmState, setCrmState] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    } catch {
      return {};
    }
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(crmState));
  }, [crmState]);

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const res = await fetch(`./data/dashboard-data.json?t=${Date.now()}`);
      const json = await res.json();
      setData(json);
    } catch (err) {
      console.error('데이터 불러오기 실패:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  const updateCrm = (id, patch) => {
    setCrmState((prev) => ({
      ...prev,
      [id]: {
        status: prev[id]?.status || '미접촉',
        memo: prev[id]?.memo || '',
        ...patch,
      },
    }));
  };

  const resetWeights = () => {
    setWeights({ scale: 35, surveyFit: 45, recency: 20 });
    setOnlyHighPriority(false);
  };

  const scoredItems = useMemo(() => {
    const totalWeight = weights.scale + weights.surveyFit + weights.recency || 1;
    return (data.items || [])
      .map((item) => {
        const s = item.scores || { scaleScore: 70, surveyFitScore: 75, recencyScore: 70 };
        const weightedScore = Number(
          (
            (s.scaleScore * weights.scale +
              s.surveyFitScore * weights.surveyFit +
              s.recencyScore * weights.recency) /
            totalWeight
          ).toFixed(1)
        );
        const autoGrade = weightedScore >= 85 ? 'S' : weightedScore >= 75 ? 'A' : 'B';
        const userEntry = crmState[item.id] || { status: '미접촉', memo: '' };
        return {
          ...item,
          weightedScore,
          autoGrade,
          status: userEntry.status,
          memo: userEntry.memo,
        };
      })
      .filter((item) => {
        if (regionFilter !== '전체' && item.region !== regionFilter) return false;
        if (orgTypeFilter !== '전체' && item.orgType !== orgTypeFilter) return false;
        if (sourceFilter !== '전체' && item.source !== sourceFilter) return false;
        if (gradeFilter !== '전체' && item.autoGrade !== gradeFilter) return false;
        if (onlyHighPriority && item.autoGrade === 'B') return false;
        if (searchText.trim()) {
          const q = searchText.trim().toLowerCase();
          const hay = `${item.title} ${item.organization} ${item.location} ${item.demand} ${item.branch} ${item.noticeNo}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.weightedScore - a.weightedScore);
  }, [data.items, weights, regionFilter, orgTypeFilter, sourceFilter, gradeFilter, searchText, onlyHighPriority, crmState]);

  const summary = useMemo(() => {
    const sCount = scoredItems.filter((i) => i.autoGrade === 'S').length;
    const aCount = scoredItems.filter((i) => i.autoGrade === 'A').length;
    const activeCount = scoredItems.filter((i) => ['담당자 접촉', '제안·협의중', '수주완료'].includes(i.status)).length;
    return { total: scoredItems.length, sCount, aCount, activeCount };
  }, [scoredItems]);

  const exportCsv = () => {
    const headers = [
      '영업등급',
      '유망도점수',
      '고시일',
      '수집출처',
      '기관구분',
      '발주기관',
      '고시·공고번호',
      '사업명(고시제목)',
      '위치',
      '규모·금액',
      '예상측량·공간정보수요',
      '담당지사',
      '영업진행상태',
      '추진메모',
      '원문링크',
    ];
    const rows = scoredItems.map((i) => [
      `${i.autoGrade}등급`,
      i.weightedScore,
      i.noticeDate,
      i.source,
      i.orgType,
      i.organization,
      i.noticeNo,
      i.title,
      i.location,
      i.area,
      i.demand,
      i.branch,
      i.status,
      i.memo,
      i.url,
    ]);
    const csvContent =
      '\uFEFF' +
      [headers, ...rows]
        .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
        .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `LX부산울산_토지개발고시_영업보고_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
  };

  return (
    <div style={{ fontFamily: "'Pretendard', 'Malgun Gothic', sans-serif", background: '#f4f6fa', minHeight: '100vh', color: '#1e293b' }}>
      {/* 상단 헤더 */}
      <header style={{ background: '#ffffff', borderBottom: '1px solid #e2e8f0', padding: '18px 28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '21px', fontWeight: 700, color: '#0f172a' }}>
            부산·울산 토지개발 고시·공고 영업분석 대시보드
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#64748b' }}>
            토지이음 · 나라장터 API · 중앙부처 · 지자체 · 지방공기업 통합 수집 | 최종 갱신:{' '}
            {data.updatedAt ? new Date(data.updatedAt).toLocaleString('ko-KR') : '불러오는 중'}
          </p>
        </div>

        <div className="no-print" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button onClick={loadDashboardData} style={btnSecondary}>
            최신 데이터 새로고침
          </button>
          <button onClick={exportCsv} style={btnSecondary}>
            엑셀(CSV) 내보내기
          </button>
          <button onClick={() => window.print()} style={btnPrimary}>
            지사장 보고용 인쇄
          </button>
        </div>
      </header>

      {/* 요약 KPI 카드 */}
      <section style={{ padding: '18px 28px 0', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
        <KpiCard label="조회된 고시·공고 건수" value={`${summary.total}건`} accent="#2563eb" />
        <KpiCard label="S등급 (즉시 영업 착수)" value={`${summary.sCount}건`} accent="#dc2626" />
        <KpiCard label="A등급 (핵심 유망 사업)" value={`${summary.aCount}건`} accent="#d97706" />
        <KpiCard label="영업 접촉·협의 진행중" value={`${summary.activeCount}건`} accent="#059669" />
      </section>

      {/* 지역 빠른 탭 */}
      <nav className="no-print" style={{ padding: '14px 28px 0', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        {REGIONS.map((reg) => (
          <button
            key={reg}
            onClick={() => setRegionFilter(reg)}
            style={{
              padding: '7px 15px',
              borderRadius: '8px',
              border: regionFilter === reg ? '1px solid #1e293b' : '1px solid #cbd5e1',
              background: regionFilter === reg ? '#1e293b' : '#ffffff',
              color: regionFilter === reg ? '#ffffff' : '#334155',
              fontWeight: 600,
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            {reg === '전체' ? '전체 지역 요약' : `${reg}권역`}
          </button>
        ))}
      </nav>

      {/* 메인 2단 레이아웃: 좌측 가중치·필터 / 우측 상세 고시 테이블 */}
      <main style={{ padding: '16px 28px 36px', display: 'grid', gridTemplateColumns: '300px 1fr', gap: '18px', alignItems: 'start' }}>
        {/* 좌측 옵션 및 가중치 패널 */}
        <aside className="no-print" style={{ background: '#ffffff', borderRadius: '12px', padding: '18px', border: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>영업 우선순위 가중치 조절</h2>
            <button onClick={resetWeights} style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: '12px', cursor: 'pointer', fontWeight: 600 }}>
              초기화
            </button>
          </div>

          <SliderRow
            label="① 사업 규모·면적 중요도"
            value={weights.scale}
            onChange={(v) => setWeights((w) => ({ ...w, scale: v }))}
          />
          <SliderRow
            label="② 측량·공간정보 연계성"
            value={weights.surveyFit}
            onChange={(v) => setWeights((w) => ({ ...w, surveyFit: v }))}
          />
          <SliderRow
            label="③ 고시·공고 최신성"
            value={weights.recency}
            onChange={(v) => setWeights((w) => ({ ...w, recency: v }))}
          />

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', marginTop: '10px', cursor: 'pointer' }}>
            <input type="checkbox" checked={onlyHighPriority} onChange={(e) => setOnlyHighPriority(e.target.checked)} />
            S·A등급 유망 사업만 우선 보기
          </label>

          <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '16px 0' }} />

          <h3 style={{ margin: '0 0 10px', fontSize: '14px', fontWeight: 700 }}>세부 필터 및 검색</h3>

          <div style={filterGroup}>
            <span style={filterLabel}>발주기관 구분</span>
            <select value={orgTypeFilter} onChange={(e) => setOrgTypeFilter(e.target.value)} style={selectStyle}>
              {ORG_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>

          <div style={filterGroup}>
            <span style={filterLabel}>수집 출처</span>
            <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} style={selectStyle}>
              {SOURCES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div style={filterGroup}>
            <span style={filterLabel}>영업 우선순위 등급</span>
            <select value={gradeFilter} onChange={(e) => setGradeFilter(e.target.value)} style={selectStyle}>
              <option value="전체">전체 등급 (S/A/B)</option>
              <option value="S">S등급 (85점 이상 · 즉시 착수)</option>
              <option value="A">A등급 (75~84점 · 핵심 유망)</option>
              <option value="B">B등급 (75점 미만 · 추적 관리)</option>
            </select>
          </div>

          <div style={filterGroup}>
            <span style={filterLabel}>사업명·기관·지역 검색</span>
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="예: 강서구, 산업단지, 확정측량"
              style={inputStyle}
            />
          </div>

          <div style={{ marginTop: '14px', padding: '10px', background: '#f8fafc', borderRadius: '8px', fontSize: '12px', color: '#475569', lineHeight: 1.5 }}>
            <strong>등급 산출 기준 안내</strong>
            <br />• <b>S등급(85점↑):</b> 대규모 개발·측량 직접 연계 고시
            <br />• <b>A등급(75~84점):</b> 실시계획·보상 등 후속 측량 유망
            <br />• <b>B등급(75점↓):</b> 중장기 모니터링 대상
          </div>
        </aside>

        {/* 우측 상세 고시 테이블 */}
        <section style={{ background: '#ffffff', borderRadius: '12px', padding: '18px', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>
              상세 고시·공고 영업 목록 ({scoredItems.length}건)
            </h2>
            <span style={{ fontSize: '12px', color: '#64748b' }}>
              가중치 합산 점수순 자동 정렬 · 상태 및 메모는 자동 저장됩니다
            </span>
          </div>

          {loading ? (
            <p style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>고시 데이터를 불러오는 중입니다...</p>
          ) : scoredItems.length === 0 ? (
            <p style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>조건에 일치하는 고시·공고 내역이 없습니다.</p>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', minWidth: '1050px' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderTop: '1px solid #cbd5e1', borderBottom: '1px solid #cbd5e1', textAlign: 'left' }}>
                  <th style={thStyle}>등급/점수</th>
                  <th style={thStyle}>고시일·출처</th>
                  <th style={thStyle}>기관구분·발주기관</th>
                  <th style={thStyle}>사업명(고시제목) 및 고시번호</th>
                  <th style={thStyle}>위치 / 면적·규모</th>
                  <th style={thStyle}>예상 측량·공간정보 수요</th>
                  <th style={thStyle}>담당지사</th>
                  <th style={thStyle}>영업상태 / 추진메모</th>
                </tr>
              </thead>
              <tbody>
                {scoredItems.map((item) => (
                  <tr key={item.id} style={{ borderBottom: '1px solid #e2e8f0', verticalAlign: 'top' }}>
                    <td style={tdStyle}>
                      <span style={badgeStyle(item.autoGrade)}>{item.autoGrade}등급</span>
                      <div style={{ marginTop: '4px', fontWeight: 700, color: '#2563eb' }}>{item.weightedScore}점</div>
                    </td>
                    <td style={tdStyle}>
                      <div style={{ fontWeight: 600 }}>{item.noticeDate}</div>
                      <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>{item.source}</div>
                    </td>
                    <td style={tdStyle}>
                      <span style={{ display: 'inline-block', padding: '2px 6px', borderRadius: '4px', background: '#eff6ff', color: '#1d4ed8', fontSize: '11px', fontWeight: 600 }}>
                        {item.orgType}
                      </span>
                      <div style={{ marginTop: '4px', fontWeight: 600 }}>{item.organization}</div>
                    </td>
                    <td style={{ ...tdStyle, maxWidth: '280px' }}>
                      <a href={item.url} target="_blank" rel="noreferrer" style={{ color: '#0f172a', fontWeight: 700, textDecoration: 'none' }}>
                        {item.title} ↗
                      </a>
                      <div style={{ fontSize: '11px', color: '#64748b', marginTop: '3px' }}>{item.noticeNo}</div>
                    </td>
                    <td style={tdStyle}>
                      <div>{item.location}</div>
                      <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>{item.area}</div>
                    </td>
                    <td style={{ ...tdStyle, color: '#0f766e', fontWeight: 600 }}>{item.demand}</td>
                    <td style={{ ...tdStyle, fontWeight: 600 }}>{item.branch}</td>
                    <td style={{ ...tdStyle, minWidth: '185px' }}>
                      <select
                        value={item.status}
                        onChange={(e) => updateCrm(item.id, { status: e.target.value })}
                        style={{ ...selectStyle, marginBottom: '5px', padding: '4px 6px', fontSize: '12px' }}
                      >
                        {STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={item.memo}
                        onChange={(e) => updateCrm(item.id, { memo: e.target.value })}
                        placeholder="발주처 담당자·협의 메모"
                        style={{ ...inputStyle, padding: '4px 6px', fontSize: '12px' }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </main>
    </div>
  );
}

function KpiCard({ label, value, accent }) {
  return (
    <div style={{ background: '#ffffff', borderRadius: '10px', padding: '14px 16px', border: '1px solid #e2e8f0' }}>
      <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: '22px', fontWeight: 800, color: accent, marginTop: '4px' }}>{value}</div>
    </div>
  );
}

function SliderRow({ label, value, onChange }) {
  return (
    <div style={{ marginBottom: '12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
        <span>{label}</span>
        <strong style={{ color: '#2563eb' }}>{value}%</strong>
      </div>
      <input
        type="range"
        min="0"
        max="100"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ width: '100%', accentColor: '#2563eb' }}
      />
    </div>
  );
}

const btnPrimary = {
  background: '#2563eb',
  color: '#ffffff',
  border: 'none',
  borderRadius: '8px',
  padding: '8px 14px',
  fontSize: '13px',
  fontWeight: 600,
  cursor: 'pointer',
};

const btnSecondary = {
  background: '#ffffff',
  color: '#1e293b',
  border: '1px solid #cbd5e1',
  borderRadius: '8px',
  padding: '8px 14px',
  fontSize: '13px',
  fontWeight: 600,
  cursor: 'pointer',
};

const filterGroup = { marginBottom: '10px' };
const filterLabel = { display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '4px' };
const selectStyle = { width: '100%', padding: '7px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', background: '#fff' };
const inputStyle = { width: '100%', boxSizing: 'border-box', padding: '7px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px' };
const thStyle = { padding: '10px 8px', fontWeight: 700, color: '#334155', whiteSpace: 'nowrap' };
const tdStyle = { padding: '10px 8px', lineHeight: 1.45 };

function badgeStyle(grade) {
  const map = {
    S: { bg: '#fee2e2', color: '#b91c1c' },
    A: { bg: '#fef3c7', color: '#b45309' },
    B: { bg: '#e2e8f0', color: '#334155' },
  };
  const c = map[grade] || map.B;
  return {
    display: 'inline-block',
    padding: '2px 8px',
    borderRadius: '6px',
    fontWeight: 800,
    fontSize: '12px',
    background: c.bg,
    color: c.color,
  };
}
