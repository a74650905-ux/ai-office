# 승희 AI 오피스 (v3 · 클레이 오피스 + 실시간 DB)

승희 님의 AI 비서 캐릭터들이 3D 클레이 오피스에서 일하는 모습을 보여 주는 모바일 웹앱입니다.
GitHub Pages로 배포되는 정적 사이트입니다.

## 주소

- 사이트: https://a74650905-ux.github.io/ai-office/

## 구성

- `index.html`, `assets/`, `status.json`, `office-clay*.jpg` — 빌드 결과물이자 실제 서비스 파일
- `source/` — 원본 소스 (Vite + React + TypeScript)
  - `source/src/App.tsx` — 화면(맵·회의실·대시보드·캘린더·로또)
  - `source/src/status.ts` — `status.json` 스키마와 내장 기본값(폴백)
  - `source/src/index.css` — 클레이 오피스 테마 CSS
  - `source/public/` — status.json·배경 이미지 원본(빌드 시 dist로 복사)
  - `source/vite.config.ts` — `base: './'`
- `design/` — 배경 원본 PNG(저장소에는 미포함)

## 다시 빌드할 때

```bash
export PATH=/workspace/work/node/node-v20.18.1-linux-x64/bin:$PATH   # 작업 환경에는 node가 기본 설치돼 있지 않음
cd source
npm install        # rollup 바이너리 누락 시: npm i --no-save @rollup/rollup-linux-x64-gnu
npm run build
cd ..
rm -rf assets && cp -r source/dist/assets . && cp source/dist/index.html . \
  && cp source/dist/status.json . && cp source/dist/office-clay*.jpg .
git add -A && git commit -m "..." && git push origin main
```

푸시 후 1~2분 내에 Pages가 자동 재배포됩니다. (HTML은 CDN 캐시가 최대 10분 남을 수 있어
확인할 때는 `?v=2` 같은 쿼리를 붙여 여는 편이 안전합니다.)

## 실시간 DB (v3 신규)

Firebase Realtime Database(무료 Spark 요금제 · asia-southeast1)를 읽기 전용으로 붙였습니다.

- 프로젝트: `seunghui-ai-office`
- DB URL: `https://seunghui-ai-office-default-rtdb.asia-southeast1.firebasedatabase.app`
- 비밀 경로: `office_e6b25c86dd10` (이 아래만 읽기/쓰기 허용, 루트는 차단)
- 연결: `EventSource`(SSE) 실시간 구독 → 끊기면 8초 뒤 재연결 + 15초 폴링
- 폴백: DB가 비었거나 연결 실패 시 기존 `status.json` → 그래도 없으면 `src/fallback.json`

### 데이터 구조

```
office_e6b25c86dd10/
  meta/      { updated_at, version, schema }
  status/    { updated_at, summary, rooms: {방id: {...}}, agents: {에이전트id: {...}} }
  reports/   { pushKey: { agent, name, emoji, kind, text, ts, at } }
  meetings/  { pushKey: { agent, name, emoji, kind, text, ts, at } }
```

- `status.agents`·`status.rooms`는 **id를 키로 쓰는 객체**입니다 (`agents/cherry`, `agents/mango`).
  배열(0,1,2…)로 두면 키가 하나 늘 때 Firebase가 객체로 돌려줘서 순서가 깨지기 때문에 이렇게 바꿨습니다.
  화면은 객체·배열 둘 다 읽도록 되어 있어 `status.json`(배열) 그대로와도 호환됩니다.

### AI(망고·어사이드·뮤즈)가 쓰는 REST API

```bash
BASE=https://seunghui-ai-office-default-rtdb.asia-southeast1.firebasedatabase.app/office_e6b25c86dd10

# 1) 내 상태·말풍선 바꾸기 (PATCH: 준 필드만 바뀜)
curl -X PATCH "$BASE/status/agents/mango.json" \
  -d '{"status":"작업 중","current":"네이버 설문 3건 조사 중","bubble":"설문 조사 중이에요!"}'

# 2) 마지막 갱신 시각 남기기
curl -X PATCH "$BASE/meta.json" -d "{\"updated_at\":\"$(date -Iseconds)\"}"

# 3) 보고 남기기 (POST: 새 키로 쌓임)
curl -X POST "$BASE/reports.json" \
  -d "{\"agent\":\"mango\",\"kind\":\"완료\",\"text\":\"설문 3건 응답 완료\",\"ts\":$(date +%s000)}"

# 4) 회의실 발언 남기기
curl -X POST "$BASE/meetings.json" \
  -d "{\"agent\":\"cherry\",\"text\":\"다음 안건: 홍콩 47차 원고\",\"ts\":$(date +%s000)}"

# 5) 전체 읽기
curl "$BASE.json"
```

- `agent`는 `cherry` · `aside` · `mango` · `hotdeal` · `muse` 중 하나 (이름·이모지는 자동 매핑)
- `ts`는 epoch 밀리초. 없으면 push 키 순서로 정렬됩니다.
- 화면은 최신순 60건까지만 표시합니다.

> 보안 메모: 쓰기 권한은 비밀 경로 하나에만 열려 있지만, 그 경로가 공개 JS 번들에 들어 있습니다(추측 방지용 난독화). 더 강한 보호가 필요하면 Firebase Auth 또는 쓰기용 프록시가 다음 단계입니다.

## 기능

- 오피스 맵: 3D 클레이 미니어처 배경(낮/노을) 위 점선 구역 3곳(대회의실·체리 지휘실·핫딜 & 수다 라운지)에
  체리·어사이드·망고·핫딜냥·뮤즈 5명이 돌아다니며 말풍선으로 현재 작업 표시 → 눌러서 상세 보기
- 실시간 협업 현황: Firebase 실시간 DB(SSE) → `status.json` → 내장 기본값 순서로 폴백
- 실시간 탭(🛰️): 합동 회의실 발언·AI별 보고를 실시간으로 표시, DB 연결 상태·REST API 예시 제공
- 회의실: 오늘의 안건·참석자·지시 메모
- 대시보드: KPI·팀 진행률·오늘의 루틴 체크
- 캘린더: 날짜별 메모 / 로또: 6/45 행운 번호 뽑기

메모·루틴·로또 기록은 브라우저 localStorage에만 저장되며 서버로 전송되지 않습니다.
