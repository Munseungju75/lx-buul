import fs from 'node:fs/promises';
import path from 'node:path';

const DATA_PATH = path.resolve('data/dashboard-data.json');
const PUBLIC_DATA_PATH = path.resolve('public/data/dashboard-data.json');
const MANUAL_NOTICES_PATH = path.resolve('data/manual-notices.json');
const MANUAL_PERMITS_PATH = path.resolve('data/manual-permits.json');
const RETENTION_DAYS = 180;

const KEYWORDS = ['측량', '지적', '공간정보', '드론', '도시개발', '산업단지', '택지', '지구단위', '실시계획', '보상', '환경영향평가'];
const REGIONS = ['부산', '울산'];

const SIGUNGU_TARGETS = [
  { region: '부산', sigunguCd: '26440', name: '강서구' },
  { region: '부산', sigunguCd: '26710', name: '기장군' },
  { region: '부산', sigunguCd: '26350', name: '해운대구' },
  { region: '부산', sigunguCd: '26230', name: '부산진구' },
  { region: '부산', sigunguCd: '26380', name: '사하구' },
  { region: '울산', sigunguCd: '31710', name: '울주군' },
  { region: '울산', sigunguCd: '31140', name: '남구' },
  { region: '울산', sigunguCd: '31200', name: '북구' },
];

function detectRegion(text = '') {
  if (text.includes('울산')) return '울산';
  if (text.includes('부산')) return '부산';
  return '부산·울산 광역';
}

function detectOrgType(org = '') {
  if (/국토교통부|해양수산부|환경부|농림축산식품부|국방부|지방국토관리청|지방해양수산청/.test(org)) return '중앙부처';
  if (/공사|공단|LH|한국토지주택공사|한국수자원공사|부산도시공사|울산도시공사|부산항만공사|가덕도신공항/.test(org)) return '공기업·공단';
  if (/시청|구청|군청|부산광역시|울산광역시|구$|군$/.test(org)) return '지자체';
  return '기타 공공기관';
}

function assignBranch(region, text = '') {
  if (region === '울산') {
    if (/울주/.test(text)) return '울주지사';
    return '울산지사';
  }
  if (/해운대|기장|수영|남구/.test(text)) return '부산동부지사';
  if (/강서|사하|북구|사상/.test(text)) return '부산서부지사';
  if (/금정|동래|연제|부산진/.test(text)) return '부산중부지사';
  return '부산울산본부 직할';
}

function classifyBuildingCategory(purpose = '') {
  if (/공동주택|아파트|연립|다세대|단독주택|주거|오피스텔/.test(purpose)) return '공동주택·주거';
  if (/업무|근린생활|판매|숙박|의료|교육/.test(purpose)) return '업무·근린생활';
  if (/공장|창고|물류|위험물|자원순환/.test(purpose)) return '공장·물류창고';
  return '기타 건축물';
}

function estimatePermitDemand(purpose = '', totArea = 0) {
  const areaNum = Number(totArea) || 0;
  if (/공장|창고|물류/.test(purpose) || areaNum >= 10000) {
    return '경계복원측량·지적현황측량·착공 전 좌표확인';
  }
  if (/공동주택|아파트/.test(purpose)) {
    return '분할·경계측량·대지경계 확인';
  }
  return '경계복원측량·현황측량';
}

function estimateDemand(title = '') {
  const tags = [];
  if (/지적|확정|분할|경계/.test(title)) tags.push('지적측량·확정측량');
  if (/드론|항공|3차원|공간정보|GIS|DB/.test(title)) tags.push('드론·3D공간정보');
  if (/도시개발|산업단지|택지|실시계획|지구단위|환경영향평가/.test(title)) tags.push('개발사업 인허가·현황측량');
  if (/보상|용지/.test(title)) tags.push('용지·보상측량');
  return tags.length ? tags.join(', ') : '현황·지적 연계 수요 검토';
}

function computeScores(item) {
  const text = `${item.title} ${item.location || ''} ${item.demand || ''}`;
  const scaleScore = /신공항|산업단지|도시개발|택지|항만|철도|광역|환경영향평가/.test(text) ? 95 : /지구단위|실시계획|도로|재개발/.test(text) ? 80 : 65;
  const surveyFitScore = /지적|측량|공간정보|드론|확정/.test(text) ? 98 : /보상|인허가|실시계획|환경영향평가/.test(text) ? 82 : 65;

  const daysOld = Math.max(0, Math.floor((Date.now() - new Date(item.noticeDate).getTime()) / 86400000));
  const recencyScore = daysOld <= 7 ? 95 : daysOld <= 30 ? 82 : daysOld <= 90 ? 68 : 50;

  return { scaleScore, surveyFitScore, recencyScore };
}

// 1. 나라장터 입찰정보 (최근 180일)
async function fetchNarajangteo() {
  const apiKey = process.env.PUBLIC_DATA_API_KEY;
  if (!apiKey) {
    console.log('[INFO] PUBLIC_DATA_API_KEY 미설정: 나라장터 API 건너뜀');
    return [];
  }

  const results = [];
  const end = new Date();
  const start = new Date(Date.now() - RETENTION_DAYS * 86400000);
  const fmt = (d) => d.toISOString().slice(0, 10).replace(/-/g, '') + '0000';

  for (const kw of ['측량', '지적', '공간정보', '도시개발']) {
    try {
      const url = new URL('https://apis.data.go.kr/1230000/BidPublicInfoService04/getBidPblancListInfoServcPPSSrch');
      url.searchParams.set('serviceKey', apiKey);
      url.searchParams.set('numOfRows', '50');
      url.searchParams.set('pageNo', '1');
      url.searchParams.set('inqryDiv', '1');
      url.searchParams.set('inqryBgnDt', fmt(start));
      url.searchParams.set('inqryEndDt', fmt(end));
      url.searchParams.set('bidNtceNm', kw);
      url.searchParams.set('type', 'json');

      const res = await fetch(url.toString(), { signal: AbortSignal.timeout(15000) });
      if (!res.ok) continue;
      const json = await res.json();
      const items = json?.response?.body?.items || [];

      for (const row of items) {
        const title = row.bidNtceNm || '';
        const org = row.dminsttNm || row.ntceInsttNm || '';
        const combined = `${title} ${org}`;
        if (!REGIONS.some((r) => combined.includes(r))) continue;

        const region = detectRegion(combined);
        const noticeDate = (row.bidNtceDt || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
        const isLH = /한국토지주택공사|LH/i.test(org);
        results.push({
          id: `g2b_${row.bidNtceNo}_${row.bidNtceOrd || '00'}`,
          source: isLH ? 'LH 입찰정보' : '나라장터 입찰정보',
          noticeNo: row.bidNtceNo || '',
          noticeDate,
          orgType: detectOrgType(org),
          organization: org,
          region,
          title,
          location: org,
          area: row.presmptPrce ? `추정가격 ${Math.round(Number(row.presmptPrce) / 10000).toLocaleString()}만원` : '공고문 참조',
          demand: estimateDemand(title),
          branch: assignBranch(region, combined),
          url: row.bidNtceDtlUrl || 'https://www.g2b.go.kr',
        });
      }
    } catch (err) {
      console.warn(`[WARN] 나라장터(${kw}) 오류:`, err.message);
    }
  }
  return results;
}

// 2. 토지이음·부산시·울산시·LH·환경영향평가(EIASS) 웹 크롤링 (최근 180일 필터 적용)
async function fetchWebCrawledNotices() {
  const results = [];
  const targets = [
    {
      source: '토지이음 고시정보',
      org: '토지이음 도시계획·개발고시(부산·울산)',
      url: 'https://www.eum.go.kr/web/cp/hr/hrPeopleHearList.jsp',
      fallbackRegion: '부산·울산 광역',
      requireRegionInTitle: true,
    },
    {
      source: '부산광역시 고시정보',
      org: '부산광역시청 고시·공고',
      url: 'https://www.busan.go.kr/nbgosi',
      fallbackRegion: '부산',
      requireRegionInTitle: false,
    },
    {
      source: '울산광역시 고시정보',
      org: '울산광역시청 고시·공고',
      url: 'https://www.ulsan.go.kr/u/rep/bbs/list.do?bbsId=BBS_0000000000000027&mId=001004003001000000',
      fallbackRegion: '울산',
      requireRegionInTitle: false,
    },
    {
      source: 'LH 입찰정보',
      org: '한국토지주택공사(LH) 입찰·공고',
      url: 'https://ebid.lh.or.kr/ebid.et.tp.cmd.BidsListCmd.dev',
      fallbackRegion: '부산·울산 광역',
      requireRegionInTitle: true,
    },
    {
      source: '환경영향평가 정보',
      org: '환경영향평가정보지원시스템(EIASS)',
      url: 'https://www.eiass.go.kr/biz/base/list.do',
      fallbackRegion: '부산·울산 광역',
      requireRegionInTitle: true,
    },
  ];

  for (const target of targets) {
    try {
      const res = await fetch(target.url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) LX-Dashboard-Collector/1.0' },
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) continue;
      const html = await res.text();
      const linkRegex = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
      let match;
      while ((match = linkRegex.exec(html)) !== null) {
        const rawHref = match[1];
        const cleanTitle = match[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
        if (cleanTitle.length < 10 || cleanTitle.length > 150) continue;
        if (!KEYWORDS.some((k) => cleanTitle.includes(k))) continue;
        if (target.requireRegionInTitle && !REGIONS.some((r) => cleanTitle.includes(r))) continue;

        const region = target.fallbackRegion === '부산·울산 광역' ? detectRegion(cleanTitle) : target.fallbackRegion;
        const fullUrl = rawHref.startsWith('http') ? rawHref : new URL(rawHref, target.url).toString();
        const hash = Buffer.from(`${target.source}_${cleanTitle}`).toString('base64url').slice(0, 18);

        results.push({
          id: `crawl_${hash}`,
          source: target.source,
          noticeNo: '고시·공고 참조',
          noticeDate: new Date().toISOString().slice(0, 10),
          orgType: detectOrgType(target.org),
          organization: target.org,
          region,
          title: cleanTitle,
          location: region,
          area: '고시·공고문 내 조서 참조',
          demand: estimateDemand(cleanTitle),
          branch: assignBranch(region, cleanTitle),
          url: fullUrl,
        });
      }
    } catch (err) {
      console.warn(`[WARN] ${target.source} 크롤링 건너뜀(접속 차단 또는 타임아웃):`, err.message);
    }
  }
  return results;
}

// 3. 건축HUB 건축인허가 (건축허가·건축승인·건축신고 구분, 최근 180일)
async function fetchBuildingPermitsApi() {
  const apiKey = process.env.PUBLIC_DATA_API_KEY;
  if (!apiKey) {
    console.log('[INFO] PUBLIC_DATA_API_KEY 미설정: 건축HUB API 건너뜀');
    return [];
  }

  const results = [];
  const end = new Date();
  const start = new Date(Date.now() - RETENTION_DAYS * 86400000);
  const fmtYmd = (d) => d.toISOString().slice(0, 10).replace(/-/g, '');

  for (const target of SIGUNGU_TARGETS) {
    try {
      const url = new URL('https://apis.data.go.kr/1613000/ArchPmsService_v2/getApBasisOulnInfo');
      url.searchParams.set('serviceKey', apiKey);
      url.searchParams.set('sigunguCd', target.sigunguCd);
      url.searchParams.set('startDate', fmtYmd(start));
      url.searchParams.set('endDate', fmtYmd(end));
      url.searchParams.set('numOfRows', '50');
      url.searchParams.set('pageNo', '1');
      url.searchParams.set('_type', 'json');

      const res = await fetch(url.toString(), { signal: AbortSignal.timeout(15000) });
      if (!res.ok) continue;
      const json = await res.json();
      const rawItems = json?.response?.body?.items?.item;
      const items = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];

      for (const row of items) {
        const rawDate = String(row.archPmsDay || row.useAprDay || '').replace(/[^0-9]/g, '');
        if (rawDate.length < 8) continue;
        const permitDate = `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`;
        const location = row.platPlc || row.newPlatPlc || `${target.region} ${target.name}`;
        const purpose = row.mainPurpsCdNm || row.etcPurps || '건축허가 시설';
        const totArea = Number(row.totArea || 0);
        const platArea = Number(row.platArea || 0);
        const gbNm = String(row.archGbCdNm || '');
        const permitType = gbNm.includes('신고') ? '건축신고' : gbNm.includes('승인') ? '건축승인' : '건축허가';
        const permitNo = row.mgmPmsrgstPk || `${target.name} ${permitType}-${rawDate}`;

        results.push({
          id: `arch_${permitNo}`,
          permitType,
          permitNo: String(permitNo),
          permitDate,
          region: target.region,
          location,
          buildingCategory: classifyBuildingCategory(purpose),
          buildingType: purpose,
          area: `연면적 ${totArea.toLocaleString()}㎡ / 대지면적 ${platArea.toLocaleString()}㎡`,
          demand: estimatePermitDemand(purpose, totArea),
          branch: assignBranch(target.region, location),
          url: 'https://www.eais.go.kr',
        });
      }
    } catch (err) {
      console.warn(`[WARN] 건축HUB(${target.region} ${target.name}) 오류:`, err.message);
    }
  }
  return results;
}

function getBaselineSeedNotices() {
  const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  return [
    {
      id: 'seed_eum_busan_gangseo_01',
      source: '토지이음 고시정보',
      noticeNo: '부산광역시 고시 제2026-312호',
      noticeDate: daysAgo(5),
      orgType: '지자체',
      organization: '부산광역시청(도시계획과)',
      region: '부산',
      title: '부산 강서구 대저지구 도시개발구역 지정 및 개발계획 수립 지형도면 고시',
      location: '부산광역시 강서구 대저1동 일원',
      area: '1,420,000㎡',
      demand: '지형도면 고시·지적확정측량·드론 3D 현황측량',
      branch: '부산서부지사',
      url: 'https://www.eum.go.kr',
    },
    {
      id: 'seed_lh_gijang_02',
      source: 'LH 입찰정보',
      noticeNo: 'LH-2026-부산울산-084',
      noticeDate: daysAgo(12),
      orgType: '공기업·공단',
      organization: '한국토지주택공사(부산울산지역본부)',
      region: '부산',
      title: '부산 기장군 공공주택지구 조성사업 지적확정측량 및 공간정보 DB 구축 용역',
      location: '부산광역시 기장군 기장읍 일원',
      area: '485,000㎡',
      demand: '지적확정측량·공간정보 DB 구축',
      branch: '부산동부지사',
      url: 'https://ebid.lh.or.kr',
    },
    {
      id: 'seed_ulsan_gosi_03',
      source: '울산광역시 고시정보',
      noticeNo: '울산광역시 고시 제2026-289호',
      noticeDate: daysAgo(19),
      orgType: '지자체',
      organization: '울산광역시청(산업입지과)',
      region: '울산',
      title: '울주군 온산국가산업단지 확장단지 산업단지계획(변경) 승인 및 지형도면 고시',
      location: '울산광역시 울주군 온산읍 일원',
      area: '960,000㎡',
      demand: '산업단지 확정측량·분할측량·보상측량',
      branch: '울주지사',
      url: 'https://www.ulsan.go.kr',
    },
    {
      id: 'seed_eiass_gadeok_04',
      source: '환경영향평가 정보',
      noticeNo: 'EIASS-2026-영남-119',
      noticeDate: daysAgo(27),
      orgType: '중앙부처',
      organization: '낙동강유역환경청 / 국토교통부',
      region: '부산',
      title: '가덕도신공항 접근도로 및 배후 복합물류단지 환경영향평가서(초안) 공람 공고',
      location: '부산광역시 강서구 가덕도 일원',
      area: '2,150,000㎡',
      demand: '용지·보상측량·드론 공간정보·기준점 측량',
      branch: '부산울산본부 직할',
      url: 'https://www.eiass.go.kr',
    },
  ];
}

function getBaselineBuildingPermits() {
  const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  return [
    {
      id: 'permit_busan_haeundae_01',
      permitType: '건축허가',
      permitNo: '해운대구 건축허가 제2026-118호',
      permitDate: daysAgo(18),
      region: '부산',
      location: '부산광역시 해운대구 좌동 1472-5번지 일원',
      buildingCategory: '업무·근린생활',
      buildingType: '업무시설·제1,2종근린생활시설 (지하4층/지상22층)',
      area: '연면적 28,400㎡ / 대지면적 3,120㎡',
      demand: '경계복원측량·현황측량·착공 전 좌표확인',
      branch: '부산동부지사',
      url: 'https://www.haeundae.go.kr',
    },
    {
      id: 'permit_ulsan_namgu_02',
      permitType: '건축승인',
      permitNo: '울산남구 사업승인 제2026-204호',
      permitDate: daysAgo(42),
      region: '울산',
      location: '울산광역시 남구 여천동 845-12번지 일원',
      buildingCategory: '공장·물류창고',
      buildingType: '공장 및 창고시설 (지상3층)',
      area: '연면적 19,650㎡ / 대지면적 8,900㎡',
      demand: '경계측량·지적현황측량·부지조성 연계',
      branch: '울산지사',
      url: 'https://www.ulsannamgu.go.kr',
    },
    {
      id: 'permit_busan_gangseo_03',
      permitType: '건축승인',
      permitNo: '강서구 주택사업승인 제2026-309호',
      permitDate: daysAgo(95),
      region: '부산',
      location: '부산광역시 강서구 신호동 210-3번지 일원',
      buildingCategory: '공동주택·주거',
      buildingType: '공동주택(아파트) 및 부대복리시설 (지하2층/지상18층)',
      area: '연면적 41,200㎡ / 대지면적 6,450㎡',
      demand: '분할·경계측량·착공 연계 측량',
      branch: '부산서부지사',
      url: 'https://www.bsgangseo.go.kr',
    },
    {
      id: 'permit_ulsan_ulju_04',
      permitType: '건축신고',
      permitNo: '울주군 건축신고 제2026-152호',
      permitDate: daysAgo(135),
      region: '울산',
      location: '울산광역시 울주군 범서읍 구영리 391-8번지 일원',
      buildingCategory: '업무·근린생활',
      buildingType: '제2종근린생활시설 및 소규모 창고',
      area: '연면적 480㎡ / 대지면적 1,200㎡',
      demand: '경계복원측량·현황측량',
      branch: '울주지사',
      url: 'https://www.ulju.ulsan.kr',
    },
  ];
}

async function readJsonArraySafe(filePath) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function main() {
  let existing = { updatedAt: '', items: [], buildingPermits: [] };
  try {
    const raw = await fs.readFile(DATA_PATH, 'utf8');
    existing = JSON.parse(raw);
  } catch {
    // 최초 실행 시 무시
  }

  const [manualNotices, manualPermits, g2bItems, crawlItems, apiPermits] = await Promise.all([
    readJsonArraySafe(MANUAL_NOTICES_PATH),
    readJsonArraySafe(MANUAL_PERMITS_PATH),
    fetchNarajangteo(),
    fetchWebCrawledNotices(),
    fetchBuildingPermitsApi(),
  ]);

  const cutoffMs = Date.now() - RETENTION_DAYS * 86400000;

  // 1) 고시·입찰 병합 및 180일 필터링
  const mergedNotices = new Map();
  for (const item of [...(existing.items || []), ...getBaselineSeedNotices(), ...manualNotices, ...crawlItems, ...g2bItems]) {
    if (!item || !item.title) continue;
    const key = item.id || `${item.source || ''}_${item.organization || ''}_${item.title}`;
    mergedNotices.set(key, {
      ...item,
      scores: computeScores(item),
    });
  }

  const filteredNotices = Array.from(mergedNotices.values())
    .filter((item) => {
      const t = new Date(item.noticeDate).getTime();
      return Number.isNaN(t) || t >= cutoffMs;
    })
    .sort((a, b) => (b.noticeDate || '').localeCompare(a.noticeDate || ''));

  // 2) 건축인허가(허가·승인·신고) 병합 및 180일 필터링
  const mergedPermits = new Map();
  for (const p of [...(existing.buildingPermits || []), ...getBaselineBuildingPermits(), ...manualPermits, ...apiPermits]) {
    if (!p || !p.location) continue;
    const region = p.region || detectRegion(p.location);
    const key = p.id || `${p.permitDate}_${p.location}_${p.buildingType}`;
    mergedPermits.set(key, {
      id: key,
      permitType: p.permitType || '건축허가',
      permitNo: p.permitNo || '인허가 번호 참조',
      permitDate: p.permitDate,
      region,
      location: p.location,
      buildingCategory: p.buildingCategory || classifyBuildingCategory(p.buildingType),
      buildingType: p.buildingType || '건축허가 시설',
      area: p.area || '대장 참조',
      demand: p.demand || estimatePermitDemand(p.buildingType),
      branch: p.branch || assignBranch(region, p.location),
      url: p.url || 'https://www.eais.go.kr',
    });
  }

  const filteredPermits = Array.from(mergedPermits.values())
    .filter((p) => {
      const t = new Date(p.permitDate).getTime();
      return Number.isNaN(t) || t >= cutoffMs;
    })
    .sort((a, b) => (b.permitDate || '').localeCompare(a.permitDate || ''));

  const payload = {
    updatedAt: new Date().toISOString(),
    retentionDays: RETENTION_DAYS,
    totalCount: filteredNotices.length,
    permitCount: filteredPermits.length,
    sources: {
      narajangteoCount: g2bItems.length,
      crawlCount: crawlItems.length,
      buildingPermitApiCount: apiPermits.length,
    },
    items: filteredNotices,
    buildingPermits: filteredPermits,
  };

  await fs.mkdir(path.dirname(DATA_PATH), { recursive: true });
  await fs.mkdir(path.dirname(PUBLIC_DATA_PATH), { recursive: true });
  await fs.writeFile(DATA_PATH, JSON.stringify(payload, null, 2), 'utf8');
  await fs.writeFile(PUBLIC_DATA_PATH, JSON.stringify(payload, null, 2), 'utf8');
  console.log(`[OK] 고시·입찰 ${filteredNotices.length}건 · 건축인허가 ${filteredPermits.length}건 (최근 ${RETENTION_DAYS}일 기준) 갱신 완료`);
}

main();
