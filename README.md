# ORBIT — 소리의 궤적

King Gnu의 「白日」 음원에 반응하는 음악 시각화 사이트입니다. 흰색·파란색 픽셀 패턴, 흑백 일러스트, 음높이 타임라인, 주파수 스펙트럼을 한 화면에서 볼 수 있습니다.

## 실행

Node.js 22.12 이상을 사용하세요. 음원 분석 스크립트와 기본 테스트 명령은 TypeScript를 직접 실행하므로 Node.js 24 이상을 권장합니다.

```sh
npm install
npm run dev
```

로컬 주소: http://127.0.0.1:5173

```sh
npm test
npm run build
npm run preview
```

`npm run test:e2e`는 Playwright와 macOS의 기존 Google Chrome을 사용합니다. 다른 환경에서는 `playwright.config.ts`의 `executablePath`를 변경하거나 Playwright가 제공하는 Chromium을 설치하고 해당 설정을 제거하세요.

## 사용

- 재생·일시 정지, 타임라인 탐색, 처음으로 이동, 10초 이동, 반복, 음량·음소거.
- Orbit / Wave / Bloom 패턴 전환. 설정에서 반응 강도와 픽셀 움직임 조절.
- MP3, WAV, M4A 등 오디오 파일 불러오기. 새 파일의 음높이 분석은 웹 워커에서 실행되며 파일은 서버로 전송하지 않습니다.
- 기본 음원으로 돌아가기는 다른 음원을 불러온 후 설정 메뉴에 나타납니다.
- 키보드: Space 재생·정지, ←/→ 10초 이동, M 음소거. 입력창에서는 해당 컨트롤의 기본 동작을 유지하며, 버튼에 포커스가 있으면 Space는 그 버튼을 누릅니다.

## 음원과 분석

`public/audio/king-gnu-hakujitsu.mp3`는 사용자가 제공한 279.615초 분량의 파일입니다. `hakujitsu-analysis.json`에는 이 음원에서 계산한 파형과 주파수 피크 기반 음높이 이벤트가 들어 있습니다.

**음높이 타임라인은 원본 MIDI나 정확한 악보가 아닙니다.** 보컬·악기가 섞인 음원에서 얻은 추정치이므로 배음과 드럼도 표시될 수 있습니다. 픽셀 반응·주파수·신호 격자는 실제 Web Audio 분석에 연결되어 있습니다.

분석을 다시 생성하려면 FFmpeg가 필요합니다.

```sh
npm run analyze
```

## 구성

- `src/audio/signal.ts`: FFT, 음높이 추정, 파형, 분석 타입.
- `src/audio/useAudio.ts`: 실제 재생, 분석 노드, 파일 불러오기와 정리.
- `src/components/`: 픽셀 필드, 피아노롤, 스펙트럼, 신호 격자와 파형.
- `src/App.tsx`, `src/styles.css`: 레이아웃, 컨트롤, 키보드와 반응형 스타일.
- `.github/workflows/pages.yml`: GitHub Pages 자동 배포.

## 배포

사이트 주소: https://seonurangray.github.io/music_page/

`main` 브랜치에 푸시하면 GitHub Actions가 `/music_page/` 경로를 기준으로 빌드해 GitHub Pages로 배포합니다. 로컬 개발에서는 `/` 경로를 사용합니다.

```sh
VITE_BASE_PATH=/music_page/ npm run build
VITE_BASE_PATH=/music_page/ npm run test:pages
```

## 일러스트

`public/images/portrait.png`는 내장 imagegen으로 생성한 오리지널 그림입니다. 생성 프롬프트는 [artwork.md](docs/artwork.md)에 기록되어 있습니다.
