# 🚗 주차장 탈출 퍼즐 3D (Parking Bench Puzzle)

> **Google AI Studio · Gemini API + Three.js**로 만든 무료 3D 탁상 슬라이딩 주차 퍼즐
> 작업대 위 6×6 미니 주차장에서 차들을 앞뒤로 밀어 빨간 차를 오른쪽 출구로 탈출시키세요. 옆 보드에서는 Gemini가 같은 퍼즐을 동시에 풉니다.

**🔗 바로 플레이:** https://djai32521.github.io/Parking_Bench_Puzzle/
**🧪 데모 모드(API 키 없이 모든 기능):** https://djai32521.github.io/Parking_Bench_Puzzle/?demo

![주차장 탈출 퍼즐 3D 게임 화면](docs/game_ko.png)

## 주요 기능

| 기능 | 설명 |
|---|---|
| 🧩 5스테이지 | 직접 생성하고 BFS로 최소 이동 수(5·9·10·16·17수)를 검증한 오리지널 배치 |
| 🪵 3D 작업대 | Three.js — 나무결 작업대, 머그컵·연필·메모지 소품, 장난감 승용차·트럭, 부드러운 그림자 |
| 🖱️ 조작 | 차를 잡고 축 방향으로 드래그(마우스·터치), Tab/글자키 선택 + 방향키 이동, 되돌리기, 시점 전환 |
| 🤖 Gemini와 풀이 경쟁 | 스테이지 시작 시 Gemini가 보드를 읽고 **이동 계획(JSON)**을 세워 옆 미니 보드에서 한 수씩 실행. 계획이 틀리면 막혀서 다시 계산 |
| 💡 AI 힌트 | 내장 풀이기로 정확한 다음 한 수를 구하고, Gemini가 "왜 그 수인지" 쉬운 말로 설명 |
| ✨ AI 새 스테이지 | Gemini가 설계한 배치를 규칙 검사 + BFS로 풀 수 있는지 확인한 뒤 출제(실패 시 랜덤 생성) |
| ⭐ 기록 | 최소 수 이내 ★★★, 1.5배 이내 ★★, 스테이지별 Gemini 상대 승패 |
| 🔌 키 없이 플레이 | 키가 없으면 내장 AI 풀이 봇(BFS)이 라이벌 |
| 📱 모바일 / 🌐 한·영 | 터치 드래그, 반응형 HUD, `?lang=en` |

## 사용 방법

1. **🚗 1스테이지 시작** → 빨간 차(★)를 막고 있는 차들을 밀어 길을 엽니다.
2. AI 기능을 쓰려면 [Google AI Studio](https://aistudio.google.com/apikey)에서 **Get API key → Create API key**로 무료 키를 발급합니다.
3. 오른쪽 위 **API 키** 버튼에 붙여넣고 모델을 고른 뒤 저장합니다. 기본 `gemini-4-neon`(빠름) · `gemini-4-carbon`(최고 성능) · `gemini-helium`(가벼움) · 직접 입력.

## 핵심 코드 — Gemini의 계획을 그대로 믿지 않기

```js
const PLAN_SCHEMA = { type: "OBJECT", properties: {
  plan: { type: "ARRAY", items: { type: "OBJECT", properties: { id: { type: "STRING" }, d: { type: "INTEGER" } } } },
  taunt: { type: "STRING" } } };
// Gemini가 보낸 한 수씩 실행하되, 규칙 위반이면 '막힘' 처리 후 BFS로 재계산
if (!PK.canMove(aiCars, i, move.d)) { aiPlan = PK.solve(aiCars); say("앗, 계산이 꼬였어요…"); }
```

## 로컬 실행

```bash
git clone https://github.com/djai32521/Parking_Bench_Puzzle.git
cd Parking_Bench_Puzzle
npx serve .
```

## 파일 구조

```
index.html   화면 구조 + SEO 메타태그 + JSON-LD + three.js importmap
app.js       Three.js 작업대·주차판·차, 드래그/키보드 입력, Gemini(계획·힌트·스테이지) 호출, 라이벌 미니 보드, 효과음
solver.js    6×6 퍼즐 규칙·검증·BFS 최소 수 풀이기
stages.js    기본 5스테이지
i18n.js      한국어/영어 문구
styles.css   스타일 (반응형)
```

## 시리즈: Google AI Studio 게임 31선

3번째 게임입니다. 전체 목록은 블로그와 [GitHub 프로필](https://github.com/djai32521)에서 확인하세요.

## 라이선스

MIT

---

### English

**Parking Bench Puzzle 3D** — a free tabletop sliding-car puzzle built with Google AI Studio (Gemini API) and Three.js. Slide cars along their axis on a 6×6 lot sitting on a wooden workbench until the red car escapes through the right exit, racing Gemini on a mini board next to you: Gemini reads the board and returns a move plan as structured JSON, which is executed move by move and re-planned with a BFS solver if it breaks the rules. Hints combine an exact solver move with Gemini's plain-language explanation, and Gemini can design new stages that are verified for solvability before play. Works without a key against the built-in solver bot (`?demo` shows everything). Korean by default, English via the toggle. Default model: `gemini-4-neon`.
