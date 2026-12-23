// 6×6 주차 퍼즐 풀이기(BFS) — 브라우저와 Node 양쪽에서 사용
// 차: {id, x, y, len, dir:"h"|"v"} · 빨간 차 id "R"은 y=2 가로, 오른쪽 출구(x+len=6)로 나가면 클리어
(function (root) {
  const N = 6, EXIT_Y = 2;
  const key = (cars) => cars.map((c) => c.x + "," + c.y).join("|");
  function grid(cars) { const g = Array(N * N).fill(-1); cars.forEach((c, i) => { for (let k = 0; k < c.len; k++) g[(c.y + (c.dir === "v" ? k : 0)) * N + c.x + (c.dir === "h" ? k : 0)] = i; }); return g; }
  // i번 차가 d칸(음수=왼/위) 움직일 수 있나
  function canMove(cars, i, d, g = grid(cars)) {
    const c = cars[i]; if (!d) return false; const s = Math.sign(d);
    for (let k = 1; k <= Math.abs(d); k++) {
      const x = c.dir === "h" ? (s > 0 ? c.x + c.len - 1 + k : c.x - k) : c.x;
      const y = c.dir === "v" ? (s > 0 ? c.y + c.len - 1 + k : c.y - k) : c.y;
      if (x < 0 || y < 0 || x >= N || y >= N || g[y * N + x] !== -1) return false;
    }
    return true;
  }
  function moves(cars) {
    const g = grid(cars), out = [];
    cars.forEach((c, i) => { for (const s of [-1, 1]) for (let d = s; Math.abs(d) < N; d += s) { if (!canMove(cars, i, d, g)) break; out.push([i, d]); } });
    return out;
  }
  const apply = (cars, i, d) => cars.map((c, j) => (j !== i ? c : { ...c, x: c.dir === "h" ? c.x + d : c.x, y: c.dir === "v" ? c.y + d : c.y }));
  const solved = (cars) => { const r = cars.find((c) => c.id === "R"); return r.x + r.len === N; };
  // 최소 이동 수 풀이 [{id, d}] (없으면 null)
  function solve(cars, limit = 200000) {
    const start = cars.map((c) => ({ ...c }));
    if (solved(start)) return [];
    const seen = new Map([[key(start), null]]); const q = [start]; let head = 0;
    while (head < q.length && seen.size < limit) {
      const cur = q[head++];
      for (const [i, d] of moves(cur)) {
        const nx = apply(cur, i, d), k = key(nx);
        if (seen.has(k)) continue;
        seen.set(k, { prev: key(cur), mv: { id: cur[i].id, d }, state: cur });
        if (solved(nx)) { const path = []; let kk = k; while (seen.get(kk)) { const e = seen.get(kk); path.unshift(e.mv); kk = e.prev; } return path; }
        q.push(nx);
      }
    }
    return null;
  }
  function valid(cars) {
    if (!Array.isArray(cars) || cars.length < 2 || cars.length > 16) return false;
    const r = cars.filter((c) => c.id === "R"); if (r.length !== 1 || r[0].dir !== "h" || r[0].y !== EXIT_Y || r[0].len !== 2) return false;
    const g = Array(N * N).fill(0);
    for (const c of cars) {
      if (!["h", "v"].includes(c.dir) || ![2, 3].includes(c.len)) return false;
      for (let k = 0; k < c.len; k++) { const x = c.x + (c.dir === "h" ? k : 0), y = c.y + (c.dir === "v" ? k : 0); if (x < 0 || y < 0 || x >= N || y >= N || g[y * N + x]++) return false; }
      if (c.dir === "h" && c.y === EXIT_Y && c.id !== "R" && c.x > r[0].x) return false; // 빨간 차 앞 가로 차는 영원히 못 비킴
    }
    return true;
  }
  root.PK = { N, EXIT_Y, grid, canMove, moves, apply, solved, solve, valid };
  if (typeof module !== "undefined") module.exports = root.PK;
})(typeof window !== "undefined" ? window : globalThis);
