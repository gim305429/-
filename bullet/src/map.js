// 시가전 맵: 72m 도시 블록
// - 모서리 5층 빌딩 4개(옥상에서 시작), 가운데 3층 건물 4개, 광장과 거리(차·바리케이드)
// - 모든 건물은 안쪽 계단(지그재그)으로 옥상까지 올라갈 수 있어요
// - 모든 장애물은 축 정렬 상자(AABB). 충돌은 격자 색인으로 빠르게 찾아요
// - 봇용 길찾기 그래프(NAV)와 무기 배치(PICKUPS), 스폰 위치도 여기서 만듭니다

export const ARENA = 36;          // 경기장 반폭 (m)
export const WALL_H = 10;         // 바깥 벽 높이
export const SKY_LIMIT = 45;      // 총알이 이보다 높이 가면 사라짐
export const FH = 3.2;            // 층 높이

export const BOXES = [];          // 충돌 상자 {x0,x1,y0,y1,z0,z1,c}
export const PAINT = [];          // 바닥 칠(충돌 없음) {x0,x1,z0,z1,c}
export const SKYLINE = [];        // 경기장 밖 배경 빌딩 {x0,x1,h,z0,z1}
export const NAV = [];            // 길찾기 노드 {x,y,z,nb:[],tag}
export const PICKUPS = [];        // 무기 {x,y,z,w,node}
export const TOWERS = [];         // 빌딩별 옥상 스폰 목록
export const SPAWN_GROUND = [];

const add = (x0, x1, y0, y1, z0, z1, c) => {
  if (x1 - x0 < 1e-3 || y1 - y0 < 1e-3 || z1 - z0 < 1e-3) return;
  BOXES.push({ x0, x1, y0, y1, z0, z1, c });
};
const node = (x, y, z, tag = '') => { NAV.push({ x, y, z, nb: [], tag }); return NAV.length - 1; };
const link = (a, b) => { if (a === b || NAV[a].nb.includes(b)) return; NAV[a].nb.push(b); NAV[b].nb.push(a); };
const faceCenter = (x, z) => Math.atan2(x, z);

// 건물 좌표계 → 세계 좌표 (90도 단위 회전)
function frame(cx, cz, r) {
  const P = (x, z) => r === 0 ? [cx + x, cz + z] : r === 1 ? [cx - z, cz + x] : r === 2 ? [cx - x, cz - z] : [cx + z, cz - x];
  const R = (x0, x1, y0, y1, z0, z1, c) => {
    const a = P(x0, z0), b = P(x1, z1);
    add(Math.min(a[0], b[0]), Math.max(a[0], b[0]), y0, y1, Math.min(a[1], b[1]), Math.max(a[1], b[1]), c);
  };
  const N = (x, y, z, tag) => { const [wx, wz] = P(x, z); return node(wx, y, wz, tag); };
  return { P, R, N };
}

// ---------- 건물 ----------
// 북쪽(지역 -z)에 지그재그 계단 2줄, 남쪽(+z)과 동쪽(+x) 1층에 문, 층마다 창문
function building(cx, cz, W, D, F, r, st) {
  const { P, R, N } = frame(cx, cz, r);
  const T = 0.4, LW = 1.3, NS = 10, rise = FH / NS, SD = 0.5, RUN = NS * SD, LAND = 1.1;
  const x0 = -W / 2, x1 = W / 2, z0 = -D / 2, z1 = D / 2;
  const ix0 = x0 + T, ix1 = x1 - T, iz0 = z0 + T, iz1 = z1 - T;
  const xs = ix0 + LAND, xe = xs + RUN;
  const lanes = [[iz0, iz0 + LW], [iz0 + LW, iz0 + 2 * LW]];
  const roomZ0 = iz0 + 2 * LW, roomZ = (roomZ0 + iz1) / 2, front = roomZ0 + 0.7;
  const H = F * FH;

  // 바깥벽 (창문·문 구멍)
  const run = (alongX, f0, f1, a0, a1, door) => {
    const L = a1 - a0, n = Math.max(1, Math.floor((L - 1.2) / 2.8));
    const seg = (a, b, ya, yb) => alongX ? R(a, b, ya, yb, f0, f1, st.wall) : R(f0, f1, ya, yb, a, b, st.wall);
    for (let k = 0; k < F; k++) {
      const y0 = k * FH, y1 = (k + 1) * FH;
      let op = [];
      for (let i = 0; i < n; i++) { const c = a0 + L * (i + 0.5) / n; op.push([c - 0.65, c + 0.65, 1.0, 2.25]); }
      if (k === 0 && door) {
        const c = (a0 + a1) / 2;
        op = op.filter(o => o[1] < c - 0.9 || o[0] > c + 0.9);
        op.push([c - 0.8, c + 0.8, 0, 2.4]);
        op.sort((a, b) => a[0] - b[0]);
      }
      let cur = a0;
      for (const [oa, ob, ya, yb] of op) { seg(cur, oa, y0, y1); seg(oa, ob, y0, y0 + ya); seg(oa, ob, y0 + yb, y1); cur = ob; }
      seg(cur, a1, y0, y1);
    }
  };
  run(true, z0, z0 + T, x0, x1, false);
  run(true, z1 - T, z1, x0, x1, true);
  run(false, x0, x0 + T, z0 + T, z1 - T, false);
  run(false, x1 - T, x1, z0 + T, z1 - T, true);

  // 바닥판(계단 구멍 제외)과 옥상
  for (let k = 1; k <= F; k++) {
    const yt = k * FH, yb = yt - 0.25, roof = k === F;
    const X0 = roof ? x0 : ix0, X1 = roof ? x1 : ix1, Z0 = roof ? z0 : iz0, Z1 = roof ? z1 : iz1, c = roof ? st.roof : 'floor';
    const L = lanes[(k - 1) % 2];
    R(X0, X1, yb, yt, Z0, L[0], c);
    R(X0, X1, yb, yt, L[1], Z1, c);
    R(X0, xs, yb, yt, L[0], L[1], c);
    R(xe, X1, yb, yt, L[0], L[1], c);
  }
  // 옥상 난간
  const PT = 0.3, PH = 1.1;
  R(x0, x1, H, H + PH, z0, z0 + PT, 'par'); R(x0, x1, H, H + PH, z1 - PT, z1, 'par');
  R(x0, x0 + PT, H, H + PH, z0 + PT, z1 - PT, 'par'); R(x1 - PT, x1, H, H + PH, z0 + PT, z1 - PT, 'par');
  // 계단 (속이 찬 계단)
  for (let k = 0; k < F; k++) {
    const L = lanes[k % 2], up = k % 2 === 0;
    for (let i = 0; i < NS; i++) {
      const top = k * FH + (i + 1) * rise;
      if (up) R(xs + i * SD, xs + (i + 1) * SD, k * FH, top, L[0], L[1], 'stair');
      else R(xe - (i + 1) * SD, xe - i * SD, k * FH, top, L[0], L[1], 'stair');
    }
  }
  // 층마다 엄폐용 책상
  for (let k = 0; k < F; k++) {
    const y = k * FH, tz = iz1 - 1.2;
    R(x0 + W * 0.28 - 0.7, x0 + W * 0.28 + 0.7, y, y + 0.95, tz - 0.4, tz + 0.4, 'table');
    R(x1 - W * 0.28 - 0.7, x1 - W * 0.28 + 0.7, y, y + 0.95, tz - 0.4, tz + 0.4, 'table');
  }

  // 길찾기 노드
  const room = [];
  for (let k = 0; k <= F; k++) room.push(N(0, k * FH, roomZ, k === F ? 'roof' : ''));
  const lz = L => (L[0] + L[1]) / 2;
  for (let k = 0; k < F; k++) {
    const L = lanes[k % 2], up = k % 2 === 0;
    const bx = up ? xs - LAND / 2 : xe + 0.55, tx = up ? xe + 0.55 : xs - LAND / 2;
    const b = N(bx, k * FH, lz(L)), bf = N(bx, k * FH, front);
    const t = N(tx, (k + 1) * FH, lz(L)), tf = N(tx, (k + 1) * FH, front);
    link(b, t); link(b, bf); link(bf, room[k]); link(t, tf); link(tf, room[k + 1]);
  }
  const din = N(0, 0, z1 - 1.0), dout = N(0, 0, z1 + 1.8, 'door');
  link(room[0], din); link(din, dout);
  const din2 = N(x1 - 1.0, 0, 0), dout2 = N(x1 + 1.8, 0, 0, 'door');
  link(room[0], din2); link(din2, dout2);
  // 옥상 저격 자리
  const snipe = [[x0 + 1.1, z1 - 1.1], [x1 - 1.1, z1 - 1.1], [x0 + 1.1, roomZ], [x1 - 1.1, roomZ]].map(([x, z]) => {
    const n = N(x, H, z, 'snipe'); link(n, room[F]); return n;
  });
  const spawns = snipe.map(i => ({ x: NAV[i].x, y: H, z: NAV[i].z, yaw: faceCenter(NAV[i].x, NAV[i].z) }));
  return { room, doors: [dout, dout2], spawns, snipe, H };
}

// ---------- 배치 ----------
const A = ARENA;
add(-A - 1, A + 1, 0, WALL_H, -A - 1, -A, 'outer');
add(-A - 1, A + 1, 0, WALL_H, A, A + 1, 'outer');
add(-A - 1, -A, 0, WALL_H, -A, A, 'outer');
add(A, A + 1, 0, WALL_H, -A, A, 'outer');

const TOWER_STYLE = { wall: 'concrete', roof: 'roofG' };
const MID_STYLE = { wall: 'brick', roof: 'roofR' };
const towerDefs = [[-24, -24, 0], [24, -24, 1], [24, 24, 2], [-24, 24, 3]];
const doors = [];
for (const [x, z, r] of towerDefs) {
  const b = building(x, z, 12, 12, 5, r, TOWER_STYLE);
  TOWERS.push({ x, z, spawns: b.spawns, snipe: b.snipe, roof: b.room[5], H: b.H });
  doors.push(...b.doors);
  PICKUPS.push({ x: NAV[b.room[5]].x, y: b.H, z: NAV[b.room[5]].z, w: 'sniper', node: b.room[5] });
}
const midDefs = [[0, -21, 0, 'smg'], [21, 0, 1, 'shotgun'], [0, 21, 2, 'smg'], [-21, 0, 3, 'shotgun']];
midDefs.forEach(([x, z, r, w], i) => {
  const b = building(x, z, 11, 9, 3, r, MID_STYLE);
  doors.push(...b.doors);
  const n1 = b.room[1];
  PICKUPS.push({ x: NAV[n1].x, y: FH, z: NAV[n1].z, w, node: n1 });
  if (i % 2 === 0) PICKUPS.push({ x: NAV[b.room[3]].x, y: b.H, z: NAV[b.room[3]].z, w: 'rocket', node: b.room[3] });
});

// 거리 소품: 90도씩 돌려 4번 배치 (공평하게)
const rot4 = (x, z, k) => k === 0 ? [x, z] : k === 1 ? [-z, x] : k === 2 ? [-x, -z] : [z, -x];
function prop(x, z, w, d, y0, y1, c, k) {
  const [ax, az] = rot4(x - w / 2, z - d / 2, k), [bx, bz] = rot4(x + w / 2, z + d / 2, k);
  add(Math.min(ax, bx), Math.max(ax, bx), y0, y1, Math.min(az, bz), Math.max(az, bz), c);
}
function car(x, z, alongX, c, k) {
  const w = alongX ? 4.2 : 1.9, d = alongX ? 1.9 : 4.2;
  prop(x, z, w, d, 0, 1.0, c, k);
  prop(x, z, alongX ? 2.2 : 1.7, alongX ? 1.7 : 2.2, 1.0, 1.6, c, k);
}
const carCols = ['car1', 'car2', 'car3', 'car4'];
for (let k = 0; k < 4; k++) {
  car(9, -4.5, false, carCols[k], k);
  car(-11.5, -13, true, carCols[(k + 1) % 4], k);
  car(29.5, -12, false, carCols[(k + 2) % 4], k);
  prop(4.5, -11, 2.6, 0.6, 0, 1.1, 'barrier', k);      // 콘크리트 방벽
  prop(13, -13, 0.6, 2.6, 0, 1.1, 'barrier', k);
  prop(30, 3, 2.4, 0.6, 0, 1.1, 'barrier', k);
  prop(16, -24, 1.4, 1.4, 0, 1.4, 'crate', k);
  prop(16, -26, 1.4, 1.4, 0, 1.4, 'crate', k);
  prop(16, -26, 1.4, 1.4, 1.4, 2.8, 'crate', k);
  prop(10.5, -30, 3, 1.6, 0, 1.6, 'kiosk', k);          // 가판대
  prop(10.5, -30, 3.4, 2, 2.4, 2.6, 'kiosk', k);
  prop(10.5, -31.2, 0.15, 0.15, 1.6, 2.4, 'lamp', k);
  prop(7, -7, 0.25, 0.25, 0, 5, 'lamp', k);             // 가로등
  prop(7, -7, 1.2, 0.3, 4.8, 5.05, 'lamp', k);
}
// 광장 분수
add(-2, 2, 0, 0.7, -2, 2, 'stone');
add(-0.4, 0.4, 0.7, 2.4, -0.4, 0.4, 'stone');
add(-1, 1, 2.2, 2.5, -1, 1, 'stone');

// 바닥 칠: 광장, 인도, 차선
PAINT.push({ x0: -14, x1: 14, z0: -14, z1: 14, c: 'plaza' });
for (const [x, z] of towerDefs) PAINT.push({ x0: x - 7.6, x1: x + 7.6, z0: z - 7.6, z1: z + 7.6, c: 'walk' });
for (const [x, z, r] of midDefs) {
  const w = r % 2 ? 9 : 11, d = r % 2 ? 11 : 9;
  PAINT.push({ x0: x - w / 2 - 1.6, x1: x + w / 2 + 1.6, z0: z - d / 2 - 1.6, z1: z + d / 2 + 1.6, c: 'walk' });
}
for (const [x, z] of towerDefs) PAINT.push({ x0: x - 6, x1: x + 6, z0: z - 6, z1: z + 6, c: 'inside' });
for (const [x, z, r] of midDefs) {
  const w = r % 2 ? 9 : 11, d = r % 2 ? 11 : 9;
  PAINT.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, c: 'inside' });
}
for (let t = -12; t <= 12; t += 4) {         // 광장 둘레 횡단보도
  for (const s of [1, -1]) {
    PAINT.push({ x0: t - 0.7, x1: t + 0.7, z0: s * 15 - 1.2, z1: s * 15 + 1.2, c: 'line' });
    PAINT.push({ x0: s * 15 - 1.2, x1: s * 15 + 1.2, z0: t - 0.7, z1: t + 0.7, c: 'line' });
  }
}

// 경기장 밖 배경 빌딩
{
  let s = 7;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 44; i++) {
    const side = i % 4, t = -60 + (i >> 2) * 11 + rand() * 4, dist = 46 + rand() * 30;
    const w = 7 + rand() * 9, h = 14 + rand() * 40;
    const [x, z] = side === 0 ? [t, -dist] : side === 1 ? [dist, t] : side === 2 ? [-t, dist] : [-dist, -t];
    SKYLINE.push({ x0: x - w / 2, x1: x + w / 2, z0: z - w / 2, z1: z + w / 2, h });
  }
}

// ---------- 충돌 색인 ----------
const CELL = 4, GO = A + 4, GN = Math.ceil(GO * 2 / CELL);
const grid = Array.from({ length: GN * GN }, () => []);
const ci = v => Math.max(0, Math.min(GN - 1, Math.floor((v + GO) / CELL)));
BOXES.forEach((b, i) => {
  for (let gx = ci(b.x0); gx <= ci(b.x1); gx++) for (let gz = ci(b.z0); gz <= ci(b.z1); gz++) grid[gx * GN + gz].push(i);
});
const marks = new Uint32Array(BOXES.length);
let stamp = 0;
function each(x0, z0, x1, z1, fn) {
  stamp++;
  const a0 = ci(Math.min(x0, x1)), a1 = ci(Math.max(x0, x1)), b0 = ci(Math.min(z0, z1)), b1 = ci(Math.max(z0, z1));
  for (let gx = a0; gx <= a1; gx++) for (let gz = b0; gz <= b1; gz++) {
    for (const i of grid[gx * GN + gz]) { if (marks[i] === stamp) continue; marks[i] = stamp; if (fn(BOXES[i]) === false) return; }
  }
}

// ---------- 몸 충돌 ----------
export const STEP = 0.5, BODY_H = 1.8;

// 원(반지름 r)을 옆으로 밀어냄. 발 높이 y 기준, 계단 한 칸(STEP) 이하는 무시
export function collideXZ(p, r) {
  const yb = p.y + STEP, yt = p.y + BODY_H;
  for (let it = 0; it < 2; it++) {
    each(p.x - r, p.z - r, p.x + r, p.z + r, b => {
      if (b.y1 <= yb || b.y0 >= yt) return;
      const nx = Math.max(b.x0, Math.min(p.x, b.x1)), nz = Math.max(b.z0, Math.min(p.z, b.z1));
      const dx = p.x - nx, dz = p.z - nz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) return;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
      else {
        const o = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], m = Math.min(...o), i = o.indexOf(m);
        if (i === 0) p.x = b.x0 - r; else if (i === 1) p.x = b.x1 + r; else if (i === 2) p.z = b.z0 - r; else p.z = b.z1 + r;
      }
    });
  }
  const lim = A - r;
  p.x = Math.max(-lim, Math.min(lim, p.x)); p.z = Math.max(-lim, Math.min(lim, p.z));
}
// 발밑 높이: 원과 겹치는 상자 중 윗면이 maxTop 이하인 가장 높은 것 (없으면 땅 0)
export function groundAt(x, z, r, maxTop) {
  let g = 0;
  each(x - r, z - r, x + r, z + r, b => {
    if (b.y1 > maxTop || b.y1 <= g) return;
    if (x + r <= b.x0 || x - r >= b.x1 || z + r <= b.z0 || z - r >= b.z1) return;
    g = b.y1;
  });
  return g;
}
// 머리 위 천장 높이: 원과 겹치는 상자 중 아랫면이 minBottom 이상인 가장 낮은 것
export function ceilAt(x, z, r, minBottom) {
  let c = 1e9;
  each(x - r, z - r, x + r, z + r, b => {
    if (b.y0 < minBottom || b.y0 >= c) return;
    if (x + r <= b.x0 || x - r >= b.x1 || z + r <= b.z0 || z - r >= b.z1) return;
    c = b.y0;
  });
  return c;
}
export function blockedAt(x, y, z, r) {
  let hit = false;
  each(x - r, z - r, x + r, z + r, b => {
    if (b.y1 <= y + 0.05 || b.y0 >= y + BODY_H) return;
    if (x + r <= b.x0 || x - r >= b.x1 || z + r <= b.z0 || z - r >= b.z1) return;
    hit = true; return false;
  });
  return hit || Math.abs(x) > A - r || Math.abs(z) > A - r;
}

// 선분 a→b 가 상자(r만큼 부풀림)에 처음 닿는 비율 t (0..1), 없으면 -1. 땅(y=0)도 포함
export function segHit(ax, ay, az, bx, by, bz, r = 0) {
  let best = 2;
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  each(Math.min(ax, bx) - r, Math.min(az, bz) - r, Math.max(ax, bx) + r, Math.max(az, bz) + r, b => {
    let t0 = 0, t1 = 1;
    const ax_ = [ax, dx, b.x0 - r, b.x1 + r], ay_ = [ay, dy, b.y0 - r, b.y1 + r], az_ = [az, dz, b.z0 - r, b.z1 + r];
    for (const [o, d, lo, hi] of [ax_, ay_, az_]) {
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return; continue; }
      let ta = (lo - o) / d, tb = (hi - o) / d;
      if (ta > tb) { const q = ta; ta = tb; tb = q; }
      if (ta > t0) t0 = ta; if (tb < t1) t1 = tb;
      if (t0 > t1) return;
    }
    if (t0 < best) best = t0;
  });
  if (ay >= r && by < r) { const t = (ay - r) / (ay - by); if (t < best) best = t; }
  return best <= 1 ? best : -1;
}

// 두 선분 사이 최소 거리
export function segSeg(p1, q1, p2, q2) {
  const d1 = [q1[0] - p1[0], q1[1] - p1[1], q1[2] - p1[2]];
  const d2 = [q2[0] - p2[0], q2[1] - p2[1], q2[2] - p2[2]];
  const r = [p1[0] - p2[0], p1[1] - p2[1], p1[2] - p2[2]];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r);
  let s, t;
  const cl = x => Math.max(0, Math.min(1, x));
  if (a <= 1e-9 && e <= 1e-9) { s = t = 0; }
  else if (a <= 1e-9) { s = 0; t = cl(f / e); }
  else {
    const c = dot(d1, r);
    if (e <= 1e-9) { t = 0; s = cl(-c / a); }
    else {
      const b = dot(d1, d2), den = a * e - b * b;
      s = den !== 0 ? cl((b * f - c * e) / den) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = cl(-c / a); }
      else if (t > 1) { t = 1; s = cl((b - c) / a); }
    }
  }
  const x = r[0] + d1[0] * s - d2[0] * t, y = r[1] + d1[1] * s - d2[1] * t, z = r[2] + d1[2] * s - d2[2] * t;
  return { d: Math.sqrt(x * x + y * y + z * z), s, t };
}

// ---------- 거리 길찾기 노드 ----------
const clearWalk = (a, b) =>
  segHit(a.x, a.y + 0.7, a.z, b.x, b.y + 0.7, b.z, 0.35) < 0 && segHit(a.x, a.y + 1.6, a.z, b.x, b.y + 1.6, b.z, 0.35) < 0;
{
  const street = [];
  for (let x = -30; x <= 30; x += 6) for (let z = -30; z <= 30; z += 6) {
    if (!blockedAt(x, 0, z, 0.8)) street.push(node(x, 0, z, 'street'));
  }
  for (const p of [[0, 12], [0, -12], [12, 0], [-12, 0]]) {
    const n = node(p[0], 0, p[1], 'street'); street.push(n);
    SPAWN_GROUND.push({ x: p[0], y: 0, z: p[1], yaw: faceCenter(p[0], p[1]) });
  }
  for (const [x, z, w] of [[10, 10, 'smg'], [-10, 10, 'shotgun'], [-10, -10, 'smg'], [10, -10, 'shotgun']]) {
    const n = node(x, 0, z, 'street'); street.push(n);
    PICKUPS.push({ x, y: 0, z, w, node: n });
  }
  for (let i = 0; i < street.length; i++) for (let j = i + 1; j < street.length; j++) {
    const a = NAV[street[i]], b = NAV[street[j]];
    const d = Math.hypot(a.x - b.x, a.z - b.z);
    if (d < 9 && clearWalk(a, b)) link(street[i], street[j]);
  }
  for (const dn of doors) {
    const a = NAV[dn];
    const near = street.map(s => [s, Math.hypot(NAV[s].x - a.x, NAV[s].z - a.z)]).filter(([, d]) => d < 10).sort((p, q) => p[1] - q[1]);
    let n = 0;
    for (const [s] of near) { if (clearWalk(a, NAV[s])) { link(dn, s); if (++n >= 3) break; } }
  }
}

// ---------- 길찾기 ----------
export function navNearest(x, y, z) {
  const c = [];
  NAV.forEach((n, i) => { if (Math.abs(n.y - y) < 1.4) c.push([i, Math.hypot(n.x - x, n.z - z)]); });
  if (!c.length) NAV.forEach((n, i) => c.push([i, Math.hypot(n.x - x, n.y - y, n.z - z)]));
  c.sort((a, b) => a[1] - b[1]);
  for (let k = 0; k < Math.min(6, c.length); k++) {
    const n = NAV[c[k][0]];
    if (segHit(x, y + 0.9, z, n.x, n.y + 0.9, n.z, 0.2) < 0) return c[k][0];
  }
  return c[0][0];
}
export function navPath(from, to) {
  if (from === to) return [to];
  const N = NAV.length, g = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N);
  const h = i => Math.hypot(NAV[i].x - NAV[to].x, NAV[i].y - NAV[to].y, NAV[i].z - NAV[to].z);
  const open = [from]; g[from] = 0;
  while (open.length) {
    let bi = 0, bf = Infinity;
    for (let k = 0; k < open.length; k++) { const f = g[open[k]] + h(open[k]); if (f < bf) { bf = f; bi = k; } }
    const cur = open.splice(bi, 1)[0];
    if (cur === to) break;
    if (done[cur]) continue; done[cur] = 1;
    for (const nb of NAV[cur].nb) {
      const a = NAV[cur], b = NAV[nb];
      const ng = g[cur] + Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      if (ng < g[nb]) { g[nb] = ng; prev[nb] = cur; open.push(nb); }
    }
  }
  if (prev[to] < 0) return null;
  const path = [];
  for (let c = to; c !== from && c >= 0; c = prev[c]) path.push(c);
  return path.reverse();
}

// ---------- 몸 이동 (중력·계단·점프) ----------
export const GRAV = 22, JUMP_V = 8;
export function moveBody(p, mx, mz, dt, r) {
  p.x += mx; p.z += mz;
  collideXZ(p, r);
  p.vy -= GRAV * dt;
  let ny = p.y + p.vy * dt;
  const fr = r * 0.75;
  const g = groundAt(p.x, p.z, fr, p.y + STEP);
  if (p.vy <= 0) {
    if (ny <= g) { ny = g; p.vy = 0; p.onGround = true; }
    else if (p.onGround && p.y - g <= STEP + 0.02) { ny = g; p.vy = 0; }   // 계단 내려가기
    else p.onGround = false;
  } else {
    const c = ceilAt(p.x, p.z, fr, p.y + 1.0);
    if (ny + BODY_H > c) { ny = c - BODY_H; p.vy = 0; }
    p.onGround = false;
  }
  p.y = ny;
}
