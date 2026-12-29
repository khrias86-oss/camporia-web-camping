# CAMPORIA — 3D Cozy Web Camping Sandbox

캠핑장에 도착해 장비를 하나씩 펼치고 **불멍·마시멜로·드립 커피·별 관측·자연음 ASMR**을 **1인칭과 3인칭**으로 즐기는 3D 웹 캠핑 게임입니다. 외부 3D 모델이나 이미지 파일 없이 모든 형태·질감·소리를 코드로 만듭니다.

## 주요 기능
- **캠핑장 7곳**: 솔숲 알파인 계곡, 에메랄드 노을 해변, 사방으로 네 가지 계곡이 내려다보이는 붉은 절벽 전망대, 벚꽃 달빛 언덕, 구름 위 천공 캠프, 남극 오로라 빙원, 달 고요의 바다
- **장비 10종**: 기본 7종 + 레벨로 여는 기타(Lv.2)·망원경(Lv.3)·해먹(Lv.4)
- **힐링 놀이 14종**과 놀이마다 남는 3D 기념품, 물고기 8종 도감
- **캠퍼 레벨·오늘의 위시·아늑함 별점**: 장비의 개수가 아니라 배치를 읽어 점수를 매김
- **하늘 이벤트**: 맑은 밤의 유성우, 비 갠 뒤 무지개
- **손으로 하는 놀이**: 물줄기를 직접 그리는 핸드드립(원두 3종), 꾹 눌러 굽는 마시멜로, 손끝으로 튕기는 물수제비, 동물 쓰다듬기
- **물**: 흐름 방향이 있는 강과 파도, 실제 풍경이 비치는 수면, 들어가면 퍼지는 물결과 저항
- **로그인**: 별명으로 가입하면 여러 기기에서 캠프가 이어짐 (`server/`)
- **텐트 안**: 눕멍과 천창, 직접 쓴 짧은 책 22권, 그림자놀이, 낮잠, 일기
- **몸짓 5가지**: 눕기·앉기·인사·춤·기지개
- **동물 친구 7마리**, 포토 모드(`P`), 캠핑 일지, 6채널 ASMR 믹서

## 조작
`WASD`/화살표 이동 · 클릭으로 걸어가기(물이 가로막으면 다리로 우회) · 드래그 시점 · `V` 시점 전환 · `E` 상호작용/일어서기 · `1`~`0` 장비 선택

## 개발 기록
프롬프트, 개발 이력, 교육 스토리라인은 [`docs/archive/`](docs/archive/README.md)에 있습니다.

## 코드 구조
| 위치 | 역할 |
| --- | --- |
| `src/engine/CampEngine.ts` | 게임 루프, 입력, 각 시스템 연결 |
| `src/engine/biomes/` | 캠핑장 플러그인. `BiomePlugin` 하나를 등록하면 새 캠핑장이 추가됨 |
| `src/engine/render/` | 하늘, 물, 지형, 털, 후처리 셰이더. 시간·바람·젖음·눈은 `worldUniforms.ts`로 공유 |
| `src/engine/play/` | 활동 진행(`ActivityDirector`): 손동작, 전용 카메라, 커피·마시멜로·텐트 |
| `src/components/stage/` | 활동 화면. 가운데를 비우고 위 한 줄, 아래 한 줄만 쓰며 쉬면 사라짐 |
| `src/diagnostics/` | 기기 안 오류 기록, 기기 판별, 비정상 종료 감지 |
| `src/engine/vegetation/`, `fx/` | 풀·꽃·나무·바위, 불·비·안개·유성·발자국 |
| `src/engine/gear/` | 장비별 모델. `index.ts`의 `BUILDERS`에 등록 |
| `src/engine/navigation.ts` | 장애물 회피와 다리 우회 길찾기 |
| `src/game/`, `src/store/progressStore.ts` | 위시·레벨·별점·물고기 규칙. 게임 상태의 변화를 구독만 하므로 엔진과 독립적 |

그래픽 품질은 `src/config/tuning.ts`에서 조절합니다. 휴대폰·태블릿은 `standard`가 기본입니다. `QualityGovernor`는 단계를 낮춰 실제로 빨라졌을 때만 유지하므로, 저전력 모드의 30fps 고정에서도 화면이 흐려지지 않습니다. iPadOS 15 이상(WebGL 2)에서 실행됩니다.

## 실행과 검사
```bash
npm install
npm run dev
npm run lint && npm test && npm run build
```

고장 주입·기기 크기·성능 검사는 개발 서버와 Playwright가 필요합니다.
```bash
npm run dev -- --port 5174
node qa/stress.mjs http://127.0.0.1:5174/ all 8   # 저장 손상, 그래픽 끊김, 임의 조작
node qa/devices.mjs http://127.0.0.1:5174/          # 휴대폰·태블릿·PC 10종 크기
node qa/perf.mjs http://127.0.0.1:5174/             # 수정 전후 상대 비교
```

작업용 프롬프트: `docs/DEBUG_PROMPT.md`, `docs/DESIGN_PROMPT.md`, `docs/GRAPHICS_PROMPT.md`, `docs/PERFORMANCE_PROMPT.md`
