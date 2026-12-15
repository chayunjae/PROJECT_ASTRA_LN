# PROJECT_ASTRA_LN

## 잔류신호 / AFTERLINE

끊긴 무전을 따라 가상의 한국 도심을 탐색하는 PC 웹용 2.5D 액션 서바이버다. 무한 생존과 거점 방어가 캐릭터와 전투·성장 시스템을 공유한다. 현재 구현 및 검증 범위는 [진행 기록](PROGRESS.md)을 따른다.

### 로컬 개발

Windows 11, Node.js 24, npm, 하드웨어 가속을 지원하는 Chrome 또는 Edge를 기준으로 한다. 프로젝트 폴더에서 다음 명령을 사용한다.

```powershell
npm.cmd ci
npm.cmd run dev
```

터미널에 표시되는 로컬 주소를 브라우저에서 연다. 배포 빌드는 `npm.cmd run build`, 미리보기는 `npm.cmd run preview`를 사용한다. 타입 검사는 `npm.cmd run check`, 시뮬레이션 검증은 `npm.cmd test`, 브라우저 검증은 `npm.cmd run test:browser`로 실행한다.

### 구조

- `src/core`와 `src/data`가 TypeScript 시뮬레이션과 공유 데이터를 담당한다.
- `src/render`, `src/audio`는 Three.js WebGL과 Web Audio 출력에 사용한다. 메뉴와 HUD는 React로 작성한다.
- `art`, `tools`, `public`에 제작 원본, 생성 절차, 배포 에셋을 나누어 둔다. 원본 재생성에는 Python 3.11과 Blender 5.3을 사용한다.

제작 범위는 [목표](GOAL.md), 재배포 조건은 [라이선스](LICENSES.md)를 참조한다.
