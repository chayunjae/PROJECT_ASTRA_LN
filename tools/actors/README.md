# Afterline · 배우 제작

원본은 public/art/actors의 관절 구조, 의상, 모델과 동작 함수다. 각 배우의 편집 가능한 GLB와 동작 클립은 art/actors에 보존한다. 모션은 골반과 가슴의 반대 회전, 관절의 도달 거리, 양발 디딤 시차를 사용한다. 의상과 장비는 실제 삼각형 메시로 조형하고 같은 뼈에 연결한다. 별도 외부 에셋이나 모델은 필요 없다.

## 빌드와 검증

프로젝트 루트에서 Node.js 24로 다음 명령을 순서대로 실행한다.

    node tools/actors/bake.mjs
    node tools/actors/export-glb.mjs
    node tools/actors/verify.mjs

처음 시각 검증 때만 세 명령에 --sample 옵션을 사용한다. 이 옵션은 매니페스트를 생존자와 기본 감염자로 한정한다. 최종 빌드 전에는 세 명령을 전체 배우로 다시 실행한다. 확인용 시트는 art/actors/sample.png와 art/actors/cast.png에 있다.

각 GLB를 편집 가능한 Blender 파일로 옮길 때 새 백그라운드 프로세스에서 다음을 실행한다. 마지막 인수는 프로젝트의 별도 원본 보관 폴더다.

    & 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' --background --factory-startup --disable-autoexec --threads 2 --python-exit-code 1 --python tools/actors/make_blend.py -- 'D:\Projects\Shared_Assets\Afterline\actors'

NLA 트랙 이름은 동작 이름과 같다. 에디터에서는 원하는 트랙을 솔로로 선택해 재생할 수 있다. Blender의 색 관리와 조명은 픽셀 렌더러와 다르다. 배포용 시트는 원본 관절과 모션을 투영해 2배 해상도에서 깊이 판정 후, 색 단계를 제한하고 단단한 윤곽선과 얇은 주황색 역광을 더한다.

## 좌표와 런타임 계약

원본의 단위는 m이며 발 사이 바닥점이 원점이다. 화면 오른쪽이 +X, 정면이 +Y, 위가 +Z다. glTF에서는 Y가 위, +Z가 정면이다. 카메라 고도는 35도이고 시트는 56px/m, 144×144px 타일, 피벗은 왼쪽 위 기준 (72,108)이다.

동작의 같은 시점에 해당하는 여덟 방향은 정면 아래쪽, 우하단, 오른쪽, 우상단, 위, 좌상단, 왼쪽, 좌하단 순서다. 프레임 번호는 (clip.start + f) * 8 + direction이다. 나머지와 몫으로 타일의 열과 행을 구한다. nearest 필터를 사용한다.

커스터마이징은 public/art/actors/worker.mjs를 module worker로 불러온다. 요청은 {id, look, weapon?, preview?, movement?}이다. look은 {sex, hair, build, outfit}이며 성별은 0 또는 1, 나머지 값은 0~4다. 기본 외형은 {sex:0, hair:2, build:1, outfit:4}이다.

- preview가 참이면 대기 자세 8방향 한 줄을 반환한다.
- movement가 참이면 장비를 든 idle, walk, sprint를 16열 10행으로 반환한다. layout.clips에서 이 시트에 맞는 프레임 위치를 읽는다.
- 두 옵션 모두 거짓이면 생존자 전체 시트를 반환한다.
- 응답의 {id, width, height, rgba}에서 rgba는 Uint8ClampedArray다. 실패 시 {id, error}를 반환한다. 오래된 요청은 id로 무시하고, 교체된 텍스처와 사용이 끝난 워커는 해제한다.
