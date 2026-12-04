// 경기장 배치와 충돌 계산
// 모든 장애물은 축 정렬 상자(AABB): x0..x1, y0..y1, z0..z1
// 좌우·앞뒤가 대칭이라 어느 스폰에서 시작해도 공평해요.

export const ARENA = 22;          // 경기장 반폭 (m)
export const WALL_H = 6;          // 바깥 벽 높이
export const SKY_LIMIT = 14;      // 총알이 이보다 높이 가면 사라짐

export const BOXES = [];
const box = (cx, cz, w, d, y0, y1, c = 'stone') =>
  BOXES.push({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, y0, y1, c });
const quad = f => { for (const sx of [1, -1]) for (const sz of [1, -1]) f(sx, sz); };

// 바깥 벽
const A = ARENA;
box(0, -A - 0.5, 2 * A + 2, 1, 0, WALL_H, 'wall');
box(0, A + 0.5, 2 * A + 2, 1, 0, WALL_H, 'wall');
box(-A - 0.5, 0, 1, 2 * A, 0, WALL_H, 'wall');
box(A + 0.5, 0, 1, 2 * A, 0, WALL_H, 'wall');

// 가운데 오두막: 남북 문, 동서 창문, 지붕
const H = 4.5, T = 0.5, WH = 3.2;
for (const s of [1, -1]) {
  box(-2.75, s * H, 3.5, T, 0, WH, 'hut');           // 문 양옆 벽
  box(2.75, s * H, 3.5, T, 0, WH, 'hut');
  box(0, s * H, 2, T, 2.3, WH, 'hut');               // 문 위
  box(s * H, -2.75, T, 3.5, 0, WH, 'hut');           // 창문 양옆 벽
  box(s * H, 2.75, T, 3.5, 0, WH, 'hut');
  box(s * H, 0, T, 2, 0, 1.0, 'hut');                // 창문 아래
  box(s * H, 0, T, 2, 2.1, WH, 'hut');               // 창문 위
}
box(0, 0, 9.6, 9.6, WH, WH + 0.35, 'roof');
box(0, 0, 1.3, 1.3, 0, 1.0, 'crate');               // 오두막 안 상자

// 높은 기둥 4개
quad((sx, sz) => box(sx * 9, sz * 9, 1.4, 1.4, 0, 5, 'pillar'));

// 동서 아치 (밑으로 걷고, 총알도 지나감)
for (const s of [1, -1]) {
  box(s * 15, -3.2, 1, 1, 0, 4.2, 'pillar');
  box(s * 15, 3.2, 1, 1, 0, 4.2, 'pillar');
  box(s * 15, 0, 1, 7.4, 3, 4.2, 'beam');
}

// 남북 낮은 벽 (다리만 가려 줌)
for (const s of [1, -1]) box(0, s * 14.5, 6, 0.5, 0, 1.1, 'low');

// ㄱ자 벽
quad((sx, sz) => {
  box(sx * 12, sz * 6, 4, 0.5, 0, 2.4, 'wall2');
  box(sx * 13.75, sz * 7.5, 0.5, 3.5, 0, 2.4, 'wall2');
});

// 상자 더미
quad((sx, sz) => {
  box(sx * 16, sz * 15.5, 2, 2, 0, 2, 'crate');
  box(sx * 7, sz * 15.5, 1.6, 1.6, 0, 1.6, 'crate');
  box(sx * 7, sz * 15.5, 1.6, 1.6, 1.6, 3.2, 'crate');
  box(sx * 4.2, sz * 9.5, 1.4, 1.4, 0, 1.4, 'crate');
});

// 스폰 위치 (yaw는 가운데를 바라보게)
const face = (x, z) => ({ x, z, yaw: Math.atan2(x, z) });
export const SPAWNS_DUEL = [face(0, 19.5), face(0, -19.5)];
export const SPAWNS_FFA = [
  face(0, 19.5), face(0, -19.5), face(19.5, 0), face(-19.5, 0),
  face(19, 19), face(-19, -19), face(19, -19), face(-19, 19)
];

// 이동 충돌: 원(반지름 r)을 상자 밖으로 밀어냄. 발 높이에 걸리는 상자만.
export function pushOut(p, r) {
  for (let it = 0; it < 2; it++) {
    for (const b of BOXES) {
      if (b.y0 > 1.7) continue;
      const nx = Math.max(b.x0, Math.min(p.x, b.x1));
      const nz = Math.max(b.z0, Math.min(p.z, b.z1));
      let dx = p.x - nx, dz = p.z - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2), k = (r - d) / d;
        p.x += dx * k; p.z += dz * k;
      } else {
        // 중심이 상자 안: 가장 가까운 면으로
        const o = [p.x - b.x0 + r, b.x1 - p.x + r, p.z - b.z0 + r, b.z1 - p.z + r];
        const m = Math.min(...o), i = o.indexOf(m);
        if (i === 0) p.x = b.x0 - r; else if (i === 1) p.x = b.x1 + r;
        else if (i === 2) p.z = b.z0 - r; else p.z = b.z1 + r;
      }
    }
  }
  const lim = A - r;
  p.x = Math.max(-lim, Math.min(lim, p.x));
  p.z = Math.max(-lim, Math.min(lim, p.z));
}

export function insideAny(x, z, r) {
  for (const b of BOXES) {
    if (b.y0 > 1.7) continue;
    if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) return true;
  }
  return Math.abs(x) > A - r || Math.abs(z) > A - r;
}

// 선분 a→b 가 상자(반지름 r만큼 부풀린)에 처음 닿는 비율 t (0..1). 없으면 -1. 바닥(y<0)도 포함.
export function segHit(ax, ay, az, bx, by, bz, r = 0) {
  let best = 2;
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  for (const b of BOXES) {
    let t0 = 0, t1 = 1, ok = true;
    const s = [[ax, dx, b.x0 - r, b.x1 + r], [ay, dy, b.y0 - r, b.y1 + r], [az, dz, b.z0 - r, b.z1 + r]];
    for (const [o, d, lo, hi] of s) {
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { ok = false; break; } continue; }
      let ta = (lo - o) / d, tb = (hi - o) / d;
      if (ta > tb) { const q = ta; ta = tb; tb = q; }
      if (ta > t0) t0 = ta; if (tb < t1) t1 = tb;
      if (t0 > t1) { ok = false; break; }
    }
    if (ok && t0 < best) best = t0;
  }
  if (ay >= r && by < r) { const t = (ay - r) / (ay - by); if (t < best) best = t; }   // 바닥
  return best <= 1 ? best : -1;
}

// 두 선분 사이 최소 거리 (총알-총알, 총알-몸통)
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
