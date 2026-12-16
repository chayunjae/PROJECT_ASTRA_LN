# 잔류신호 · 사운드 제작 기록

음악 **Antenna Snow**, 도시의 공간음, 무전 응답, 감염자의 목소리와 효과음은 이 프로젝트에서 직접 작곡하고 합성했다. 악보와 합성 코드는 [render.py](../../tools/audio/render.py)에 들어 있다.

- `public/audio/beds.ogg`에는 64초의 D단조 테마, 전투 긴장도에 따른 리듬, 강변·부두·격리구의 배경음, 비·바람·밤·차량 소리 등 스테레오 루프 9개가 들어 있다.
- `public/audio/clips.ogg`에는 전투, 발소리, 상황 알림, 목소리 등 위치를 조절할 수 있는 모노 음원 65개가 들어 있다. 감염자와 생존자의 소리는 성대 진동과 모음 공명을 모델링한 비언어적 발성이다. 전파 잡음과 짧은 응답으로 무전기 느낌을 냈다.
- Vorbis를 재생하지 못하는 기기는 동일한 소스 파형으로 제작한 `clips.mp3`와 `beds.mp3`를 사용한다. 재생에 성공하면 다른 형식을 요청하지 않는다. Web Audio 자체가 없는 브라우저는 무음으로 플레이할 수 있다.
- `public/audio/atlas.json`은 각 소리의 시작 시각과 길이를 초 단위로 기록한다. 루프 경계 양쪽에는 리샘플링에 필요한 여유분을 넣었다.
- 첫 사용자 입력에서 Web Audio를 시작한다. 음악과 효과음은 각자 볼륨을 가진다. 적이 몰리면 반복 소리를 줄이고 부활, 보스 등장, 피격 등 주요 신호가 들리도록 여유 채널을 둔다.

## 재생성

프로젝트 루트에서 `python -B tools/audio/render.py`를 실행하면 두 포맷과 재생 인덱스까지 다섯 파일을 다시 만든다. `--compat`를 붙이면 기존 인덱스를 검사한 후 MP3 두 개만 만든다. 생성기의 난수 시드는 22713이고 원본 렌더링은 32 kHz다. 브라우저는 사운드 뱅크를 같은 출처에서 가져와 자체 오디오 장치의 샘플레이트로 디코딩한다.

## 도구와 배포

| 제작 도구 | 사용 범위 | 라이선스와 출처 |
| --- | --- | --- |
| Python 3.11 | 제작 스크립트 실행 | [Python Software Foundation License](https://docs.python.org/3.11/license.html) |
| NumPy 1.25.1 | 파형·주파수 계산과 잔향 합성 | [BSD-3-Clause](https://numpy.org/doc/1.25/license.html) |
| FFmpeg 9.1 full build | 로컬 Ogg Vorbis 및 MP3 인코딩 | [Gyan.dev 빌드](https://www.gyan.dev/ffmpeg/builds/), [GPL-3.0-or-later 적용 빌드](https://ffmpeg.org/legal.html) |
| libmp3lame | FFmpeg의 MP3 인코더 | [LAME, LGPL](https://lame.sourceforge.io/) |
| libvorbis | FFmpeg 인코더 | [Xiph.Org, BSD-3-Clause](https://github.com/xiph/vorbis/blob/master/COPYING) |

각 도구는 상용 프로젝트의 로컬 제작에 사용 가능하다. 게임 배포본에 포함되는 사운드 자료는 자체 합성 음원, 인덱스와 Web Audio 재생 코드다. 소스 파형과 악보는 직접 작성했으며 제삼자 녹음이나 샘플 팩을 사용하지 않았다. 제작 도구의 실행 파일이나 라이브러리를 별도 배포할 경우 각 도구의 저작권 고지와 소스 제공 조건을 확인해야 한다. [GPL 3판 제2조의 출력물 조항](https://raw.githubusercontent.com/spdx/license-list-data/main/text/GPL-3.0-or-later.txt)
