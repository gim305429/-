'use strict';
/* 모델 원본 조각. 게임에는 직접 쓰이지 않고, tools/build.mjs가 이 모양을 감축해서 js/models.js를 만든다 */

/* ---------- SDF 기본형 ---------- */
const sph = (x, y, z, a, b, c, r) => hypot(x - a, y - b, z - c) - r;
const ell = (x, y, z, a, b, c, p, q, r) => { x -= a; y -= b; z -= c; const k0 = hypot(x / p, y / q, z / r), k1 = hypot(x / (p * p), y / (q * q), z / (r * r)); return k1 < 1e-6 ? -min(p, q, r) : k0 * (k0 - 1) / k1; };
const cap = (x, y, z, A, B, ra, rb) => { const bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], px = x - A[0], py = y - A[1], pz = z - A[2], t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1); cap.t = t; return hypot(px - bx * t, py - by * t, pz - bz * t) - lerp(ra, rb === undefined ? ra : rb, t); };
const rbx = (x, y, z, a, b, c, p, q, r, k) => { const X = abs(x - a) - p + k, Y = abs(y - b) - q + k, Z = abs(z - c) - r + k; return hypot(max(X, 0), max(Y, 0), max(Z, 0)) + min(max(X, Y, Z), 0) - k; };
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; };
const smax = (a, b, k) => -smin(-a, -b, k);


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


const HX = PI / 2;

const eyes = (x, y, z, r, dz) => [-1, 1].flatMap(d => [part(sphG(r, 18), { p: [d * x, y, z], c: '#0a0a0c', ro: .08, sn: 0 }), part(sphG(r * .32, 10), { p: [d * x - r * .25, y + r * .38, z + r * .8 + dz], c: '#ffffff', ro: .1, em: .4, sn: 0 })]);

function sledGeo() {
  const w1 = '#b9763a', w2 = '#a9652c', P = [], st = '#c9d2da';
  for (const d of [-1, 1]) {
    P.push(part(tubG([[d * .23, .035, .62], [d * .23, .03, .2], [d * .23, .03, -.35], [d * .23, .05, -.62], [d * .225, .15, -.82], [d * .21, .28, -.86], [d * .2, .33, -.78]], .024, 40, 8), { s: [1, 1, 1], c: w2, ro: .5, sn: .25 }));
    P.push(part(tubG([[d * .23, .012, .6], [d * .23, .008, .2], [d * .23, .008, -.35], [d * .23, .028, -.63], [d * .225, .13, -.85]], .014, 30, 6), { c: st, ro: .25, me: 1, sn: 0 }));
    for (const z of [.45, .02, -.42]) P.push(part(boxG(.035, .22, .05), { p: [d * .225, .14, z], r: [0, 0, d * -.06], c: w2, ro: .55, sn: .2 }));
  }
  for (const z of [.45, .02, -.42]) P.push(part(boxG(.46, .035, .05), { p: [0, .235, z], c: w2, ro: .55, sn: .2 }));
  P.push(part(cylG(.017, .017, .44, 10), { p: [0, .32, -.8], r: [0, 0, HX], c: w1, ro: .5, sn: .2 }));
  const slat = extG([[-.038, -.62], [.038, -.62], [.038, .62], [-.038, .62]], .016, .007);
  for (let i = -2; i <= 2; i++) P.push(part(slat, { p: [i * .097, .256, 0], r: [-HX, 0, 0], c: i % 2 ? w2 : w1, ro: .45, sn: .06 }));
  return merge(P);
}

function riderGeo(q = 1) {
  const puff = (t, n) => .017 * sqrt(abs(sin(t * n * PI)));
  const jacket = (x, y, z) => {
    let a = cap(x, y, z, [0, .43, .2], [0, .86, .13], .185, .165); a -= puff(cap.t, 5); a = max(a, .33 - y);
    a = smin(a, ell(x, y, z, 0, .84, .14, .225, .11, .145), .08);
    for (const d of [-1, 1]) { let u = cap(x, y, z, [d * .2, .87, .13], [d * .315, .66, -.03], .082, .072); u -= puff(cap.t, 3) * .8; let l = cap(x, y, z, [d * .315, .66, -.03], [d * .2, .565, -.33], .073, .055); l -= puff(cap.t, 3.5) * .75; a = smin(a, smin(u, l, .03), .045); }
    a = smin(a, ell(x, y, z, 0, .985, .235, .15, .065, .09), .04);              // 뒤로 젖힌 모자
    return smin(a, sph(x, y, z, 0, .97, .11, .085), .03) - nz3(x * 14, y * 14, z * 14) * .004;
  };
  const J = sdfGeo(jacket, [-.46, .26, -.48, .46, 1.12, .46], .0155, (x, y, z) => [y < .4 && z > -.1 ? lin('#12161c') : y > .775 && z > -.2 && abs(x) < .4 ? lin('#e09a1c') : lin('#c2341b'), .5, 0, 0, 0], 1, q);
  const low = (x, y, z) => {
    let a = ell(x, y, z, 0, .4, .2, .2, .13, .19);
    for (const d of [-1, 1]) {
      const wr = sin(y * 70 + x * 20) * .004; let t = cap(x, y, z, [d * .1, .41, .12], [d * .165, .585, -.25], .105, .083) - wr; t = smin(t, cap(x, y, z, [d * .165, .585, -.25], [d * .15, .4, -.56], .082, .07) - wr, .03); a = smin(a, t, .04);
      let b = smin(cap(x, y, z, [d * .15, .43, -.53], [d * .15, .35, -.62], .078, .07), cap(x, y, z, [d * .15, .345, -.6], [d * .155, .475, -.72], .062, .05), .04); a = min(a, b);
    } return a;
  };
  const L = sdfGeo(low, [-.36, .2, -.86, .36, .74, .44], .0155, (x, y, z) => abs(x) > .13 && y > .5 && z < -.29 && y - .585 < (z + .25) * -.3 && z < -.3 && hypot(abs(x) - .2, y - .56, z + .36) < .085 ? [lin('#16181d'), .6, 0, 0, .1] : z < -.5 && y - .4 < (z + .56) * -1.2 + .06 ? [y < .335 - (z + .6) * .9 ? lin('#1b1410') : lin('#6b3f1f'), .55, 0, 0, .08] : [lin('#1c2a3f'), .75, 0, 0, 0], .9, q);
  const hx = (x, y, z) => { const a = atan2(x, z - .1); return ell(x, y, z, 0, 1.175, .1, .128, .135, .138) - (y < 1.155 ? .012 : 0) - .0045 * abs(sin(a * 17)) - .002 * sin(y * 210); };
  const face = (x, y, z) => { let f = ell(x, y, z, 0, 1.115, .075, .104, .135, .118); f = smin(f, ell(x, y, z, 0, 1.09, -.045, .02, .024, .026), .02); return f; };
  const hat = (x, y, z) => smax(hx(x, y, z), 1.105 + (z - .1) * -.12 - y, .02);
  const gog = (x, y, z) => max(abs(ell(x, y, z, 0, 1.135, .085, .124, .3, .134)) - .009, abs(y - 1.145) - (z < 0 ? .04 : .016));
  const H = sdfGeo((x, y, z) => min(face(x, y, z), hat(x, y, z), gog(x, y, z)), [-.18, .95, -.1, .18, 1.34, .28], .0088, (x, y, z) => { const h = hat(x, y, z), g = gog(x, y, z), f = face(x, y, z); if (g < h && g < f || g < .002) return z < -.01 ? [lin('#e8701a'), .08, .9, 0, 0] : [lin('#111418'), .6, 0, 0, .1]; if (h < f) return [y < 1.165 ? lin('#f3efe4') : (y - 1.2) % .05 < .024 && y > 1.2 ? lin('#f3efe4') : lin('#173a5e'), .95, 0, 0, .03]; return [lin(abs(x) > .05 && z < 0 ? '#e09a80' : '#e9b698'), .5, 0, 0, 0]; }, .9, q);
  const pom = sdfGeo((x, y, z) => sph(x, y, z, 0, 1.345, .115, .052) - nz3(x * 90, y * 90, z * 90) * .012, [-.09, 1.26, .02, .09, 1.44, .21], .0085, () => [lin('#f3efe4'), 1, 0, 0, .2], 1, q);
  const sc = sdfGeo((x, y, z) => { const a = atan2(x, z - .11); return hypot(hypot(x * .95, z - .11) - .098, (y - 1.0 - .02 * cos(a)) * .8) - .042 - .006 * sin(a * 9 + y * 60); }, [-.19, .9, -.08, .19, 1.09, .3], .0105, (x, y) => [lin('#2f8f6b'), .95, 0, 0, 0], 1, q);
  /* 장갑은 윗몸에 붙인다. 발차기할 때 다리만 바꿔 끼우기 위해서다 */
  const glove = sdfGeo((x, y, z) => smin(ell(abs(x), y, z, .2, .56, -.36, .05, .045, .06), cap(abs(x), y, z, [.17, .575, -.36], [.15, .59, -.33], .02), .02), [-.3, .48, -.46, .3, .66, -.26], .0155, () => [lin('#16181d'), .6, 0, 0, .1], 1, q);
  /* 양옆으로 뻗은 다리: 발바닥이 바깥을 본다 */
  const kick = (x, y, z) => { const X = abs(x), wr = sin(X * 70) * .004; let a = ell(x, y, z, 0, .4, .2, .2, .13, .19); let t = cap(X, y, z, [.1, .41, .14], [.46, .5, -.02], .105, .084) - wr; t = smin(t, cap(X, y, z, [.46, .5, -.02], [.86, .44, -.1], .083, .068) - wr, .03); a = smin(a, t, .05); let b = smin(cap(X, y, z, [.84, .44, -.1], [.95, .40, -.11], .078, .072), cap(X, y, z, [.965, .37, -.11], [.985, .56, -.15], .062, .052), .04); return min(a, b); };
  const K = sdfGeo(kick, [-1.1, .2, -.28, 1.1, .72, .44], .0165, (x, y, z) => abs(x) > .80 ? [abs(x) > 1.0 ? lin('#1b1410') : lin('#6b3f1f'), .55, 0, 0, .08] : [lin('#1c2a3f'), .75, 0, 0, 0], .9);
  return { up: merge([part(J), part(H), part(pom), part(sc), part(glove)]), low: merge([part(L)]), kick: merge([part(K)]) };
}

function fishGeo(q = 1) {                                          // 초대형 붕어빵
  const prof = (x, y) => hypot(x / 1.0, y / .6), scale = (x, y) => { const c = .2, r = floor(x / (c * .72)); let m = 0; for (let k = 0; k < 2; k++) { const R = r + k, X = x - R * c * .72, Y = ((y / c + (R & 1) * .5) % 1 + 1) % 1 - .5, d = hypot(X / c * 1.05, Y); if (X >= 0) m = max(m, d < .56 ? sst(.56, .4, d) * (.55 + X / c * .5) : 0); } return m; };
  const f = (x, y, z) => {
    const az = abs(z); let a = ell(x, y, z, 0, 0, 0, 1.0, .6, .34);
    if (az < .5) { const w = sst(.62, .35, x) * sst(-.8, -.55, x) * sst(.98, .8, prof(x, y)); a -= w * scale(x, y) * .035; a += .03 * exp(-pow((hypot(x - .98, y) - .46) / .022, 2)) * sst(.55, .45, abs(y)); }
    let fl = max((prof(x, y) - 1.07) * .6, az - .05);
    const tx = -x - .82, tail = smax(smax(abs(y) - .16 - tx * .8, -tx - .12, .05), tx - .5 + .16 * exp(-y * y * 40), .04); fl = min(fl, max(tail, az - .07 - .022 * sin(atan2(y, tx + .45) * 26)));
    fl = min(fl, max(ell(x, y, z, -.05, .62, 0, .5, .2, .3), az - .055 - .018 * sin(x * 34 + y * 14)), max(ell(x, y, z, .1, -.6, 0, .3, .18, .3), az - .055 - .018 * sin(x * 34 - y * 14)));
    a = smin(a, fl, .06); a = smin(a, sph(x, y, az, .64, .17, .225, .085), .012); a = smax(a, -(hypot(hypot(x - .64, y - .17) - .125, az - .25) - .022), .01);
    a = smin(a, ell(x, y, az, .12, -.02, .3, .24, .1, .06), .03); return smax(a, -ell(x, y, z, 1.03, -.04, 0, .16, .035, .3), .02);
  };
  const base = lin('#c98a42'), dk = lin('#7c3f14'), lt = lin('#e6b56a');
  return sdfGeo(f, [-1.5, -.86, -.44, 1.12, .9, .44], .026, (x, y, z) => { const n = nz3(x * 3, y * 3, z * 3) * .5 + nz3(x * 9, y * 9, z * 9) * .3, h = clamp(abs(z) / .34, 0, 1); let c = mixc(base, dk, clamp(h * .95 - .22 + n * .5, 0, .92)); c = mixc(c, lt, sst(.22, .05, abs(z)) * .75); if (hypot(x - .64, y - .17) < .082) c = lin('#3a1a0a'); if (x > .9 && hypot(x - 1, (y + .04) * 1.6) < .13) c = lin('#2b0d0b'); return [c, .55, 0, 0, .16]; }, 1.1, q);
}

function duckGeo(q = 1) {                                          // 거대 고무 오리
  const bk = (x, y, z) => smin(ell(x, y, z, 0, 1.5, .93, .23, .055, .25), ell(x, y, z, 0, 1.4, .88, .19, .045, .2), .03), f0 = (x, y, z) => { let a = ell(x, y, z, 0, .62, -.05, .82, .62, 1.02); a = smin(a, ell(x, y, z, 0, 1.0, -.95, .3, .3, .34), .4); a = smin(a, sph(x, y, z, 0, 1.52, .38, .52), .2); a = smin(a, ell(abs(x), y, z, .74, .72, -.12, .15, .3, .5), .07); return smax(a, -y, .12); };
  return merge([...eyes(.235, 1.68, .785, .092, .01), part(sdfGeo((x, y, z) => smin(f0(x, y, z), bk(x, y, z), .025), [-1.05, -.08, -1.4, 1.05, 2.15, 1.32], .042, (x, y, z) => { if (bk(x, y, z) < f0(x, y, z)) return [lin('#ee6a12'), .24, 0, 0, .1];  return [lin('#f7b90a'), .2, 0, .02, y > 1.2 ? .05 : .2]; }, 1, q))]);
}

function penguinGeo(q = 1) {
  const f = (x, y, z) => { let a = ell(x, y, z, 0, .47, 0, .25, .44, .235); a = smin(a, sph(x, y, z, 0, .98, .02, .165), .16); a = smin(a, cap(abs(x), y, z, [.2, .74, 0], [.34, .36, -.03], .055, .03), .05); a = smin(a, ell(x, y, z, 0, .1, -.2, .09, .05, .16), .06); a = min(a, ell(abs(x), y, z, .1, .025, .08, .085, .035, .15)); return smin(a, cap(x, y, z, [0, .97, .14], [0, .95, .31], .035, .008), .02); };
  const G = sdfGeo(f, [-.42, -.03, -.42, .42, 1.18, .36], .021, (x, y, z) => { if (y < .07 && abs(x) < .2) return [lin('#e8861c'), .6, 0, 0, .1]; if (z > .165 && y > .92 && y < 1.01 && abs(x) < .05) return [lin('#ef8a1a'), .4, 0, 0, 0]; if (z > -.02 && hypot(abs(x) - .13, (y - .93) * .8, z - .06) < .075) return [lin('#f4b323'), .7, 0, 0, 0]; if (z > .03 && hypot(x / .195, (y - .44) / .37) < 1 && abs(x) < .21) return [lin('#f4f3ec'), .7, 0, 0, 0]; return [lin('#171b22'), .42, 0, 0, .06]; }, 1, q);
  const scf = sdfGeo((x, y, z) => min(hypot(hypot(x, z - .01) - .165, y - .83) - .045 - .007 * sin(atan2(x, z) * 10), rbx(x, y, z, .1, .68, .225, .045, .14, .018, .01)), [-.24, .5, -.23, .24, .9, .27], .017, (x, y) => [lin(floor(y * 26) % 2 && y < .76 ? '#f7f2e8' : '#d8261e'), .95, 0, 0, .1], 1, q);
  const E = eyes(.088, 1.025, .143, .023, 0); return [merge([part(G), ...E]), merge([part(G), part(scf), ...E])];
}

function pianoGeo(lo) {                                         // 반쯤 파묻힌 그랜드 피아노
  const S = new THREE.Shape(); S.moveTo(-.75, 0); S.lineTo(.75, 0); S.lineTo(.75, .62); S.bezierCurveTo(.75, 1.15, .28, 1.05, .2, 1.5); S.bezierCurveTo(.14, 1.95, -.3, 2.1, -.55, 1.98); S.quadraticCurveTo(-.75, 1.88, -.75, 1.6); S.closePath();
  const hole = new THREE.Path(); hole.moveTo(-.69, .36); hole.lineTo(-.69, 1.58); hole.quadraticCurveTo(-.69, 1.82, -.52, 1.91); hole.bezierCurveTo(-.3, 2.01, .08, 1.9, .14, 1.48); hole.bezierCurveTo(.22, .98, .69, 1.12, .69, .6); hole.lineTo(.69, .36); hole.closePath();
  const extG = (q, d, bv = .01) => new THREE.ExtrudeGeometry(q instanceof THREE.Shape ? q : new THREE.Shape(q.map(k => new THREE.Vector2(k[0], k[1]))), { depth: d, bevelEnabled: bv > .009 && !lo, bevelSize: bv, bevelThickness: bv, bevelSegments: 1, curveSegments: lo ? 3 : 7 });
  const rim = S.clone(); rim.holes.push(hole); const blk = '#07080a', gold = '#d9a441', P = [], up = { r: [-HX, 0, 0] };
  P.push(part(extG(rim, .34, .012), { ...up, p: [0, .62, 0], c: blk, ro: .09, sn: .35 }), part(extG(S, .03, 0), { ...up, p: [0, .6, 0], c: blk, ro: .2, sn: 0 }));
  const inn = new THREE.Shape(hole.getPoints(lo ? 3 : 7)); P.push(part(extG(inn, .02, 0), { ...up, p: [0, .76, 0], c: gold, ro: .3, me: 1, sn: .1 }));
  if (!lo) for (let i = 0; i < 13; i++) { const x = -.63 + i * .1, L = lerp(1.45, .3, pow(i / 12, .75)); P.push(part(new THREE.PlaneGeometry(.012, L), { p: [x, .83, -.42 - L / 2], r: [-HX, 0, 0], c: '#e8e2cf', ro: .25, me: 1, sn: 0 })); }
  const lid = extG(S, .022, .006); P.push(part(lid, { m: new THREE.Matrix4().makeTranslation(-.76, .985, 0).multiply(new THREE.Matrix4().makeRotationZ(.72)).multiply(new THREE.Matrix4().makeTranslation(.76, 0, 0)), ...up, c: blk, ro: .07, sn: .5 }));
  P.push(part(cylG(.012, .012, .95, 4), { p: [.36, 1.3, -.7], r: [0, 0, -.32], c: gold, ro: .3, me: 1, sn: 0 }));
  P.push(part(boxG(1.5, .1, .3), { p: [0, .69, .13], c: blk, ro: .1, sn: .1 }), part(boxG(.09, .16, .32), { p: [-.705, .79, .13], c: blk, ro: .1, sn: .3 }), part(boxG(.09, .16, .32), { p: [.705, .79, .13], c: blk, ro: .1, sn: .3 }));
  const wk = boxG(lo ? 1.3 : .0236, .02, .15); for (let i = 0; i < (lo ? 1 : 50); i++) P.push(part(wk, { p: [lo ? 0 : -.64 + i * .0261, .755 - (i === 17 || i === 21 ? .008 : 0), .18], c: '#f4f1e6', ro: .2, sn: 0 }));
  for (let i = 0; i < 49; i++) if ([0, 1, 3, 4, 5].includes(i % 7) && !(lo && i % 7 % 3)) P.push(part(boxG(.013, .02, .095), { p: [-.627 + i * .0261, .776, .145], c: '#0a0a0c', ro: .2, sn: 0 }));
  P.push(part(extG([[-.42, 0], [.42, 0], [.36, .26], [-.36, .26]], .02, .004), { p: [0, .96, -.1], r: [-.32, 0, 0], c: blk, ro: .1, sn: .1 }), part(extG([[-.13, 0], [.13, 0], [.13, .19], [-.13, .19]], .004, 0), { p: [-.15, .985, -.083], r: [-.32, 0, 0], c: '#fbf8ee', ro: .8, sn: 0 }), part(extG([[-.13, 0], [.13, 0], [.13, .19], [-.13, .19]], .004, 0), { p: [.12, .985, -.083], r: [-.32, .04, .03], c: '#fbf8ee', ro: .8, sn: 0 }));
  const leg = latG([[0, 0], [.05, 0], [.055, .03], [.035, .07], [.05, .2], [.075, .42], [.06, .5], [.085, .54], [.085, .62], [0, .62]], lo ? 5 : 10); for (const [x, z] of [[-.6, -.02], [.6, -.02], [-.33, -1.6]]) P.push(part(leg, { p: [x, 0, z], c: blk, ro: .1, sn: .2 }));
  P.push(part(boxG(.76, .1, .34), { p: [.1, .47, .78], r: [0, .2, 0], c: '#3c0f12', ro: .5, sn: .7 })); for (const [x, z] of [[-.3, .7], [.4, .56], [-.2, 1.0], [.48, .86]]) P.push(part(cylG(.028, .02, .46, 5), { p: [x, .22, z], c: blk, ro: .15, sn: 0 }));
  return merge(P);
}

function tubGeo(q = 1) {                                           // 목욕 중인 눈사람
  const P = [], gold = { c: '#d6a24a', ro: .22, me: 1, sn: .1 };
  P.push(part(latG([[0, .16], [.3, .16], [.42, .22], [.5, .4], [.545, .66], [.585, .735], [.62, .75], [.635, .73], [.625, .7], [.6, .69]].concat([]), 48), { s: [1.62, 1, 1], c: '#f3f3ee', ro: .12, sn: .15 }), part(latG([[.6, .748], [.56, .72], [.52, .6], [.5, .5]], 48), { s: [1.62, 1, 1], c: '#f3f3ee', ro: .12, sn: 0 }));
  for (const x of [-1, 1]) for (const z of [-1, 1]) P.push(part(tubG([[x * .5, .3, z * .28], [x * .64, .2, z * .36], [x * .62, .08, z * .37], [x * .68, .02, z * .4]], .04, 14, 8), gold), part(sphG(.055, 12), { p: [x * .68, .035, z * .4], ...gold }));
  P.push(part(tubG([[-.98, .1, 0], [-1.04, .6, 0], [-1.05, 1.5, 0], [-1.0, 2.02, 0], [-.72, 2.2, 0], [-.42, 2.1, 0]], .026, 50, 10), gold), part(latG([[0, .1], [.03, .1], [.05, .03], [.17, 0], [.17, -.02], [0, -.025]], 28), { p: [-.4, 2.08, 0], r: [0, 0, .35], ...gold }), part(torG(.06, .014), { p: [-1.05, .95, .06], ...gold }), part(torG(.06, .014), { p: [-1.05, .95, -.06], ...gold }));
  const R = rng(3), bs = []; for (let i = 0; i < 46; i++) { const a = R() * 6.28, r = sqrt(R()) * .92; bs.push([cos(a) * r * .86, .69 + R() * .07, sin(a) * r * .5, .07 + R() * .085]); } bs.push([.5, .82, .1, .15], [.62, .8, -.12, .13], [-.05, .84, .33, .12]);
  P.push(part(sdfGeo((x, y, z) => { let d = max(hypot(x / .9, z / .52) - 1, abs(y - .66) - .04) * .5; for (const b of bs) d = smin(d, sph(x, y, z, ...b), .03); return d; }, [-.98, .56, -.62, .98, 1.02, .62], .03, () => [lin('#fdfeff'), .35, 0, .02, 0], .7, q)));
  const snow = lin('#eef3f9'), coal = [lin('#101113'), .7, 0, 0, 0];
  P.push(part(sdfGeo((x, y, z) => { let d = smin(sph(x, y, z, .1, .85, -.05, .4), sph(x, y, z, .1, 1.37, -.05, .285), .05) - nz3(x * 5, y * 5, z * 5) * .022 - nz3(x * 16, y * 16, z * 16) * .007; for (const k of [-1, 1]) d = min(d, sph(x, y, z, .1 + k * .1, 1.44, .215, .034)); for (let i = 0; i < 5; i++) { const a = (i - 2) * .36; d = min(d, sph(x, y, z, .1 + sin(a) * .17, 1.35 - cos(a) * .1, .222 - abs(a) * .03, .02)); } for (let i = 0; i < 2; i++) d = min(d, sph(x, y, z, .1, 1.02 - i * .14, .335 + i * .015, .03)); return d; }, [-.4, .42, -.52, .6, 1.72, .42], .021, (x, y, z) => z > .19 && (hypot(abs(x - .1) - .1, y - 1.44) < .042 || z > .2 && y > 1.2 && y < 1.33 && abs(hypot(x - .1, (y - 1.35) * 1.7) - .172) < .028 || y < 1.09 && y > .84 && hypot(x - .1, min(abs(y - 1.02), abs(y - .88))) < .036) ? coal : [snow, .85, 0, 0, 0], .8, q)));
  P.push(part(new THREE.ConeGeometry(.043, .34, 12), { p: [.1, 1.385, .37], r: [HX + .08, 0, 0], c: '#ec6c12', ro: .6, sn: .1 }));
  P.push(part(sdfGeo((x, y, z) => { const a = atan2(x - .1, z + .06); let d = abs(ell(x, y, z, .1, 1.5, -.07, .305, .25, .3)) - .014; d = max(d, 1.535 - y + (z + .05) * .22); return smin(d, hypot(hypot(x - .1, z + .06) - .3, y - 1.545 - z * .22 - .012 * sin(a * 16)) - .03, .03); }, [-.28, 1.38, -.44, .48, 1.82, .32], .0185, (x, y, z) => { const a = atan2(x - .1, z + .06) * 2.2, v = (y - 1.5) * 7; return [(floor(a + 9) + floor(v)) % 2 === 0 && hypot(((a + 9) % 1) - .5, (v % 1) - .5) < .34 ? lin('#fff6df') : lin('#ff5f86'), .3, 0, .02, 0]; }, .7, min(q, 1.4))));
  for (const d of [-1, 1]) { const T = { c: '#4a3222', ro: .85, sn: .5 }; P.push(part(tubG([[.1 + d * .3, 1.02, 0], [.1 + d * .52, 1.0, .3], [.1 + d * .62, .8, .56], [.1 + d * .6, .74, .7]], .02, 16, 6), T), part(tubG([[.1 + d * .6, .78, .62], [.1 + d * .7, .74, .72]], .012, 5, 5), T), part(tubG([[.1 + d * .6, .78, .62], [.1 + d * .5, .72, .74]], .012, 5, 5), T)); }
  const mini = duckGeo(2 * q); P.push(part(mini, { p: [-.55, .74, .12], r: [0, .5, 0], s: .13 })); return merge(P);
}

function ballGeo(q = 1) {                                          // 온갖 것을 삼킨 눈덩이
  const f = (x, y, z) => { const l = 1 / (hypot(x, y, z) || 1), a = x * l, b = y * l, c = z * l; return hypot(x, y, z) - 1.6 - nz3(a * 3, b * 3, c * 3) * .14 - nz3(a * 9, b * 9, c * 9) * .05 - nz3(a * 24, b * 24, c * 24) * .018; };
  const P = [part(sdfGeo(f, [-1.9, -1.9, -1.9, 1.9, 1.9, 1.9], .07, () => [lin('#e9f0f8'), .85, 0, 0, 0], .9, q))], out = (a, b, r = 1.5) => new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeRotationX(b)).multiply(new THREE.Matrix4().makeTranslation(0, r, 0));
  const ski = extG([[-.05, -.9], [.05, -.9], [.055, .7], [.03, .92], [-.03, .92], [-.055, .7]], .015, .004);
  P.push(part(ski, { m: out(.4, .9, 1.75), r: [.1, 0, .2], c: '#e9322a', ro: .25, sn: .2 }), part(ski, { m: out(.75, 1.05, 1.7), r: [.1, .5, -.35], c: '#e9322a', ro: .25, sn: .2 }), part(ski, { m: out(3.6, 1.3, 1.7), r: [.1, .5, -.1], c: '#1a62d6', ro: .25, sn: .2 }));
  P.push(part(latG([[0, .3], [.17, .3], [.19, 0], [.4, 0], [.4, .03], [0, .03]], 24), { m: out(2.1, .7, 1.58), c: '#17191e', ro: .6, sn: .4 }));
  const br = { c: '#4d3626', ro: .9, sn: .4 }; for (let i = 0; i < 7; i++) P.push(part(cylG(.012, .035, 1.1, 6), { m: out(i * 2.4, .5 + i * .37, 1.6), p: [0, .3, 0], r: [.3, 0, .3], ...br }));
  P.push(part(boxG(.55, .5, .05), { m: out(5, 1.4, 1.72), c: '#f6c21c', ro: .4, sn: .3 }), part(cylG(.03, .03, 1.2, 8), { m: out(5, 1.4, 1.3), c: '#9aa4ad', ro: .3, me: 1 }), part(torG(.33, .045), { m: out(1.5, 2.2, 1.68), r: [HX - .3, 0, 0], c: '#1b1d21', ro: .8 })); return merge(P);
}

function cowGeo(q = 1) {
  const f = (x, y, z) => { let a = ell(x, y, z, 0, .95, 0, .36, .38, .72); a = smin(a, cap(x, y, z, [0, 1.12, .6], [0, 1.38, .88], .2, .16), .15); a = smin(a, cap(x, y, z, [0, 1.42, .92], [0, 1.26, 1.2], .165, .115), .06); for (const d of [-1, 1]) { for (const s of [-1, 1]) a = smin(a, cap(x, y, z, [d * .2, .8, s * .46], [d * (.2 + .12), .14, s * .62], .1, .06), .07); a = min(a, ell(x, y, z, d * .24, 1.46, .86, .13, .05, .07), cap(x, y, z, [d * .1, 1.55, .88], [d * .17, 1.7, .88], .03, .012)); } a = min(a, cap(x, y, z, [0, 1.15, -.7], [.12, .85, -1.0], .025, .02)); return smin(a, ell(x, y, z, 0, .6, -.3, .14, .1, .14), .05); };
  return merge([part(sdfGeo(f, [-.5, .02, -1.1, .5, 1.76, 1.38], .036, (x, y, z) => { if (hypot(abs(x) - .115, y - 1.47, z - 1.05) < .035) return [lin('#0b0b0d'), .15, 0, 0, 0]; if (z > 1.18 && y < 1.36 || y < .68 && z < -.1 && z > -.5 && abs(x) < .17) return [lin('#e8a79a'), .5, 0, 0, 0]; if (y < .22) return [lin('#2a2320'), .6, 0, 0, 0]; if (y > 1.56) return [lin('#d9cba6'), .5, 0, 0, 0]; return [nz3(x * 2.1 + 3, y * 2.1, z * 1.9 + 1) > -.06 ? lin('#16161a') : lin('#f5f2ea'), .75, 0, 0, .15]; }, 1, q))]);
}

function ufoGeo() {
  const m = { c: '#87929e', ro: .22, me: 1, sn: .25 }, P = [part(latG([[0, -.34], [.75, -.34], [.95, -.28], [1.7, -.2], [2.55, .02], [2.72, .1], [2.74, .15], [2.68, .2], [2.4, .27], [1.5, .48], [1.12, .6], [1.05, .62]], 72), m), part(torG(1.08, .05, PI * 2, 60), { p: [0, .62, 0], r: [HX, 0, 0], c: '#59636e', ro: .3, me: 1, sn: .1 }), part(cylG(.72, .72, .05, 40), { p: [0, -.35, 0], c: '#bffcf0', em: 5, sn: 0 })];
  for (let i = 0; i < 36; i++) { const a = i / 36 * 2 * PI; P.push(part(boxG(.012, .012, 1.15), { p: [sin(a) * 1.95, .37, cos(a) * 1.95], r: [.19, a, 0], c: '#626d79', ro: .35, me: 1, sn: 0 })); }
  P.push(part(sdfGeo((x, y, z) => smin(ell(x, y, z, 0, .98, 0, .26, .3, .24), cap(x, y, z, [0, .5, 0], [0, .8, 0], .16, .09), .08), [-.32, .45, -.3, .32, 1.32, .3], .024, (x, y, z) => [abs(x) > .03 && z > .08 && hypot((abs(x) - .12) / .085, (y - .98) / .06) < 1 ? lin('#08090b') : lin('#7bd66a'), .25, 0, .06, 0])));
  const lights = []; for (let i = 0; i < 16; i++) { const a = i / 16 * 2 * PI; lights.push(part(sphG(.14, 12), { p: [sin(a) * 2.42, .02 + .2, cos(a) * 2.42], s: [1, .7, 1], c: ['#ff5b3a', '#ffd34a', '#4affc6', '#5aa8ff'][i % 4], em: 5, sn: 0 })); } return [merge(P), merge(lights)];
}

function danceGeo(col, col2, lo) {                                // 춤추는 풍선 인형
  const P = [], c = { c: col, ro: .5, em: .1, sn: 0 }, R = .47, tube = [[.44, .72]]; for (let i = 1; i <= 46; i += [1, 3, 5][lo | 0]) tube.push([R + sin(i * 1.7) * .012, .72 + i * .105]); tube.push([R + .02, 5.6], [R - .02, 5.72]);
  P.push(part(latG(tube, [26, 12, 8][lo | 0]), c));
  for (const d of [-1, 1]) { const a = latG(Array.from({ length: [19, 7, 4][lo | 0] }, (_, i) => [.17 - i * [.003, .009, .018][lo | 0], i * [.105, .315, .63][lo | 0]]), [14, 6, 4][lo | 0]); P.push(part(a, { p: [d * .42, 3.85, 0], r: [0, 0, -d * (HX - .28)], ...c })); for (let i = 0; i < 6; i++) P.push(part(boxG(.05, .5, .012), { p: [d * (2.32 + .05), 4.44, (i - 2.5) * .055], r: [i * .2, 0, -d * 1.3], ...c })); }
  for (let i = 0; i < 16; i++) { const a = i / 16 * 2 * PI; P.push(part(boxG(.11, .62, .012), { p: [sin(a) * (R + .06), 5.98, cos(a) * (R + .06)], r: [cos(a) * .3, a, 0], c: i % 2 ? col : col2, ro: .5, em: .1, sn: 0 })); }
  for (const d of [-1, 1]) P.push(part(sphG(.17, lo ? 8 : 18), { p: [d * .185, 5.1, .4], s: [.85, 1.1, .4], c: '#ffffff', ro: .4, em: .2, sn: 0 }), part(sphG(.085, lo ? 6 : 14), { p: [d * .17, 5.08, .46], s: [1, 1.2, .4], c: '#0b0b0d', ro: .3, sn: 0 }));
  P.push(part(new THREE.CircleGeometry(.27, 24, PI, PI), { p: [0, 4.78, .485], c: '#0f0d0d', ro: .6, sn: 0 }), part(new THREE.CircleGeometry(.13, 18, 0, PI), { p: [0, 4.53, .495], c: '#e8405a', ro: .5, sn: 0 }));
  if (lo !== 2) for (const y of [1.5, 2.3, 3.1]) P.push(part(latG([[R + .005, -.1], [R + .04, 0], [R + .005, .1]], lo ? 12 : 30), { p: [0, y, 0], c: col2, ro: .5, em: .1, sn: 0 }));
  const M = { c: '#1f242b', ro: .5, sn: .5 }; P.push(part(latG([[0, 0], [.62, 0], [.66, .06], [.6, .16], [.56, .55], [.6, .66], [.52, .74], [.44, .74], [.42, .5], [0, .5]], lo ? 12 : 32), M), part(boxG(.5, .4, .4), { p: [.62, .24, 0], ...M }), part(latG([[0, .02], [.17, .02], [.17, 0]], 20), { p: [.62, .24, .2], r: [HX, 0, 0], c: '#8b959f', ro: .4, me: 1, sn: 0 })); return merge(P);
}

function shipGeo() {
  const m = { c: '#b9c3cc', ro: .3, me: .62, sn: 0 }, dk = { c: '#39424c', ro: .4, me: .9, sn: 0 }, P = [part(latG([[0, .1], [.42, .1], [.5, .13], [.82, .19], [1.16, .3], [1.22, .35], [1.2, .4], [1.06, .44], [.74, .52], [.58, .55], [.54, .53], [.5, .47], [0, .46]], 64), m), part(torG(.56, .028, PI * 2, 48), { p: [0, .55, 0], r: [HX, 0, 0], ...dk }), part(latG([[0, .5], [.44, .5], [.49, .47]], 40), { c: '#7a2018', ro: .7, sn: 0 }), part(cylG(.36, .36, .03, 32), { p: [0, .1, 0], c: '#9ffff0', em: 6, sn: 0 })];
  for (let i = 0; i < 28; i++) { const a = i / 28 * 2 * PI; P.push(part(boxG(.008, .01, .44), { p: [sin(a) * .88, .487, cos(a) * .88], r: [.21, a, 0], ...dk })); }
  for (const d of [-1, 1]) P.push(part(tubG([[d * .5, .5, -.42], [d * .5, .72, -.5], [d * .3, .8, -.56], [0, .82, -.58]], .018, 16, 8), { c: '#c9d2da', ro: .2, me: 1, sn: 0 }));
  const L = []; for (let i = 0; i < 14; i++) { const a = i / 14 * 2 * PI; L.push(part(sphG(.05, 10), { p: [sin(a) * 1.13, .42, cos(a) * 1.13], s: [1, .7, 1], c: ['#ff5b3a', '#ffd34a', '#4affc6', '#5aa8ff'][i % 4], em: 5, sn: 0 })); } return [merge(P), merge(L)];
}

function asteroidGeo(q = 1) {
  const R = rng(21), cr = []; for (let i = 0; i < 15; i++) { const a = R() * 6.28, b = Math.acos(R() * 2 - 1); cr.push([sin(b) * cos(a), cos(b), sin(b) * sin(a), .16 + R() * R() * .42]); }
  const f = (x, y, z) => { let d = ell(x, y, z, 0, 0, 0, 1.5, 1.22, 1.32) - nz3(x * 1.1 + 4, y * 1.1, z * 1.1) * .22 - nz3(x * 3.2, y * 3.2, z * 3.2) * .07 - nz3(x * 9, y * 9, z * 9) * .022; for (const c of cr) { const r = hypot(x - c[0] * 1.42, y - c[1] * 1.16, z - c[2] * 1.26) / c[3]; if (r < 1.5) d += c[3] * (.34 * sst(1, .3, r) - .13 * exp(-pow((r - 1.05) / .17, 2))); } return d; };
  return merge([part(sdfGeo(f, [-2, -1.7, -1.8, 2, 1.7, 1.8], .062, (x, y, z) => [mixc(lin('#4b4540'), lin('#a19485'), clamp(nz3(x * 1.7, y * 1.7, z * 1.7) * .5 + .5 + nz3(x * 7, y * 7, z * 7) * .18, 0, 1)), .95, 0, 0, 0], 1.25, q))]);
}

function satGeo() {                                           // 트랙에 처박힌 인공위성
  const gold = { c: '#d59a35', ro: .28, me: 1, sn: 0 }, wh = { c: '#e9ecee', ro: .4, sn: 0 }, P = [part(sdfGeo((x, y, z) => rbx(x, y, z, 0, 0, 0, .62, .8, .6, .05) - abs(nz3(x * 6, y * 6, z * 6)) * .035 - nz3(x * 15, y * 15, z * 15) * .01, [-.76, -.94, -.74, .76, .94, .74], .035, () => [lin('#d9a03a'), .24, 1, 0, 0], .8))];
  for (const d of [-1, 1]) { P.push(part(cylG(.035, .035, .7, 10), { p: [d * .92, .1, 0], r: [0, 0, HX], ...wh })); for (let i = 0; i < 2; i++) { const X = d * (1.95 + i * 1.5); P.push(part(boxG(1.42, 1.25, .035), { p: [X, .1, 0], c: '#c2c8ce', ro: .35, me: .8, sn: 0 })); for (let a = 0; a < 6; a++) for (let b = 0; b < 5; b++) P.push(part(boxG(.215, .225, .012), { p: [X - .58 + a * .232, -.38 + b * .24, .021], c: (a + b) % 3 ? '#10214f' : '#17306b', ro: .12, me: .55, sn: 0 })); } }
  P.push(part(latG([[0, 0], [.2, .03], [.4, .12], [.56, .26], [.58, .27], [.41, .14], [.2, .05], [0, .02]], 36), { p: [0, .84, .1], r: [.5, 0, 0], ...wh }), part(cylG(.012, .012, .42, 6), { p: [0, 1.06, .22], r: [.5, 0, 0], ...gold }), part(sphG(.04, 10), { p: [0, 1.25, .32], ...gold }), part(sphG(.05, 10), { p: [.45, .86, -.4], c: '#ff3420', em: 6, sn: 0 }), part(cylG(.2, .3, .3, 24), { p: [0, -.92, 0], c: '#3a3f45', ro: .4, me: .9, sn: 0 }));
  return merge(P);
}

function crystalGeo() {                                       // 트랙 가장자리에 돋은 얼음 결정
  const R = rng(8), P = [], out = [[0, 0, 2.5, .36, 0, 0]]; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28 + R() * .5, t = .3 + R() * .5; out.push([cos(a) * (.3 + R() * .32), sin(a) * (.3 + R() * .32), .8 + R() * 1.3, .15 + R() * .17, sin(a) * t, -cos(a) * t]); }
  for (const [x, z, h, r, rx, rz] of out) { const c = ['#bff0ff', '#8fdcf6', '#e6fbff'][floor(R() * 3)], o = { c, ro: .06, em: .1, sn: 0 }, g1 = cylG(r * .92, r, h * .78, 6).toNonIndexed(), g2 = cylG(.01, r * .92, h * .3, 6).toNonIndexed(); g1.computeVertexNormals(); g2.computeVertexNormals(); const m = new THREE.Matrix4().makeTranslation(x, -.15, z).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, R() * 3, rz))); P.push(part(g1, { m, p: [0, h * .39, 0], ...o }), part(g2, { m, p: [0, h * .93, 0], ...o })); }
  return merge(P);
}

const iceRockGeo = () => sdfGeo((x, y, z) => ell(x, y, z, 0, 0, 0, 1, .74, .86) + nz3(x * 1.5 + 7, y * 1.5, z * 1.5) * .34 + abs(nz3(x * 2.7, y * 2.7, z * 2.7)) * .2, [-1.4, -1.2, -1.3, 1.4, 1.2, 1.3], .15, (x, y, z) => [mixc(lin('#8ea6b8'), lin('#e4eef5'), nz3(x * 2.5, y * 2.5, z * 2.5) * .5 + .5), .5, 0, .015, 0], 1.2);

const poleGeo = () => merge([part(cylG(.022, .026, 1.5, 5), { p: [0, .6, 0], c: '#15181d', ro: .5, sn: .1 }), part(cylG(.045, .045, .42, 6), { p: [0, 1.38, 0], c: '#ff3d12', ro: .5, sn: .2, em: .12 }), part(sphG(.055, 6), { p: [0, 1.6, 0], c: '#f3f7fb', ro: .8 })]);
const rockGeo = () => merge([part(sdfGeo((x, y, z) => ell(x, y, z, 0, .1, 0, 1, .72, .85) + nz3(x * 1.6 + 5, y * 1.6, z * 1.6) * .3 + nz3(x * 4, y * 4, z * 4) * .09 + abs(nz3(x * 2.4, y * 5, z * 2.4)) * .1, [-1.6, -.5, -1.5, 1.6, 1.4, 1.5], .075, (x, y, z) => [mixc(lin('#4c4a49'), lin('#7d766e'), nz3(x * 3, y * 7, z * 3) * .5 + .5), .92, 0, 0, 1]))]);

/* 만들 모델과 삼각형 예산 [이름, 만드는 함수, 가까이서, 멀리서(60m 밖)와 그림자] */
const PLAN = () => {
  const r = riderGeo(), p = penguinGeo(), u = ufoGeo(), sh = shipGeo();
  return [['sled', sledGeo(), 900, 260], ['riderUp', r.up, 3000, 620], ['riderLow', r.low, 900, 240], ['riderKick', r.kick, 800, 240],
    ['fish', fishGeo(), 1500, 380], ['duck', duckGeo(), 1100, 300], ['peng0', p[0], 800, 220], ['peng1', p[1], 950, 260], ['piano', pianoGeo(), 0, pianoGeo(1)], ['tub', tubGeo(), 2800, 640], ['ball', ballGeo(), 1500, 380], ['ufo', u[0], 1300, 380], ['ufoLight', u[1], 520, 200], ['cow', cowGeo(), 1000, 260], ['dance', danceGeo('#e8231a', '#ffd21f', 1), 0, danceGeo('#e8231a', '#ffd21f', 2)],
    ['rock', rockGeo(), 260, 90], ['pole', poleGeo(), 0, 0], ['aster', asteroidGeo(), 900, 240], ['sat', satGeo(), 700, 200], ['crys', crystalGeo(), 0, 0], ['iceRock', merge([part(iceRockGeo())]), 110, 0], ['ship', sh[0], 1300, 380], ['shipLight', sh[1], 420, 0]];
};
