# LX 부산울산 대시보드

## 환경변수 (.env / Vercel)
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

## 주요 명령어
- 개발 서버 실행: `npm run dev`
- 단위 테스트 실행: `npm test`
- 데이터 검증 및 빌드: `npm run verify`
- Firestore 보안 규칙 배포: `firebase deploy --only firestore:rules`

## 주요 동작 규칙
- **Firestore 동기화 및 폴백:** `lx_state` 컬렉션의 `p_*`, `s_*` 문서에 대해 `c`(bool), `m`(string, 최대 1,000자), `b`(int, 1~15), `updatedAt`(양수 정수 ms)를 검증하며, 미설정 또는 장애 시 `localStorage`(`lx_state_fallback:*`)로 폴백합니다.
- **180일 만료 정리:** 앱 진입 시 24시간(`86,400,000` ms) 간격으로 180일 경과 레코드를 정리합니다.
- **인쇄 레이아웃:** `@media print` 및 `PrintToolbar`를 통해 단일 컬럼 레이아웃, 제목, 출력 일시, 필터 요약을 출력합니다.
- **자동화 워크플로:** `.github/workflows/update-dashboard-data.yml`이 주기 실행 및 수동 실행 시 데이터를 검증·커밋하고, 푸시 충돌 시 `git pull --rebase` 재시도 후 충돌 시 로컬 갱신 상태로 덮어쓰기 푸시합니다.
