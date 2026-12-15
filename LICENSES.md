# 외부 자료와 라이선스

게임의 고유 제작물과 외부 패키지를 구분해 관리한다. 패키지의 정확한 버전과 무결성은 package-lock.json에 고정한다. 상용 이용과 재배포 조건을 각각 검토하며 번들에 포함되는 저작권 고지와 전문은 배포본에도 제공한다.

| 자료 | 출처와 조건 | 용도 |
| --- | --- | --- |
| Three.js | [MIT](https://github.com/mrdoob/three.js/blob/dev/LICENSE) · 상업 이용 가능, 저작권·허가문 유지 | 3D 렌더링 |
| React, React DOM, Scheduler | [MIT](https://github.com/facebook/react/blob/main/LICENSE) · 상업 이용 가능, 저작권·허가문 유지 | 메뉴·HUD |
| Barlow Condensed | [SIL OFL 1.1](https://github.com/google/fonts/blob/main/ofl/barlowcondensed/OFL.txt) · 게임에 포함 가능, 고지 유지, 글꼴 단독 판매 제한 | 영문 제목 |
| IBM Plex Mono | [SIL OFL 1.1](https://github.com/google/fonts/blob/main/ofl/ibmplexmono/OFL.txt) · 게임에 포함 가능, 고지 유지, 글꼴 단독 판매 제한 | 계기판 숫자 |
| Pretendard Variable | [SIL OFL 1.1](https://github.com/orioncactus/pretendard/blob/main/LICENSE) · Kil Hyung-jin, 상용 번들 가능, 고지 및 예약 글꼴명 조건 준수 | 한글 본문 |
| Vite, 타입 선언 | [Vite MIT](https://github.com/vitejs/vite/blob/main/packages/vite/LICENSE.md) 및 [DefinitelyTyped MIT](https://github.com/DefinitelyTyped/DefinitelyTyped/blob/master/LICENSE) | 개발과 빌드 |
| TypeScript | [Apache-2.0](https://github.com/microsoft/TypeScript/blob/main/LICENSE.txt) · 상업 이용 가능, 재배포 시 고지와 조건 준수 | 타입 검사 |
| Playwright | [Apache-2.0](https://github.com/microsoft/playwright/blob/main/LICENSE) · 상업 이용 가능, 재배포 시 고지와 조건 준수 | 실제 브라우저 테스트 |
| Blender | [GPL · 제작물 안내](https://www.blender.org/about/license/) · 자체 제작 에셋의 상업 사용 가능 | 모델과 모션 제작 |
| Python, Pillow | [PSF](https://docs.python.org/3/license.html), [HPND](https://github.com/python-pillow/Pillow/blob/main/LICENSE) · 개발 도구 | 제작 자동화 |

설치된 시스템 글꼴은 브라우저에서만 참조한다. 배포 빌드 중 런타임 라이브러리와 동봉한 글꼴의 고지 전문을 THIRD-PARTY-NOTICES.txt에 자동 수록한다.

## 원화

메뉴 배경과 직업 초상화는 내장 ImageGen으로 생성한 독창적인 가상 장면이다. 현행 [OpenAI 이용약관의 콘텐츠 조항](https://openai.com/policies/terms-of-use/)에 따라 사용자에게 귀속되는 생성 결과물로 사용한다. 배포용 원화는 public/art/title에 있다. 생성 입력은 [배경](art/title/PROMPT.md)과 [초상화](art/title/CREW.md)에서 확인할 수 있다.

## 음원과 3D 에셋

음악, 환경음, 비언어적 무전 음성과 효과음은 로컬 합성 원본이다. [사운드 제작 기록](art/audio/SOURCES.md)에 제작 도구, 라이선스, 원본과 재생성 절차가 있다.

도시 모델, 도로 질감, 간판 글자와 캐릭터는 프로젝트에서 제작한 메시·픽셀 원본과 리그를 사용한다. 글자 도형과 표면 질감은 src/render/city에서 직접 그린다.
