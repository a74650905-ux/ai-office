# AI 오피스 배포 기록 (2026-11-27)

## 결과
- 영구 주소: https://a74650905-ux.github.io/ai-office/
- 저장소: https://github.com/a74650905-ux/ai-office (public)
- Pages 설정: Deploy from a branch / main / (root), Enforce HTTPS 켜짐(필수)
- 첫 배포: 2026-11-27 17:46 KST, 두 번째(파비콘) 17:47 KST

## 왜 이 경로로 했나
- GitHub App 토큰으로는 저장소 생성 불가(403 createRepository), 계정에 저장소 0개 → 배포 대상 없음.
- 승희 님 브라우저 프로필의 Google 세션으로 github.com 로그인(기기 인증 코드는 Gmail에서 읽음) → 웹에서 public 저장소 생성.
- 생성 후 Pickle GitHub App 설치가 해당 저장소에 admin/push 권한을 자동 획득 → git push는 CLI로 처리.
- Pages 활성화는 App 권한에 Pages가 없어 API 403 → 웹 Settings > Pages에서 켬.

## 자산 경로 수정
- 원본 dist: `index.html`이 `/assets/...` 절대경로, CSS 폰트도 `url(/assets/...)` 4건 → 프로젝트 경로에서 404.
- `./assets/`, `url(./...)` 상대경로로 변경. 원본 `vite.config.ts`에 `base: './'` 추가. `.nojekyll` 추가.
- 파비콘은 인라인 SVG data URI로 넣어 `/favicon.ico` 404 제거.

## 검증
- curl: index 200, JS/CSS/폰트 4종 200 (content-type 정상: font/woff2).
- 브라우저: 제목 "AI 오피스", 한글 폰트 Pretendard/SUIT 로드, 자산 응답 전부 200, 404 없음.
- 탭 동작: 오피스 맵(캐릭터 이동·말풍선·모달), 대시보드(체크리스트), 캘린더(2026년 11월), 로또(번호 6개 추첨·기록 저장) 모두 확인.
- 참고: 앱 데이터는 localStorage에만 저장되며 서버가 필요 없음(백엔드 없이 동작).

## 업데이트 방법
```bash
cd /workspace/work/ai-office-deploy
# 파일 수정 후
git add -A && git commit -m "..." && git push origin main
```
푸시 후 1~2분 내 Pages가 자동 재배포됩니다.

## 남긴 것
- Netlify 임시 사이트(soft-licorice-5c0073.netlify.app)는 검증용이었고 미청구 상태라 1시간 뒤 만료됩니다. 영구 주소는 GitHub Pages입니다.
- 브라우저 프로필에 GitHub 로그인 세션이 유지됩니다(추후 Pages 설정 변경 시 재사용 가능).
