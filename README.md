# AI 오피스 (AI Office)

승희 님의 AI 비서 캐릭터들이 일하는 모습을 보여 주는 모바일 웹앱입니다.
GitHub Pages로 배포되는 정적 사이트입니다.

## 주소

- 사이트: https://a74650905-ux.github.io/ai-office/

## 구성

- `index.html`, `assets/` — 빌드 결과물 (이 폴더가 사이트로 바로 서비스됩니다)
- `source/` — 원본 소스 (Vite + React + TypeScript)
  - `source/src/` — 앱 코드
  - `source/vite.config.ts` — `base: './'` 설정 (GitHub Projects 경로 `/ai-office/`에서 자산 경로가 깨지지 않게)
  - `source/index.source.html` — 원본 index.html

## 다시 빌드할 때

```bash
cd source
cp index.source.html index.html
npm install
npm run build
# 빌드 결과 dist/ 안의 내용을 저장소 루트로 복사
```

## 기능

- 오피스 맵: 체리·어사이드·망고·핫딜냥 캐릭터가 방 안을 돌아다니며 말풍선 표시
- 대시보드: 오늘의 루틴 체크리스트
- 캘린더: 날짜별 메모
- 로또: 6/45 행운 번호 뽑기

모든 데이터는 브라우저 localStorage에만 저장되며 서버로 전송되지 않습니다.
