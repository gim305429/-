'use strict';
/* 공용 수학, 노이즈, 절차적 텍스처, SDF 조형 도구 */
const { PI, sin, cos, abs, min, max, floor, ceil, sqrt, exp, pow, hypot, sign, atan2 } = Math;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const damp = (a, b, k, dt) => lerp(a, b, 1 - exp(-k * dt));

const h2 = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967295; };
const h3 = (x, y, z) => h2(x + Math.imul(z | 0, 1013), y + Math.imul(z | 0, 7919));
const qn = f => f * f * f * (f * (f * 6 - 15) + 10);
const nz1 = (x, k) => { const X = floor(x), f = qn(x - X); return lerp(h2(X, k), h2(X + 1, k), f) * 2 - 1; };
const nz2 = (x, y) => { const X = floor(x), Y = floor(y), u = qn(x - X), v = qn(y - Y); return lerp(lerp(h2(X, Y), h2(X + 1, Y), u), lerp(h2(X, Y + 1), h2(X + 1, Y + 1), u), v) * 2 - 1; };
const nz3 = (x, y, z) => { const X = floor(x), Y = floor(y), Z = floor(z), u = qn(x - X), v = qn(y - Y), w = qn(z - Z); const L = k => lerp(lerp(h3(X, Y, k), h3(X + 1, Y, k), u), lerp(h3(X, Y + 1, k), h3(X + 1, Y + 1, k), u), v); return lerp(L(Z), L(Z + 1), w) * 2 - 1; };
/* 이음매 없는 타일 노이즈 (주기 per) */
const tn = (x, y, per, k) => { const X = floor(x), Y = floor(y), u = qn(x - X), v = qn(y - Y), a = ((X % per) + per) % per, b = ((Y % per) + per) % per, a1 = (a + 1) % per, b1 = (b + 1) % per, o = k * 977; return lerp(lerp(h2(a + o, b), h2(a1 + o, b), u), lerp(h2(a + o, b1), h2(a1 + o, b1), u), v) * 2 - 1; };

/* ---------- 텍스처 ---------- */
function dataTex(d, w, h, srgb) {
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
function noiseTex() {
  const n = 256, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++) {
    let v = 0, a = .5; for (let o = 0, p = [4, 8, 16, 5][c]; o < 5; o++, p *= 2, a *= .5) v += a * tn(x / n * p, y / n * p, p, c * 7 + o + 1);
    d[(y * n + x) * 4 + c] = clamp(v * .75 + .5, 0, 1) * 255;
  }
  return dataTex(d, n, n);
}
function normalTex(H, w, h, kx, ky) {
  const d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) { const yu = (y + 1) % h * w, yd = (y + h - 1) % h * w;
    for (let x = 0; x < w; x++) { const i = y * w + x, nx = (H[y * w + (x + w - 1) % w] - H[y * w + (x + 1) % w]) * kx, ny = (H[yd + x] - H[yu + x]) * ky, l = 1 / sqrt(nx * nx + ny * ny + 1);
      d[i * 4] = (nx * l * .5 + .5) * 255; d[i * 4 + 1] = (ny * l * .5 + .5) * 255; d[i * 4 + 2] = (l * .5 + .5) * 255; d[i * 4 + 3] = clamp(H[i] * 40 + 128, 0, 255); } }
  return dataTex(d, w, h);
}
function grainTex() {
  const n = 512, H = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0, a = 1; for (let o = 0, p = 6; o < 6; o++, p *= 2, a *= .52) v += a * tn(x / n * p, y / n * p, p, 40 + o); H[y * n + x] = v; }
  return normalTex(H, n, n, 2.6, 2.6);
}
/* 정설된 슬로프: 코듀로이 골 + 지나간 스키 자국. 가로 26m x 세로 80m */
function pisteTex() {
  const w = 1024, h = 2048, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }), R = rng(7);
  g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); g.lineCap = 'round';
  for (let k = 0; k < 15; k++) {
    const x0 = 90 + R() * (w - 180), A = 12 + R() * 70, n = 1 + floor(R() * 4), ph = R() * 6.3, gap = 6 + R() * 9, dep = 40 + R() * 60, f = (y, o) => x0 + o + sin(y / h * 2 * PI * n + ph) * A + sin(y / h * 2 * PI * (n + 2) + ph * 2) * A * .2;
    for (const [lw, col] of [[7, `rgba(168,168,168,.55)`], [3.4, `rgb(${128 - dep | 0},${128 - dep | 0},${128 - dep | 0})`]]) for (const o of [0, gap]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); for (let y = -20; y <= h + 20; y += 8) y < -10 ? g.moveTo(f(y, o), y) : g.lineTo(f(y, o), y); g.stroke(); }
  }
  const px = g.getImageData(0, 0, w, h).data, H = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const m = x / w * 26, lane = m / 5.2, li = floor(lane), lf = lane - li, wear = clamp(tn(x / w * 6, y / h * 18, 6, 1) * .9 + tn(x / w * 24, y / h * 72, 24, 2) * .5 + .75, 0, 1), sh = tn(li * 1.7, y / h * 40, 40, 5) * .02;
    const tr = (px[(y * w + x) * 4] - 128) / 128, cor = abs(sin((m + sh) * PI / .2)) * 1.7 * wear * (1 - min(1, abs(tr) * 2.4));
    H[y * w + x] = cor + tr * 4.2 + exp(-pow(min(lf, 1 - lf) * 5.2 / .09, 2)) * 2.6 * wear + tn(x / w * 160, y / h * 480, 160, 6) * .32;
  }
  return normalTex(H, w, h, .2, .13);
}
function puffTex() {
  const n = 128, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = x / n * 2 - 1, Y = y / n * 2 - 1, r = hypot(X, Y); let v = 0, a = .5; for (let o = 0, p = 3; o < 5; o++, p *= 2, a *= .55) v += a * nz2(x / n * p + 9, y / n * p + 4); const al = clamp((1 - r) * 1.5 + v * .75 - .28, 0, 1) * sst(1, .7, r); const i = (y * n + x) * 4; d[i] = d[i + 1] = d[i + 2] = clamp(.82 + v * .35, 0, 1) * 255; d[i + 3] = al * 255; }
  const t = dataTex(d, n, n); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

/* ---------- SDF 기본형 ---------- */
const sph = (x, y, z, a, b, c, r) => hypot(x - a, y - b, z - c) - r;
const ell = (x, y, z, a, b, c, p, q, r) => { x -= a; y -= b; z -= c; const k0 = hypot(x / p, y / q, z / r), k1 = hypot(x / (p * p), y / (q * q), z / (r * r)); return k1 < 1e-6 ? -min(p, q, r) : k0 * (k0 - 1) / k1; };
const cap = (x, y, z, A, B, ra, rb) => { const bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], px = x - A[0], py = y - A[1], pz = z - A[2], t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1); cap.t = t; return hypot(px - bx * t, py - by * t, pz - bz * t) - lerp(ra, rb === undefined ? ra : rb, t); };
const rbx = (x, y, z, a, b, c, p, q, r, k) => { const X = abs(x - a) - p + k, Y = abs(y - b) - q + k, Z = abs(z - c) - r + k; return hypot(max(X, 0), max(Y, 0), max(Z, 0)) + min(max(X, Y, Z), 0) - k; };
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; };
const smax = (a, b, k) => -smin(-a, -b, k);

const _c = new Map(), lin = hex => { let v = _c.get(hex); if (!v) { const c = new THREE.Color(hex); _c.set(hex, v = [c.r, c.g, c.b]); } return v; };
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/* SDF -> 부드러운 메시(surface nets) + 구석 음영(AO)을 정점색에 굽기
   mat(x,y,z) => [색(linear rgb), 거칠기, 금속, 발광, 눈쌓임] */
function sdfGeo(f, bb, cell, mat, ao = 1, q = 1) {                // q>1: 먼 거리와 그림자용 저밀도 메시
  const fine = cell; cell *= q;
  const [x0, y0, z0, x1, y1, z1] = bb, nx = ceil((x1 - x0) / cell) + 1, ny = ceil((y1 - y0) / cell) + 1, nz = ceil((z1 - z0) / cell) + 1, nxy = nx * ny, g = new Float32Array(nxy * nz), B = 6, R = B * cell * 1.5;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const d = f(x0 + (i + B / 2) * cell, y0 + (j + B / 2) * cell, z0 + (k + B / 2) * cell), far = abs(d) > R;
    for (let c = k; c < min(k + B, nz); c++) for (let b = j; b < min(j + B, ny); b++) for (let a = i; a < min(i + B, nx); a++) g[a + b * nx + c * nxy] = far ? d : f(x0 + a * cell, y0 + b * cell, z0 + c * cell);
  }
  const id = new Int32Array(nxy * nz).fill(-1), P = [], I = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = i + j * nx + k * nxy; let m = 0;
    for (let q = 0; q < 8; q++) { v[q] = g[o + (q & 1) + (q >> 1 & 1) * nx + (q >> 2) * nxy]; if (v[q] < 0) m++; }
    if (m === 0 || m === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); sx += lerp(a & 1, b & 1, t); sy += lerp(a >> 1 & 1, b >> 1 & 1, t); sz += lerp(a >> 2, b >> 2, t); n++; }
    id[o] = P.length / 3; P.push(x0 + (i + sx / n) * cell, y0 + (j + sy / n) * cell, z0 + (k + sz / n) * cell);
  }
  const quad = (a, b, c, d, fl) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; fl ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = i + j * nx + k * nxy, s = g[o] < 0;
    if (s !== g[o + 1] < 0) quad(id[o - nx - nxy], id[o - nxy], id[o], id[o - nx], s);
    if (s !== g[o + nx] < 0) quad(id[o - nxy - 1], id[o - 1], id[o], id[o - nxy], s);
    if (s !== g[o + nxy] < 0) quad(id[o - 1 - nx], id[o - nx], id[o], id[o - 1], s);
  }
  const n = P.length / 3, N = new Float32Array(n * 3), C = new Float32Array(n * 3), M = new Float32Array(n * 4), e = fine * .6;
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; let a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e); const l = 1 / (hypot(a, b, c) || 1); a *= l; b *= l; c *= l;
    N[i * 3] = a; N[i * 3 + 1] = b; N[i * 3 + 2] = c;
    let w = 1; for (const h of [2.2, 5, 11]) w *= lerp(1, clamp(f(x + a * h * fine, y + b * h * fine, z + c * h * fine) / (h * fine) + .12, 0, 1), .5 * ao);
    const m = mat(x, y, z); C[i * 3] = m[0][0] * w; C[i * 3 + 1] = m[0][1] * w; C[i * 3 + 2] = m[0][2] * w; M[i * 4] = m[1]; M[i * 4 + 1] = m[2] || 0; M[i * 4 + 2] = m[3] || 0; M[i * 4 + 3] = m[4] === undefined ? .5 : m[4];
  }
  const G = new THREE.BufferGeometry();
  G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); G.setAttribute('normal', new THREE.BufferAttribute(N, 3)); G.setAttribute('color', new THREE.BufferAttribute(C, 3)); G.setAttribute('rm', new THREE.BufferAttribute(M, 4)); G.setIndex(I);
  return G;
}

/* 여러 부품을 정점색/재질 속성을 가진 한 덩어리로 합치기 */
const part = (geo, o = {}) => ({ geo, ...o });
function merge(parts) {
  let nv = 0, ni = 0; for (const p of parts) { nv += p.geo.attributes.position.count; ni += p.geo.index ? p.geo.index.count : p.geo.attributes.position.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), M = new Float32Array(nv * 4), I = new Uint32Array(ni), v = new THREE.Vector3(), m4 = new THREE.Matrix4(), nm = new THREE.Matrix3(); let a = 0, b = 0;
  for (const p of parts) {
    const g = p.geo, pos = g.attributes.position, nor = g.attributes.normal, r = p.r || [0, 0, 0], s = p.s === undefined ? [1, 1, 1] : p.s.length ? p.s : [p.s, p.s, p.s];
    m4.compose(new THREE.Vector3(...(p.p || [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)); if (p.m) m4.premultiply(p.m); nm.getNormalMatrix(m4);
    const flip = m4.determinant() < 0, col = p.c === undefined ? null : lin(p.c);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m4).toArray(P, (a + i) * 3); v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize().toArray(N, (a + i) * 3);
      if (g.attributes.rm && !col) { for (let k = 0; k < 3; k++) C[(a + i) * 3 + k] = g.attributes.color.array[i * 3 + k]; for (let k = 0; k < 4; k++) M[(a + i) * 4 + k] = g.attributes.rm.array[i * 4 + k]; }
      else { C.set(col || [1, 1, 1], (a + i) * 3); M.set([p.ro === undefined ? .6 : p.ro, p.me || 0, p.em || 0, p.sn === undefined ? .6 : p.sn], (a + i) * 4); }
    }
    const n = g.index ? g.index.count : pos.count; for (let i = 0; i < n; i++) { const q = flip ? i - i % 3 + 2 - i % 3 : i; I[b + i] = a + (g.index ? g.index.array[q] : q); }
    a += pos.count; b += n;
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(N, 3)); G.setAttribute('color', new THREE.BufferAttribute(C, 3)); G.setAttribute('rm', new THREE.BufferAttribute(M, 4)); G.setIndex(new THREE.BufferAttribute(I, 1)); G.computeBoundingSphere(); return G;
}
const boxG = (x, y, z) => new THREE.BoxGeometry(x, y, z), cylG = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n), sphG = (r, n = 20) => new THREE.SphereGeometry(r, n, ceil(n * .7)), torG = (r, t, a = PI * 2, n = 32) => new THREE.TorusGeometry(r, t, 10, n, a), latG = (pts, n = 40) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n);
const tubG = (pts, r, n = 32, k = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), n, r, k);
function extG(pts, depth, bevel = .01) { const s = pts instanceof THREE.Shape ? pts : new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))); return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 24 }); }
