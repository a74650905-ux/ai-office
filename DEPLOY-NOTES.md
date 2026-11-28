# 승희 AI 오피스 — 배포 기록

## v3 (2026-11-28 저녁) — Firebase 실시간 DB(무료 Spark) 연동
- 프로젝트 `seunghui-ai-office` · 요금제 **Spark(무료 $0/월)** · 카드 등록 없음
- 리전 asia-southeast1(싱가포르) · DB URL `https://seunghui-ai-office-default-rtdb.asia-southeast1.firebasedatabase.app`
- 비밀 경로 `office_e6b25c86dd10` 만 `.read/.write: true`, 루트는 전부 차단
- 화면: 탭 6개(맵·회의실·**실시간**·대시보드·캘린더·로또), 실시간 탭 = 합동 회의실 발언 + AI 보고 + 안건 + REST 예시
- 연결: `EventSource`(SSE) → 끊기면 8초 재연결 + 15초 폴링 · 실패 시 `status.json` → `src/fallback.json` 폴백
- `status.agents`·`status.rooms`는 **id 키 객체**로 저장(배열 인덱스로 두면 키 하나 늘 때 객체가 돼 순서가 깨짐).
  화면은 객체·배열 모두 받도록 정규화한다(`src/live.ts`).
- 빌드 시 `source/src/vibe-design/fonts/*.woff2` 4종이 필요하다(저장소에 커밋됨). 없으면 폰트만 404.

## v2 (2026-11-27 저녁) — 3D 클레이 오피스 · 5인 협업 현황판
- 영구 주소: https://a74650905-ux.github.io/ai-office/
- 저장소: https://github.com/a74650905-ux/ai-office (public, main 브랜치 루트 배포)

### 무엇이 바뀌었나
- 배경: `images` CLI로 만든 3D 클레이 미니어처 사무실(1448×1086 원본 → 1200px JPG).
  - `office-clay.jpg` (낮) / `office-clay-sunset.jpg` (노을) 2종, 앱에서 전환 가능.
  - 원본 PNG는 `design/` 에 보관(저장소에는 올리지 않음).
- 오피스 맵: 배경 위에 점선 구역 3개(🏛️ 대회의실 · 🩵 체리 지휘실 · ☕ 핫딜 & 수다 라운지),
  캐릭터 5명(체리·어사이드·망고·핫딜냥·뮤즈)이 구역 안에서 부드럽게 이동하고 말풍선 표시.
  캐릭터/구역을 누르면 상세 바텀시트(현재 작업·할 일·최근 내역)가 열림.
- `status.json` 실시간 연동: `./status.json?t=Date.now()` fetch → 방 3곳·인원·현재 작업·최근 내역을
  그대로 렌더링. 실패하면 `src/status.ts`의 내장 기본값으로 폴백(상단 'AI 기본' 배지).
- 탭: 맵 / 회의실(안건·지시 메모·회의록) / 대시보드(KPI·팀 진행률·루틴 체크) /
  캘린더(메모) / 로또(추첨·기록) — 회의실 메모·루틴·캘린더·로또는 localStorage 저장.
- 모바일: 세로 390~430px에서 본문 스크롤 + 하단 고정 탭바, 스크롤 패딩으로 어떤 요소도 가리지 않음.

### 빌드·배포 방법
작업 환경에 node가 기본 설치되어 있지 않아 node 바이너리를 내려받아 사용했다.
```bash
export PATH=/workspace/work/node/node-v20.18.1-linux-x64/bin:$PATH
cd /workspace/work/ai-office-deploy/source
npm install                       # rollup 리눅스 바이너리 누락 시 npm i --no-save @rollup/rollup-linux-x64-gnu
npm run build                     # vite (base: './' 유지)
cd ..
rm -rf assets && cp -r source/dist/assets . && cp source/dist/index.html . \
  && cp source/dist/status.json . && cp source/dist/office-clay*.jpg .
git add -A && git commit -m "..." && git push origin main
```
푸시 후 1~2분 내 Pages 자동 재배포.

### 협업 현황 갱신
`status.json`(저장소 루트 = 실제 서빙 파일)만 고쳐 푸시하면 앱이 다음 새로고침 때 반영한다.
`source/public/status.json`과 `source/src/status.ts`의 기본값도 같은 내용으로 맞춰 둘 것.

### v1 기록 (참고)
- 2026-11-27 17:46 첫 배포. GitHub App 토큰으로 저장소 생성이 안 돼 승희 님 브라우저의 GitHub 세션으로
  public 저장소를 만들고, Pages는 웹 Settings에서 켰다(Enforce HTTPS 필수).
- Netlify 임시 사이트(soft-licorice-5c0073.netlify.app)는 검증용, 미청구 만료.
