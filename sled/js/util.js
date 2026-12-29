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

const _c = new Map(), lin = hex => { let v = _c.get(hex); if (!v) { const c = new THREE.Color(hex); _c.set(hex, v = [c.r, c.g, c.b]); } return v; };
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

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

/* 미리 조각해 감축해 둔 모델(js/models.js) 풀기 */
const _mc = {}, b64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
function model(name, far) {
  const key = name + (far ? 1 : 0); if (_mc[key]) return _mc[key]; const [bb, p, q, idx] = MODELS[name][far ? 1 : 0] || MODELS[name][0], P = new Uint16Array(b64(p).buffer), Q = b64(q), I = new Uint16Array(b64(idx).buffer), n = P.length / 3, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), rm = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { pos[i * 3 + k] = bb[k] + P[i * 3 + k] / 65535 * (bb[k + 3] - bb[k]); nor[i * 3 + k] = Q[i * 10 + k] / 127.5 - 1; const c = Q[i * 10 + 3 + k] / 255; col[i * 3 + k] = c * c; } rm[i * 4] = Q[i * 10 + 6] / 255; rm[i * 4 + 1] = Q[i * 10 + 7] / 255; rm[i * 4 + 2] = Q[i * 10 + 8] / 255 * 6; rm[i * 4 + 3] = Q[i * 10 + 9] / 255; }
  const g = new THREE.BufferGeometry(); for (const [k, a, c] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['rm', rm, 4]]) g.setAttribute(k, new THREE.BufferAttribute(a, c)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); return _mc[key] = g;
}
/* 같은 모델을 다른 색으로. swap: [[원래 색, 새 색], ...] (구석 음영으로 어두워진 만큼은 유지) */
function recolor(g, swap) {
  const o = g.clone(), c = o.attributes.color.array, S = swap.map(([a, b]) => { a = lin(a); return [a, hypot(...a), lin(b)]; });
  for (let i = 0; i < c.length; i += 3) { const l = hypot(c[i], c[i + 1], c[i + 2]); if (l < .002) continue; for (const [a, al, b] of S) if ((c[i] * a[0] + c[i + 1] * a[1] + c[i + 2] * a[2]) / (l * al) > .992) { const k = l / al; c[i] = b[0] * k; c[i + 1] = b[1] * k; c[i + 2] = b[2] * k; break; } }
  return o;
}
