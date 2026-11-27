# 승희 AI 오피스 (v2 · 클레이 오피스)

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

## 기능

- 오피스 맵: 3D 클레이 미니어처 배경(낮/노을) 위 점선 구역 3곳(대회의실·체리 지휘실·핫딜 & 수다 라운지)에
  체리·어사이드·망고·핫딜냥·뮤즈 5명이 돌아다니며 말풍선으로 현재 작업 표시 → 눌러서 상세 보기
- 실시간 협업 현황: `status.json`(루트) fetch 실패 시 `src/status.ts` 기본값으로 폴백
- 회의실: 오늘의 안건·참석자·지시 메모
- 대시보드: KPI·팀 진행률·오늘의 루틴 체크
- 캘린더: 날짜별 메모 / 로또: 6/45 행운 번호 뽑기

메모·루틴·로또 기록은 브라우저 localStorage에만 저장되며 서버로 전송되지 않습니다.
