/* 주차장 탈출 퍼즐 3D — Google AI Studio(Gemini API) + Three.js
 * 책상 위 6×6 주차장 슬라이딩 퍼즐. 옆 보드에서 Gemini(키가 없으면 내장 BFS 봇)가 같은 퍼즐을 동시에 풉니다. */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const $ = (s) => document.querySelector(s);
const API = "https://generativelanguage.googleapis.com/v1beta/models/";
const MODELS = ["gemini-4-neon", "gemini-4-carbon", "gemini-helium"];
const Q = new URLSearchParams(location.search);
const DEMO = Q.has("demo");
const LS = (k, v) => (v === undefined ? localStorage.getItem("parking." + k) : localStorage.setItem("parking." + k, v));
const state = { lang: Q.get("lang") || LS("lang") || "ko", key: LS("key") || "", model: LS("model") || "gemini-4-neon", sound: LS("sound") !== "off" };
const t = (k, v = {}) => String(I18N[state.lang][k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? "");
const useAI = () => !!state.key && !DEMO;
const N = PK.N;
function toast(msg) { const el = $("#toast"); el.textContent = msg; el.classList.add("on"); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove("on"), 2800); }

/* ---------- Gemini ---------- */
async function gemini(text, schema, temperature = 0.4) {
  if (!state.key) throw new Error(t("needKey"));
  const body = { contents: [{ role: "user", parts: [{ text }] }], generationConfig: { temperature } };
  if (schema) Object.assign(body.generationConfig, { responseMimeType: "application/json", responseSchema: schema });
  const r = await fetch(API + encodeURIComponent(state.model) + ":generateContent", { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": state.key }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || r.statusText);
  const out = j.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
  return schema ? JSON.parse(out) : out;
}
const MOVE = { type: "OBJECT", properties: { id: { type: "STRING", description: "차 id (R, A, B …)" }, d: { type: "INTEGER", description: "이동 칸 수: 가로차는 +오른쪽/-왼쪽, 세로차는 +아래/-위" } }, required: ["id", "d"] };
const PLAN_SCHEMA = { type: "OBJECT", properties: { plan: { type: "ARRAY", items: MOVE, description: "빨간 차 R이 오른쪽 출구로 나갈 때까지의 이동 순서" }, taunt: { type: "STRING", description: "사용자에게 던지는 짧은 도발 한마디" } }, required: ["plan", "taunt"] };
const HINT_SCHEMA = { type: "OBJECT", properties: { hint: { type: "STRING", description: "다음 한 수를 쉬운 말로(1문장)" }, why: { type: "STRING", description: "왜 그 수가 필요한지(1~2문장)" } }, required: ["hint", "why"] };
const STAGE_SCHEMA = { type: "OBJECT", properties: { name: { type: "STRING" }, cars: { type: "ARRAY", minItems: 6, maxItems: 13, items: { type: "OBJECT", properties: {
  id: { type: "STRING" }, x: { type: "INTEGER", minimum: 0, maximum: 5 }, y: { type: "INTEGER", minimum: 0, maximum: 5 }, len: { type: "INTEGER", enum: [2, 3] }, dir: { type: "STRING", enum: ["h", "v"] } }, required: ["id", "x", "y", "len", "dir"] } } }, required: ["name", "cars"] };
function boardText(cars) {
  const g = Array.from({ length: N }, () => Array(N).fill("."));
  cars.forEach((c) => { for (let k = 0; k < c.len; k++) g[c.y + (c.dir === "v" ? k : 0)][c.x + (c.dir === "h" ? k : 0)] = c.id; });
  return g.map((r, y) => r.join(" ") + (y === PK.EXIT_Y ? "  <- 출구(EXIT)" : "")).join("\n");
}

/* ---------- 3D 장면 ---------- */
const canvas = $("#cv");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
scene.add(new THREE.HemisphereLight(0xfff6e8, 0x8a6a4a, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(-6, 14, 8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 }); sun.shadow.bias = -0.0005;
scene.add(sun);
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.05, ...o });
function woodTexture() {
  const c = document.createElement("canvas"); c.width = 512; c.height = 512; const x = c.getContext("2d");
  x.fillStyle = "#b9824f"; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 90; i++) { x.strokeStyle = `rgba(${90 + Math.random() * 40},${50 + Math.random() * 25},20,${0.12 + Math.random() * 0.18})`; x.lineWidth = 1 + Math.random() * 3; x.beginPath(); const y0 = Math.random() * 512; x.moveTo(0, y0); for (let k = 0; k <= 8; k++) x.lineTo(k * 64, y0 + Math.sin(k * 0.8 + i) * 6); x.stroke(); }
  for (let p = 0; p < 4; p++) { x.fillStyle = "rgba(60,30,10,.25)"; x.fillRect(0, p * 128 - 1, 512, 2); }
  const tx = new THREE.CanvasTexture(c); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(2, 2); tx.colorSpace = THREE.SRGBColorSpace; return tx;
}
// 작업대(벤치)
const bench = new THREE.Mesh(new THREE.BoxGeometry(22, 1, 14), mat(0xffffff, { map: woodTexture(), roughness: 0.8 }));
bench.position.y = -0.7; bench.receiveShadow = true; scene.add(bench);
// 주차판
const TOP = 0.12;
const plate = new THREE.Mesh(new RoundedBoxGeometry(N + 0.9, 0.3, N + 0.9, 3, 0.12), mat(0x4a4f57, { roughness: 0.9 }));
plate.position.y = -0.05; plate.receiveShadow = true; plate.castShadow = true; scene.add(plate);
function lotTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 600; const x = c.getContext("2d");
  x.fillStyle = "#555b64"; x.fillRect(0, 0, 600, 600);
  for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; x.fillRect(Math.random() * 600, Math.random() * 600, 2, 2); }
  x.strokeStyle = "rgba(255,255,255,.55)"; x.lineWidth = 3; x.setLineDash([16, 12]);
  for (let i = 1; i < N; i++) { x.beginPath(); x.moveTo(i * 100, 6); x.lineTo(i * 100, 594); x.stroke(); x.beginPath(); x.moveTo(6, i * 100); x.lineTo(594, i * 100); x.stroke(); }
  x.setLineDash([]); x.fillStyle = "rgba(255,214,80,.9)"; x.font = "bold 60px sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("➜", 555, PK.EXIT_Y * 100 + 50);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx;
}
const lot = new THREE.Mesh(new THREE.PlaneGeometry(N, N), mat(0xffffff, { map: lotTexture(), roughness: 0.95 }));
lot.rotation.x = -Math.PI / 2; lot.position.y = TOP - 0.005; lot.receiveShadow = true; scene.add(lot);
// 벽(출구만 비움)
const wallM = mat(0xf2efe8, { roughness: 0.5 });
const wall = (w, d, x, z) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, 0.42, d, 2, 0.06), wallM); m.position.set(x, TOP + 0.12, z); m.castShadow = m.receiveShadow = true; scene.add(m); };
const H = N / 2;
wall(N + 0.6, 0.3, 0, -H - 0.15); wall(N + 0.6, 0.3, 0, H + 0.15); wall(0.3, N, -H - 0.15, 0);
const ey = -H + PK.EXIT_Y; wall(0.3, PK.EXIT_Y, H + 0.15, (-H + ey) / 2); wall(0.3, N - PK.EXIT_Y - 1, H + 0.15, (ey + 1 + H) / 2);
const exitStripe = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ color: 0xffd650, transparent: true, opacity: 0.35 }));
exitStripe.rotation.x = -Math.PI / 2; exitStripe.position.set(H + 0.5, TOP + 0.002, ey + 0.5); scene.add(exitStripe);
// 소품: 머그컵, 연필, 메모지
const mug = new THREE.Group(); const mugBody = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.68, 1.5, 32), mat(0x6fb3d2)); mugBody.position.y = 0.55; mug.add(mugBody);
const handle = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.1, 10, 24), mat(0x6fb3d2)); handle.position.set(0.8, 0.6, 0); mug.add(handle);
const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.66, 32), mat(0x4b2e1e)); coffee.rotation.x = -Math.PI / 2; coffee.position.y = 1.22; mug.add(coffee);
mug.position.set(-6.6, -0.2, -2.6); mug.traverse((o) => (o.castShadow = true)); scene.add(mug);
const pencil = new THREE.Group(); const pb = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 4.2, 6), mat(0xf2c230)); pb.rotation.z = Math.PI / 2; pencil.add(pb);
const tip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.4, 6), mat(0xe8c9a0)); tip.rotation.z = Math.PI / 2; tip.position.x = 2.3; pencil.add(tip);
pencil.position.set(6.3, -0.08, 3.2); pencil.rotation.y = 0.5; pencil.traverse((o) => (o.castShadow = true)); scene.add(pencil);
const note = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.02, 2.2), mat(0xfff59d)); note.position.set(6.4, -0.19, -2.6); note.rotation.y = -0.2; note.receiveShadow = true; scene.add(note);

/* ---------- 차 ---------- */
const PALETTE = [0x2f80ed, 0x27ae60, 0xf2994a, 0x9b51e0, 0x56ccf2, 0xf2c94c, 0x6fcf97, 0xbb6bd9, 0x219653, 0xeb5757, 0x2d9cdb, 0xf2a65a, 0x8d6e63];
const roofTex = (txt, bg) => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"); x.fillStyle = bg; x.beginPath(); x.arc(32, 32, 28, 0, 7); x.fill(); x.fillStyle = "#222"; x.font = "bold 40px sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(txt, 32, 35); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx; };
function makeCar(c, i) {
  const g = new THREE.Group();
  const red = c.id === "R", L = c.len - 0.14, Wd = 0.8;
  const col = red ? 0xe94b3c : PALETTE[i % PALETTE.length];
  const bodyM = mat(col, { roughness: 0.35, metalness: 0.15 });
  const body = new THREE.Mesh(new RoundedBoxGeometry(L, 0.34, Wd, 3, 0.1), bodyM); body.position.y = 0.3; g.add(body);
  const glass = mat(0x2a3440, { roughness: 0.15, metalness: 0.4 });
  if (c.len === 3) { // 트럭: 운전석 + 짐칸
    const cab = new THREE.Mesh(new RoundedBoxGeometry(0.8, 0.36, Wd - 0.06, 3, 0.08), glass); cab.position.set(L / 2 - 0.45, 0.62, 0); g.add(cab);
    const box = new THREE.Mesh(new RoundedBoxGeometry(L - 1.0, 0.6, Wd - 0.04, 3, 0.06), mat(0xf4f1ea)); box.position.set(-0.45, 0.72, 0); g.add(box);
  } else {
    const cab = new THREE.Mesh(new RoundedBoxGeometry(L * 0.55, 0.3, Wd - 0.12, 3, 0.1), glass); cab.position.set(-0.05, 0.58, 0); g.add(cab);
    const roof = new THREE.Mesh(new RoundedBoxGeometry(L * 0.5, 0.06, Wd - 0.18, 2, 0.03), bodyM); roof.position.set(-0.05, 0.75, 0); g.add(roof);
    if (red) { const stripe = new THREE.Mesh(new THREE.BoxGeometry(L + 0.01, 0.06, 0.14), mat(0xffffff)); stripe.position.y = 0.42; g.add(stripe); }
  }
  const wheelG = new THREE.CylinderGeometry(0.16, 0.16, 0.12, 16), wheelM = mat(0x1d1d1f, { roughness: 0.8 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const w = new THREE.Mesh(wheelG, wheelM); w.rotation.x = Math.PI / 2; w.position.set(sx * (L / 2 - 0.3), 0.16, sz * (Wd / 2 - 0.02)); g.add(w); }
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ map: roofTex(red ? "★" : c.id, "#ffffffdd"), transparent: true }));
  lab.rotation.x = -Math.PI / 2; lab.position.set(c.len === 3 ? -0.45 : -0.05, c.len === 3 ? 1.03 : 0.79, 0); g.add(lab);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.car = c.id; } });
  if (c.dir === "v") g.rotation.y = Math.PI / 2;
  g.userData = { bodyM, col };
  return g;
}
const center = (c, off = 0) => { const along = (c.dir === "h" ? c.x : c.y) + off + c.len / 2; return c.dir === "h" ? new THREE.Vector3(-H + along, TOP, -H + c.y + 0.5) : new THREE.Vector3(-H + c.x + 0.5, TOP, -H + along); };

/* ---------- 게임 상태 ---------- */
const G = { stage: 0, cars: [], meshes: {}, sel: null, moves: 0, lastId: null, hist: [], time: 0, running: false, par: 0, exiting: 0, results: [], custom: null,
  ai: { cars: [], plan: [], idx: 0, next: 0, done: false, doneAt: 0, stuck: 0, src: "bot", fixed: false } };
const STAGE = () => G.custom || PK_STAGES[G.stage];
const toCars = (arr) => arr.map((c) => (Array.isArray(c) ? { id: c[0], x: c[1], y: c[2], len: c[3], dir: c[4] } : { ...c }));
function loadStage(i, custom = null) {
  G.stage = i; G.custom = custom; G.token = (G.token || 0) + 1;
  Object.values(G.meshes).forEach((m) => scene.remove(m)); G.meshes = {};
  G.cars = toCars(STAGE().cars);
  G.cars.forEach((c, k) => { const m = makeCar(c, k); m.position.copy(center(c)); scene.add(m); G.meshes[c.id] = m; m.userData.off = 0; });
  Object.assign(G, { sel: null, moves: 0, lastId: null, hist: [], time: 0, running: true, exiting: 0, par: STAGE().par ?? PK.solve(G.cars).length });
  $("#winScr").hidden = true; $("#finalScr").hidden = true; $("#startScr").hidden = true; $("#hud").hidden = false; $("#hintBox").hidden = true;
  startRival();
  hud(); beep([[440, 0.08], [554, 0.08], [659, 0.14]]);
}

/* ---------- AI 라이벌 ---------- */
const AI_FIRST = 3.2, AI_STEP = 2.3;
async function startRival() {
  const A = G.ai, stageNo = G.stage, custom = G.custom;
  Object.assign(A, { cars: G.cars.map((c) => ({ ...c })), plan: [], idx: 0, next: AI_FIRST, done: false, doneAt: 0, stuck: 0, fixed: false, ready: false });
  A.src = useAI() ? "ai" : DEMO ? "demo" : "bot";
  $("#rName").textContent = A.src === "bot" ? t("botOffline") : t("botName");
  say(t("aiThinking")); $(".rival").classList.add("think");
  const sol = PK.solve(A.cars) || [];
  if (useAI()) {
    try {
      const r = await gemini(`6×6 주차 퍼즐을 풀어 주세요. 각 차는 자기 방향(가로 h/세로 v)으로만 움직이고 다른 차나 벽을 통과할 수 없습니다. 빨간 차 R(가로)을 오른쪽 출구로 빼내는 것이 목표입니다(R의 오른쪽 끝이 x=5에 닿으면 성공).
좌표: x는 왼→오 0~5, y는 위→아래 0~5. d는 이동 칸 수(가로차 +오른쪽, 세로차 +아래).
보드:
${boardText(A.cars)}
차 목록: ${JSON.stringify(A.cars)}
가능한 한 적은 수로 계획을 세우고, 사용자에게 ${t("lang")}로 짧게 도발하세요.`, PLAN_SCHEMA, 0.3);
      if (G.stage !== stageNo || G.custom !== custom) return;
      A.plan = (r.plan || []).map((m) => ({ id: String(m.id).toUpperCase(), d: m.d | 0 })); say(r.taunt || t("aiPlan", { n: A.plan.length }));
    } catch (e) { toast(`${t("fail")}: ${e.message}`); A.plan = sol; A.src = "bot"; $("#rName").textContent = t("botOffline"); say(t("aiPlan", { n: sol.length })); }
  } else {
    A.plan = sol;
    say(DEMO ? I18N[state.lang].taunts[stageNo % 5] : t("aiPlan", { n: sol.length }));
  }
  A.ready = true; $(".rival").classList.remove("think"); drawMini();
}
function stepRival(dt) {
  const A = G.ai; if (!A.ready || A.done || !G.running) return;
  A.next -= dt; if (A.next > 0) return;
  A.next = AI_STEP;
  const m = A.plan[A.idx], i = m ? A.cars.findIndex((c) => c.id === m.id) : -1;
  if (!m || i < 0 || !PK.canMove(A.cars, i, m.d)) { // Gemini 계획이 틀렸으면 막힘 → BFS로 다시 계산
    A.stuck++; A.next = 2.6; A.plan = PK.solve(A.cars) || []; A.idx = 0; A.fixed = true; say(t("aiStuck")); $(".rival").classList.add("think"); setTimeout(() => $(".rival").classList.remove("think"), 1200); drawMini(); return;
  }
  A.cars = PK.apply(A.cars, i, m.d); A.idx++;
  $("#rStatus").textContent = t("aiMove", { n: A.idx, m: A.plan.length });
  beep([[300 + A.idx * 25, 0.05]], "sine", 0.06);
  if (PK.solved(A.cars)) { A.done = true; A.doneAt = G.time; say(t("aiDone")); beep([[392, 0.1], [330, 0.2]], "square", 0.08); }
  drawMini();
}
function drawMini() {
  const c = $("#mini"), x = c.getContext("2d"), s = c.width / (N + 0.6), o = s * 0.3, A = G.ai;
  x.fillStyle = "#4a4f57"; x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = "rgba(255,255,255,.18)"; for (let i = 0; i <= N; i++) { x.beginPath(); x.moveTo(o + i * s, o); x.lineTo(o + i * s, o + N * s); x.stroke(); x.beginPath(); x.moveTo(o, o + i * s); x.lineTo(o + N * s, o + i * s); x.stroke(); }
  x.fillStyle = "#ffd650"; x.fillRect(o + N * s, o + PK.EXIT_Y * s + 4, o, s - 8);
  const ids = G.cars.map((cc) => cc.id);
  (A.cars || []).forEach((cc) => {
    const k = ids.indexOf(cc.id), col = cc.id === "R" ? "#e94b3c" : "#" + PALETTE[k % PALETTE.length].toString(16).padStart(6, "0");
    const w = (cc.dir === "h" ? cc.len : 1) * s - 6, h = (cc.dir === "v" ? cc.len : 1) * s - 6;
    x.fillStyle = col; x.beginPath(); x.roundRect(o + cc.x * s + 3, o + cc.y * s + 3, w, h, 6); x.fill();
    x.fillStyle = "rgba(255,255,255,.85)"; x.font = `bold ${s * 0.38}px sans-serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(cc.id === "R" ? "★" : cc.id, o + cc.x * s + 3 + w / 2, o + cc.y * s + 3 + h / 2);
  });
  $("#rFill").style.width = (A.plan.length ? (A.idx / A.plan.length) * 100 : 0) + "%";
  if (A.done) { x.fillStyle = "rgba(0,0,0,.45)"; x.fillRect(0, 0, c.width, c.height); x.fillStyle = "#fff"; x.font = "bold 26px sans-serif"; x.textAlign = "center"; x.fillText("🏁 " + G.ai.doneAt.toFixed(1) + t("sec"), c.width / 2, c.height / 2); }
}
const say = (s) => { $("#rSay").textContent = s; };

/* ---------- 이동 ---------- */
const idxOf = (id) => G.cars.findIndex((c) => c.id === id);
function range(i) { // 현재 위치 기준 이동 가능한 [min, max] 칸
  let lo = 0, hi = 0; while (PK.canMove(G.cars, i, lo - 1)) lo--; while (PK.canMove(G.cars, i, hi + 1)) hi++; return [lo, hi];
}
function doMove(id, d, record = true) {
  const i = idxOf(id); if (i < 0 || !d || !PK.canMove(G.cars, i, d) || !G.running) return false;
  if (record) { G.hist.push({ id, d, lastId: G.lastId, moves: G.moves }); if (G.lastId !== id) G.moves++; G.lastId = id; }
  G.cars = PK.apply(G.cars, i, d); G.meshes[id].userData.off = 0;
  beep([[520, 0.04], [660, 0.05]], "triangle", 0.08);
  $("#hintBox").hidden = true; hud();
  if (PK.solved(G.cars)) win();
  return true;
}
function undo() { const h = G.hist.pop(); if (!h || !G.running) return; const i = idxOf(h.id); G.cars = PK.apply(G.cars, i, -h.d); G.moves = h.moves; G.lastId = h.lastId; hud(); }
function select(id) {
  if (G.sel && G.meshes[G.sel]) G.meshes[G.sel].userData.bodyM.emissive.setHex(0x000000);
  G.sel = id; if (id && G.meshes[id]) G.meshes[id].userData.bodyM.emissive.setHex(0x553300);
}
function win() {
  G.running = false; G.exiting = 0.001; select(null);
  const rec = { stage: G.stage, time: +G.time.toFixed(1), moves: G.moves, par: G.par, aiTime: G.ai.done ? G.ai.doneAt : null, custom: !!G.custom };
  rec.won = !G.ai.done; rec.stars = G.moves <= G.par ? 3 : G.moves <= Math.ceil(G.par * 1.5) ? 2 : 1;
  if (!G.custom) G.results[G.stage] = rec;
  G.last = rec;
  if (rec.won) say(t("aiLose"));
  beep([[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.3]]);
  const tok = G.token; setTimeout(() => { if (G.token === tok) showWin(); }, 1500);
}
function showWin() {
  const r = G.last;
  $("#winKick").textContent = G.custom ? t("customStage") : `${t("stage")} ${G.stage + 1} · ${STAGE().name[state.lang]}`;
  $("#winStars").textContent = "★".repeat(r.stars) + "☆".repeat(3 - r.stars);
  const aiT = r.aiTime ?? (r.time + Math.max(0, (G.ai.plan.length - G.ai.idx) * AI_STEP + Math.max(0, G.ai.next)));
  $("#winVs").textContent = r.won ? t("winFirst", { s: (aiT - r.time).toFixed(1) }) : t("winLate", { s: (r.time - r.aiTime).toFixed(1) });
  $("#winKpis").innerHTML = [[t("moves"), r.moves], [t("par"), r.par], [t("time"), r.time + t("sec")], [t("rival"), (r.aiTime != null ? r.aiTime : aiT).toFixed(1) + t("sec")]].map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join("");
  $("#nextBtn").textContent = !G.custom && G.stage < 4 ? t("next") : t("final");
  $("#winScr").hidden = false;
}
function showFinal() {
  const rs = PK_STAGES.map((_, i) => G.results[i]).filter(Boolean);
  const w = rs.filter((r) => r.won).length;
  $("#finalTitle").textContent = t("finalWins", { w, l: rs.length - w });
  $("#finalKpis").innerHTML = [[t("stars"), rs.reduce((a, r) => a + r.stars, 0) + "/15"], [t("moves"), rs.reduce((a, r) => a + r.moves, 0)], [t("par"), rs.reduce((a, r) => a + r.par, 0)], [t("totalTime"), rs.reduce((a, r) => a + r.time, 0).toFixed(1) + t("sec")]].map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join("");
  $("#finalTable").innerHTML = rs.map((r) => `<tr><td>${r.stage + 1}. ${PK_STAGES[r.stage].name[state.lang]}</td><td>${"★".repeat(r.stars)}</td><td>${r.moves}/${r.par}</td><td>${r.time}${t("sec")}</td><td>${r.won ? "🏆" : "🤖"}</td></tr>`).join("");
  $("#winScr").hidden = true; $("#finalScr").hidden = false;
}

/* ---------- 힌트 & AI 스테이지 ---------- */
function moveText(m) {
  const c = G.cars.find((x) => x.id === m.id);
  const dir = c.dir === "h" ? (m.d > 0 ? t("dirR") : t("dirL")) : (m.d > 0 ? t("dirD") : t("dirU"));
  return t("hintText", { car: m.id === "R" ? t("redCar") : t("carN", { c: m.id }), dir, n: Math.abs(m.d) });
}
function blockerWhy(m) {
  const r = G.cars.find((c) => c.id === "R"), g = PK.grid(G.cars), ko = state.lang === "ko";
  const blockers = []; for (let x = r.x + r.len; x < N; x++) { const k = g[PK.EXIT_Y * N + x]; if (k >= 0) blockers.push(G.cars[k].id); }
  if (m.id === "R") return ko ? "길이 열렸어요. 빨간 차를 출구 쪽으로!" : "The lane is open — drive the red car to the exit!";
  if (blockers.includes(m.id)) return ko ? `${m.id}번 차가 빨간 차의 출구 길을 막고 있어요. 먼저 비켜 줘야 합니다.` : `Car ${m.id} blocks the red car's lane, so it has to move first.`;
  return ko ? `빨간 차 앞을 막은 ${blockers.join(", ")}번 차가 움직일 자리를 만들기 위한 준비 수예요.` : `This clears space so the blocker${blockers.length > 1 ? "s" : ""} ${blockers.join(", ")} can move out of the lane.`;
}
async function hint() {
  if (!G.running) return;
  const sol = PK.solve(G.cars); const box = $("#hintBox");
  if (!sol || !sol.length) { toast(t("hintNone")); return; }
  const m = sol[0]; select(m.id);
  box.hidden = false; box.textContent = `💡 ${moveText(m)} — ${blockerWhy(m)}`;
  if (useAI()) {
    box.textContent = t("hinting");
    try {
      const r = await gemini(`주차 퍼즐 힌트를 주세요. 보드:\n${boardText(G.cars)}\n최적 풀이의 다음 수는 차 ${m.id}를 d=${m.d} 이동(가로 +오른쪽, 세로 +아래)이며 남은 최소 수는 ${sol.length}수입니다. 이 수를 ${t("lang")}로 쉽게 알려 주고(hint), 왜 필요한지(why) 짧게 설명하세요. 답을 통째로 알려 주지는 마세요.`, HINT_SCHEMA, 0.5);
      box.textContent = `💡 ${r.hint} — ${r.why}`;
    } catch (e) { box.textContent = `💡 ${moveText(m)} — ${blockerWhy(m)}`; }
  }
  beep([[880, 0.06], [1175, 0.1]]);
}
function randomStage(seedIn, target = 12, iters = 160) {
  let s = seedIn; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647); const ids = "ABCDEFGHIJKLMNOP";
  const rc = (id) => { const len = rnd() < 0.3 ? 3 : 2, dir = rnd() < 0.55 ? "v" : "h"; return { id, x: Math.floor(rnd() * (dir === "h" ? 7 - len : 6)), y: Math.floor(rnd() * (dir === "v" ? 7 - len : 6)), len, dir }; };
  let cars = [{ id: "R", x: 0, y: 2, len: 2, dir: "h" }]; while (cars.length < 8) { const c = rc(ids[cars.length - 1]); if (PK.valid([...cars, c])) cars.push(c); }
  let best = (PK.solve(cars, 20000) || { length: -1 }).length;
  for (let it = 0; it < iters && best < target; it++) {
    const tt = cars.map((c) => ({ ...c })); const r = rnd();
    if (r < 0.4 && tt.length < 13) tt.push(rc(ids[tt.length - 1])); else if (r < 0.6 && tt.length > 6) tt.splice(1 + Math.floor(rnd() * (tt.length - 1)), 1); else { const i = 1 + Math.floor(rnd() * (tt.length - 1)); tt[i] = rc(tt[i].id); }
    tt.forEach((c, i) => i && (c.id = ids[i - 1]));
    if (!PK.valid(tt)) continue; const so = PK.solve(tt, 20000); if (!so) continue; if (so.length >= best) { cars = tt; best = so.length; }
  }
  return { name: { ko: "랜덤 주차장", en: "Random lot" }, par: best, cars };
}
async function genStage() {
  const btn = $("#genBtn"); btn.disabled = true;
  try {
    if (useAI()) {
      toast(t("genning"));
      try {
        const r = await gemini(`6×6 주차 퍼즐(슬라이딩 블록) 스테이지를 설계하세요. 규칙: 빨간 차 id "R"은 len 2, dir "h", y=2 이고 x는 0 또는 1. 다른 차 id는 A, B, C…; len 2(승용차) 또는 3(트럭); dir "h"(가로) 또는 "v"(세로). 차끼리 겹치거나 보드(x,y 0~5) 밖으로 나가면 안 됨. y=2 줄에서 R보다 오른쪽에 가로 차를 두면 안 됨. 차 8~12대로 최소 10수 이상 걸리는 재미있는 배치를 만드세요. name은 ${t("lang")}로 된 짧은 주차장 이름.`, STAGE_SCHEMA, 1.0);
        const cars = toCars(r.cars).map((c) => ({ ...c, id: String(c.id).toUpperCase() }));
        const sol = PK.valid(cars) ? PK.solve(cars) : null;
        if (sol && sol.length >= 3) { loadStage(G.stage, { name: { ko: r.name, en: r.name }, par: sol.length, cars }); toast(t("genOk", { n: sol.length })); return; }
        toast(t("genFail"));
      } catch (e) { toast(`${t("fail")}: ${e.message}`); }
    }
    const st = randomStage(DEMO ? 4242 : (Date.now() % 100000) + 1);
    loadStage(G.stage, st); toast(t("genOk", { n: st.par }));
  } finally { btn.disabled = false; }
}

/* ---------- 입력 ---------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -TOP);
let drag = null;
const hitPoint = (e) => { const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); const p = new THREE.Vector3(); return ray.ray.intersectPlane(plane, p) ? p : null; };
canvas.addEventListener("pointerdown", (e) => {
  if (!G.running) return;
  const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(Object.values(G.meshes), true)[0]; if (!hit) { select(null); return; }
  const id = hit.object.userData.car; select(id); const i = idxOf(id);
  drag = { id, i, p0: hitPoint(e), range: range(i) }; canvas.setPointerCapture(e.pointerId); beep([[700, 0.03]]);
});
canvas.addEventListener("pointermove", (e) => {
  if (!drag) return; const p = hitPoint(e); if (!p || !drag.p0) return;
  const c = G.cars[drag.i], d = c.dir === "h" ? p.x - drag.p0.x : p.z - drag.p0.z;
  G.meshes[drag.id].userData.off = Math.max(drag.range[0], Math.min(drag.range[1], d));
});
const endDrag = () => { if (!drag) return; const m = G.meshes[drag.id], d = Math.round(m.userData.off); m.userData.base = m.position.clone(); if (d) doMove(drag.id, d); else m.userData.off = 0; drag = null; };
canvas.addEventListener("pointerup", endDrag); canvas.addEventListener("pointercancel", endDrag);
addEventListener("keydown", (e) => {
  if (!G.running || e.target.closest?.("input,dialog")) return;
  if (e.key === "Tab") { e.preventDefault(); const ids = G.cars.map((c) => c.id); select(ids[(ids.indexOf(G.sel) + 1) % ids.length]); return; }
  const k = e.key.toUpperCase(); if (G.cars.some((c) => c.id === k)) { select(k); return; }
  if (!G.sel) return; const c = G.cars[idxOf(G.sel)];
  const d = { ArrowLeft: c.dir === "h" ? -1 : 0, ArrowRight: c.dir === "h" ? 1 : 0, ArrowUp: c.dir === "v" ? -1 : 0, ArrowDown: c.dir === "v" ? 1 : 0 }[e.key];
  if (d) { e.preventDefault(); doMove(G.sel, d); }
  if (e.key === "z" && (e.ctrlKey || e.metaKey)) undo();
});

/* ---------- 카메라·루프 ---------- */
let view = 0, camT = 0;
const VIEWS = [{ pos: new THREE.Vector3(0, 11.5, 9.2), look: new THREE.Vector3(0, 0, 0.6) }, { pos: new THREE.Vector3(0, 14.5, 0.01), look: new THREE.Vector3(0, 0, 0) }];
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h;
  camera.fov = w < 760 ? 52 : 38; camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (G.running) { G.time += dt; stepRival(dt); hudTime(); }
  // 카메라
  const V = VIEWS[view], shift = innerWidth < 760 ? new THREE.Vector3(0, 3.5, 2.5) : new THREE.Vector3();
  camera.position.lerp(V.pos.clone().add(shift), 1 - Math.pow(0.02, dt)); camT += dt;
  camera.lookAt(V.look.x + Math.sin(camT * 0.3) * 0.08, V.look.y, V.look.z);
  // 차 위치 보간
  for (const c of G.cars) {
    const m = G.meshes[c.id]; if (!m) continue;
    let target = center(c, m.userData.off || 0);
    if (c.id === "R" && G.exiting) { G.exiting += dt; target = center(c, Math.min(6, G.exiting * G.exiting * 6)); }
    m.position.lerp(target, drag && drag.id === c.id ? 0.6 : 1 - Math.pow(0.0005, dt));
    m.position.y = TOP + (G.sel === c.id ? 0.08 + Math.sin(now / 160) * 0.02 : 0);
  }
  exitStripe.material.opacity = 0.25 + Math.sin(now / 300) * 0.15;
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
function hudTime() { $("#hTime").textContent = G.time.toFixed(1); }
function hud() {
  $("#hStage").textContent = G.custom ? "★" : G.stage + 1; $("#hName").textContent = STAGE()?.name?.[state.lang] || "";
  $("#hMoves").textContent = G.moves; $("#hPar").textContent = G.par; hudTime();
}

/* ---------- 사운드 ---------- */
let AC = null;
function beep(notes, type = "triangle", vol = 0.14) {
  if (!state.sound) return;
  try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); let t0 = AC.currentTime;
    for (const [f, d] of notes) { const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d); o.connect(g).connect(AC.destination); o.start(t0); o.stop(t0 + d + 0.02); t0 += d * 0.85; }
  } catch { /* 오디오 미지원 */ }
}

/* ---------- UI ---------- */
function applyLang() {
  document.documentElement.lang = state.lang;
  document.querySelectorAll("[data-i18n]").forEach((el) => { el.innerHTML = t(el.dataset.i18n); });
  $("#langBtn").textContent = state.lang === "ko" ? "EN" : "한국어";
  $("#soundBtn").textContent = state.sound ? "🔊" : "🔇";
  $("#rName").textContent = G.ai.src === "bot" ? t("botOffline") : t("botName");
  if (G.cars.length) hud();
}
function openKey() { $("#keyIn").value = state.key; const known = MODELS.includes(state.model); $("#modelSel").value = known ? state.model : "custom"; $("#modelIn").hidden = known; $("#modelIn").value = known ? "" : state.model; $("#keyDlg").showModal(); }
$("#modelSel").onchange = () => { $("#modelIn").hidden = $("#modelSel").value !== "custom"; };
$("#keyBtn").onclick = openKey;
$("#keySave").onclick = () => { state.key = $("#keyIn").value.trim(); state.model = $("#modelSel").value === "custom" ? $("#modelIn").value.trim() || "gemini-4-neon" : $("#modelSel").value; LS("key", state.key); LS("model", state.model); toast(t("saved")); };
$("#langBtn").onclick = () => { state.lang = state.lang === "ko" ? "en" : "ko"; LS("lang", state.lang); applyLang(); };
$("#soundBtn").onclick = () => { state.sound = !state.sound; LS("sound", state.sound ? "on" : "off"); applyLang(); };
$("#startBtn").onclick = () => loadStage(0);
$("#undoBtn").onclick = undo;
$("#resetBtn").onclick = () => loadStage(G.stage, G.custom);
$("#hintBtn").onclick = hint;
$("#viewBtn").onclick = () => { view = 1 - view; };
$("#genBtn").onclick = genStage;
$("#retryBtn").onclick = () => loadStage(G.stage, G.custom);
$("#nextBtn").onclick = () => { if (G.custom || G.stage >= 4) showFinal(); else loadStage(G.stage + 1); };
$("#againBtn").onclick = () => { G.results = []; loadStage(0); };
$("#randBtn").onclick = () => { $("#finalScr").hidden = true; loadStage(4, randomStage((Date.now() % 100000) + 1)); };

// 스크린샷·녹화용 훅: 내 쪽 최적 풀이 자동 재생
let autoT = null;
function autoplay(step = 1.1, maxMoves = 99) {
  clearInterval(autoT); let n = 0;
  autoT = setInterval(() => { if (!G.running || n >= maxMoves) { clearInterval(autoT); return; } const s = PK.solve(G.cars); if (!s || !s.length) { clearInterval(autoT); return; } select(s[0].id); setTimeout(() => doMove(s[0].id, s[0].d), step * 400); n++; }, step * 1000);
}
window.__parking = { G, loadStage, doMove, select, undo, hint, autoplay, showWin, showFinal, setView: (v) => (view = v), genStage, render: () => renderer.render(scene, camera),
  screen: (id, off = 0) => { const c = G.cars.find((x) => x.id === id), v = center(c, off).add(new THREE.Vector3(0, 0.4, 0)).project(camera), r = canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; } };

resize(); applyLang();
G.cars = toCars(PK_STAGES[0].cars); G.cars.forEach((c, k) => { const m = makeCar(c, k); m.position.copy(center(c)); scene.add(m); G.meshes[c.id] = m; m.userData.off = 0; });
G.running = false;
if (DEMO) { $("#demoBadge").hidden = false; toast(t("demoLoaded")); }
requestAnimationFrame(loop);
