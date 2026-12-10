import React, { useEffect, useMemo, useState } from 'react';
import './styles/print.css';

const STORAGE_KEY = 'lx_buul_sales_crm_v1';

const STATUS_OPTIONS = ['미접촉', '담당자 접촉', '제안·협의중', '수주완료', '제외'];
const ORG_TYPES = ['전체', '중앙부처', '지자체', '공기업·공단', '기타 공공기관'];
const REGIONS = ['전체', '부산', '울산', '부산·울산 광역'];
const SOURCES = [
  '전체',
  '토지이음 고시정보',
  '부산광역시 고시정보',
  '울산광역시 고시정보',
  'LH 입찰정보',
  '나라장터 입찰정보',
  '환경영향평가 정보',
];
const PERMIT_TYPES = ['전체', '건축허가', '건축승인', '건축신고'];
const BUILDING_CATEGORIES = ['전체', '공동주택·주거', '업무·근린생활', '공장·물류창고', '기타 건축물'];

function getPermitWindowInfo(permitDate) {
  const start = new Date(permitDate);
  const daysElapsed = Number.isNaN(start.getTime())
    ? 0
    : Math.max(0, Math.floor((Date.now() - start.getTime()) / 86400000));
  const inGoldenWindow = daysElapsed >= 14 && daysElapsed <= 180;
  const phaseLabel =
    daysElapsed < 14
      ? '허가 직후(2주 전)'
      : daysElapsed <= 180
        ? '접수 집중기(2주~6개월)'
        : '6개월 경과';
  return { daysElapsed, inGoldenWindow, phaseLabel };
}

export default function App() {
  const [activeTab, setActiveTab] = useState('notices');
  const [data, setData] = useState({ updatedAt: '', items: [], buildingPermits: [] });
  const [loading, setLoading] = useState(true);

  const [regionFilter, setRegionFilter] = useState('전체');
  const [orgTypeFilter, setOrgTypeFilter] = useState('전체');
  const [sourceFilter, setSourceFilter] = useState('전체');
  const [gradeFilter, setGradeFilter] = useState('전체');
  const [permitTypeFilter, setPermitTypeFilter] = useState('전체');
  const [buildingCategoryFilter, setBuildingCategoryFilter] = useState('전체');
  const [onlyGoldenWindow, setOnlyGoldenWindow] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [onlyHighPriority, setOnlyHighPriority] = useState(false);

  const [weights, setWeights] = useState({
    scale: 35,
    surveyFit: 45,
    recency: 20,
  });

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
      setData({
        updatedAt: json.updatedAt || '',
        items: json.items || [],
        buildingPermits: json.buildingPermits || [],
      });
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

  const permitItems = useMemo(() => {
    return (data.buildingPermits || [])
      .map((p) => {
        const win = getPermitWindowInfo(p.permitDate);
        const userEntry = crmState[p.id] || { status: '미접촉', memo: '' };
        return {
          ...p,
          ...win,
          status: userEntry.status,
          memo: userEntry.memo,
        };
      })
      .filter((p) => {
        if (regionFilter !== '전체' && regionFilter !== '부산·울산 광역' && p.region !== regionFilter) return false;
        if (permitTypeFilter !== '전체' && (p.permitType || '건축허가') !== permitTypeFilter) return false;
        if (buildingCategoryFilter !== '전체' && (p.buildingCategory || '기타 건축물') !== buildingCategoryFilter) return false;
        if (onlyGoldenWindow && !p.inGoldenWindow) return false;
        if (searchText.trim()) {
          const q = searchText.trim().toLowerCase();
          const hay = `${p.permitDate} ${p.permitType || ''} ${p.location} ${p.buildingType} ${p.buildingCategory || ''} ${p.permitNo} ${p.area} ${p.demand} ${p.branch}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.daysElapsed - b.daysElapsed);
  }, [data.buildingPermits, regionFilter, permitTypeFilter, buildingCategoryFilter, onlyGoldenWindow, searchText, crmState]);

  const summary = useMemo(() => {
    const sCount = scoredItems.filter((i) => i.autoGrade === 'S').length;
    const aCount = scoredItems.filter((i) => i.autoGrade === 'A').length;
    const goldenPermitCount = (data.buildingPermits || []).filter(
      (p) => getPermitWindowInfo(p.permitDate).inGoldenWindow
    ).length;
    return {
      noticeTotal: scoredItems.length,
      sCount,
      aCount,
      goldenPermitCount,
    };
  }, [scoredItems, data.buildingPermits]);

  const exportCsv = () => {
    const isPermitTab = activeTab === 'permits';
    const headers = isPermitTab
      ? [
          '구분(허가·승인·신고)',
          '인허가일',
          '경과일수',
          '소재지',
          '건축 종류',
          '접수예상구간',
          '허가번호',
          '지역',
          '면적·규모',
          '예상측량수요',
          '담당지사',
          '영업진행상태',
          '추진메모',
        ]
      : [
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

    const rows = isPermitTab
      ? permitItems.map((p) => [
          p.permitType || '건축허가',
          p.permitDate,
          `D+${p.daysElapsed}일`,
          p.location,
          p.buildingType,
          p.phaseLabel,
          p.permitNo,
          p.region,
          p.area,
          p.demand,
          p.branch,
          p.status,
          p.memo,
        ])
      : scoredItems.map((i) => [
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
    link.download = `LX부산울산_${isPermitTab ? '건축인허가_6개월' : '고시입찰영업_6개월'}_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
  };

  return (
    <div style={{ fontFamily: "'Pretendard', 'Malgun Gothic', sans-serif", background: '#f4f6fa', minHeight: '100vh', color: '#1e293b' }}>
      <header style={{ background: '#ffffff', borderBottom: '1px solid #e2e8f0', padding: '18px 28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '21px', fontWeight: 700, color: '#0f172a' }}>
            부산·울산 토지개발 고시·건축인허가 영업분석 대시보드
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#64748b' }}>
            검색시점 최근 6개월(180일) 기준 자동 수집 · 최종 갱신:{' '}
            {data.updatedAt ? new Date(data.updatedAt).toLocaleString('ko-KR') : '불러오는 중'}
          </p>
        </div>

        <div className="no-print" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button onClick={loadDashboardData} style={btnSecondary}>
            최신 데이터 새로고침
          </button>
          <button onClick={exportCsv} style={btnSecondary}>
            현재 탭 엑셀(CSV) 내보내기
          </button>
          <button onClick={() => window.print()} style={btnPrimary}>
            지사장 보고용 인쇄
          </button>
        </div>
      </header>

      <section style={{ padding: '18px 28px 0', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
        <KpiCard label="고시·입찰 영업 대상 (6개월)" value={`${summary.noticeTotal}건`} accent="#2563eb" />
        <KpiCard label="S등급 (즉시 영업 착수)" value={`${summary.sCount}건`} accent="#dc2626" />
        <KpiCard label="A등급 (핵심 유망 사업)" value={`${summary.aCount}건`} accent="#d97706" />
        <KpiCard label="건축인허가 접수대상 (2주~6개월)" value={`${summary.goldenPermitCount}건`} accent="#059669" />
      </section>

      <nav className="no-print" style={{ padding: '14px 28px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            onClick={() => setActiveTab('notices')}
            style={{
              padding: '8px 16px',
              borderRadius: '8px',
              border: activeTab === 'notices' ? '1px solid #1d4ed8' : '1px solid #cbd5e1',
              background: activeTab === 'notices' ? '#1d4ed8' : '#ffffff',
              color: activeTab === 'notices' ? '#ffffff' : '#334155',
              fontWeight: 700,
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            1. 고시·입찰 영업 목록 ({scoredItems.length})
          </button>
          <button
            onClick={() => setActiveTab('permits')}
            style={{
              padding: '8px 16px',
              borderRadius: '8px',
              border: activeTab === 'permits' ? '1px solid #047857' : '1px solid #cbd5e1',
              background: activeTab === 'permits' ? '#047857' : '#ffffff',
              color: activeTab === 'permits' ? '#ffffff' : '#334155',
              fontWeight: 700,
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            2. 건축 인허가 (허가·승인·신고 6개월) ({permitItems.length})
          </button>
        </div>

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {REGIONS.map((reg) => (
            <button
              key={reg}
              onClick={() => setRegionFilter(reg)}
              style={{
                padding: '6px 13px',
                borderRadius: '8px',
                border: regionFilter === reg ? '1px solid #1e293b' : '1px solid #cbd5e1',
                background: regionFilter === reg ? '#1e293b' : '#ffffff',
                color: regionFilter === reg ? '#ffffff' : '#334155',
                fontWeight: 600,
                fontSize: '12px',
                cursor: 'pointer',
              }}
            >
              {reg === '전체' ? '전체 지역' : reg}
            </button>
          ))}
        </div>
      </nav>

      <main style={{ padding: '16px 28px 36px', display: 'grid', gridTemplateColumns: '300px 1fr', gap: '18px', alignItems: 'start' }}>
        <aside className="no-print" style={{ background: '#ffffff', borderRadius: '12px', padding: '18px', border: '1px solid #e2e8f0' }}>
          {activeTab === 'notices' ? (
            <>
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

              <div style={filterGroup}>
                <span style={filterLabel}>수집 출처 (6대 기초자료)</span>
                <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} style={selectStyle}>
                  {SOURCES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div style={filterGroup}>
                <span style={filterLabel}>발주기관 구분</span>
                <select value={orgTypeFilter} onChange={(e) => setOrgTypeFilter(e.target.value)} style={selectStyle}>
                  {ORG_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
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
            </>
          ) : (
            <>
              <h2 style={{ margin: '0 0 12px', fontSize: '15px', fontWeight: 700 }}>건축 인허가 조건 필터</h2>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', marginBottom: '12px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={onlyGoldenWindow}
                  onChange={(e) => setOnlyGoldenWindow(e.target.checked)}
                />
                허가 후 2주~6개월(14~180일) 접수대상만 보기
              </label>

              <div style={filterGroup}>
                <span style={filterLabel}>인허가 구분 (허가·승인·신고)</span>
                <select value={permitTypeFilter} onChange={(e) => setPermitTypeFilter(e.target.value)} style={selectStyle}>
                  {PERMIT_TYPES.map((pt) => (
                    <option key={pt} value={pt}>{pt}</option>
                  ))}
                </select>
              </div>

              <div style={filterGroup}>
                <span style={filterLabel}>건축 종류 구분</span>
                <select value={buildingCategoryFilter} onChange={(e) => setBuildingCategoryFilter(e.target.value)} style={selectStyle}>
                  {BUILDING_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div style={{ padding: '10px', background: '#ecfdf5', borderRadius: '8px', fontSize: '12px', color: '#065f46', lineHeight: 1.5, marginTop: '10px' }}>
                <strong>수집 기준 안내 (최근 6개월)</strong>
                <br />• 건축허가·건축승인·건축신고 내역을 최근 180일 기준으로 조회합니다.
                <br />• <b>허가 후 2주~6개월 구간</b>에 경계·현황·착공 전 측량 접수가 집중됩니다.
              </div>
            </>
          )}

          <div style={{ ...filterGroup, marginTop: '12px' }}>
            <span style={filterLabel}>{activeTab === 'notices' ? '사업명·기관·지역 검색' : '소재지·건축 종류·허가번호 검색'}</span>
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={activeTab === 'notices' ? '예: 강서구, LH, 환경영향평가' : '예: 좌동, 공장, 공동주택'}
              style={inputStyle}
            />
          </div>
        </aside>

        <section style={{ background: '#ffffff', borderRadius: '12px', padding: '18px', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
          {activeTab === 'notices' ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>
                  고시·입찰 영업 목록 (최근 6개월 · {scoredItems.length}건)
                </h2>
                <span style={{ fontSize: '12px', color: '#64748b' }}>
                  토지이음 · 부산시 · 울산시 · LH · 나라장터 · 환경영향평가 통합
                </span>
              </div>

              {loading ? (
                <p style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>데이터를 불러오는 중입니다...</p>
              ) : scoredItems.length === 0 ? (
                <p style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>조건에 일치하는 고시·입찰 내역이 없습니다.</p>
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
                          <div style={{ fontSize: '11px', color: '#2563eb', fontWeight: 600, marginTop: '2px' }}>{item.source}</div>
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
            </>
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>
                  건축 인허가 목록 (허가·승인·신고 · 최근 6개월 · {permitItems.length}건)
                </h2>
                <span style={{ fontSize: '12px', color: '#047857', fontWeight: 600 }}>
                  인허가일 · 소재지 · 건축 종류 중심 정리 (경과일 오름차순)
                </span>
              </div>

              {permitItems.length === 0 ? (
                <p style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                  조건에 일치하는 건축인허가 건이 없습니다. 좌측 필터 체크를 해제해 전체 기간을 확인해 보세요.
                </p>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', minWidth: '1050px' }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderTop: '1px solid #cbd5e1', borderBottom: '1px solid #cbd5e1', textAlign: 'left' }}>
                      <th style={thStyle}>인허가일 / 구분</th>
                      <th style={thStyle}>소재지</th>
                      <th style={thStyle}>건축 종류</th>
                      <th style={thStyle}>접수예상구간</th>
                      <th style={thStyle}>규모·면적</th>
                      <th style={thStyle}>예상 측량수요</th>
                      <th style={thStyle}>담당지사</th>
                      <th style={thStyle}>영업상태 / 추진메모</th>
                    </tr>
                  </thead>
                  <tbody>
                    {permitItems.map((p) => (
                      <tr key={p.id} style={{ borderBottom: '1px solid #e2e8f0', verticalAlign: 'top' }}>
                        <td style={tdStyle}>
                          <span style={{ display: 'inline-block', padding: '2px 6px', borderRadius: '4px', background: '#e0f2fe', color: '#0369a1', fontSize: '11px', fontWeight: 700, marginBottom: '3px' }}>
                            {p.permitType || '건축허가'}
                          </span>
                          <div style={{ fontWeight: 700, color: '#0f172a' }}>{p.permitDate}</div>
                          <div style={{ fontSize: '12px', color: '#047857', fontWeight: 700 }}>경과 D+{p.daysElapsed}일</div>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>{p.permitNo}</div>
                        </td>
                        <td style={{ ...tdStyle, maxWidth: '240px' }}>
                          <span style={{ display: 'inline-block', padding: '1px 6px', borderRadius: '4px', background: '#f1f5f9', color: '#334155', fontSize: '11px', fontWeight: 600, marginBottom: '3px' }}>
                            {p.region}
                          </span>
                          <div style={{ fontWeight: 700, color: '#0f172a' }}>{p.location}</div>
                        </td>
                        <td style={{ ...tdStyle, maxWidth: '230px' }}>
                          <span style={{ display: 'inline-block', padding: '2px 6px', borderRadius: '4px', background: '#ecfdf5', color: '#047857', fontSize: '11px', fontWeight: 600, marginBottom: '3px' }}>
                            {p.buildingCategory || '기타 건축물'}
                          </span>
                          <div style={{ fontWeight: 600, color: '#1e293b' }}>{p.buildingType}</div>
                        </td>
                        <td style={tdStyle}>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '3px 8px',
                              borderRadius: '6px',
                              fontSize: '11px',
                              fontWeight: 700,
                              background: p.inGoldenWindow ? '#d1fae5' : '#e2e8f0',
                              color: p.inGoldenWindow ? '#065f46' : '#475569',
                            }}
                          >
                            {p.phaseLabel}
                          </span>
                        </td>
                        <td style={tdStyle}>{p.area}</td>
                        <td style={{ ...tdStyle, color: '#0f766e', fontWeight: 600 }}>{p.demand}</td>
                        <td style={{ ...tdStyle, fontWeight: 600 }}>{p.branch}</td>
                        <td style={{ ...tdStyle, minWidth: '185px' }}>
                          <select
                            value={p.status}
                            onChange={(e) => updateCrm(p.id, { status: e.target.value })}
                            style={{ ...selectStyle, marginBottom: '5px', padding: '4px 6px', fontSize: '12px' }}
                          >
                            {STATUS_OPTIONS.map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={p.memo}
                            onChange={(e) => updateCrm(p.id, { memo: e.target.value })}
                            placeholder="건축주·설계사무소 메모"
                            style={{ ...inputStyle, padding: '4px 6px', fontSize: '12px' }}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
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
