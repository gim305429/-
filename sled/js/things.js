'use strict';
/* 썰매와 사람, 그리고 이상한 장애물들. 전부 코드로 조각한다 */
const HX = PI / 2;

/* ---------- 썰매 ---------- */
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
/* ---------- 사람(뒷모습이 가장 많이 보인다) ---------- */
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
      a = min(a, smin(ell(x, y, z, d * .2, .56, -.36, .05, .045, .06), cap(x, y, z, [d * .17, .575, -.36], [d * .15, .59, -.33], .02), .02));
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
  return merge([part(J), part(L), part(H), part(pom), part(sc)]);
}
/* 바람에 펄럭이는 목도리 */
function makeScarf() {
  const n = 12, g = new THREE.BufferGeometry(), P = new Float32Array(n * 4 * 3), C = new Float32Array(n * 4 * 3), M = new Float32Array(n * 4 * 4), I = [], a = lin('#2f8f6b'), b = lin('#f3efe4');
  for (let q = 0; q < 2; q++) for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { const o = (q * n + i) * 2 + k; C.set(i === 8 || i === 10 ? b : a, o * 3); M.set([.95, 0, .03, 0], o * 4); if (i < n - 1 && !k) I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 12), 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('rm', new THREE.BufferAttribute(M, 4)); g.setIndex(I);
  const m = new THREE.Mesh(g, patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }), { rm: 1, key: 'scarf' })); m.frustumCulled = false; m.castShadow = true;
  m.tick = (t, v, sw) => { const f = clamp(v / 22, .12, 1.25), w = 5 + v * .32; for (let q = 0; q < 2; q++) for (let i = 0; i < n; i++) { const u = i / (n - 1), d = q ? 1 : -1, L = (q ? .62 : .5) * u, lift = f > .5 ? 1 : f * 2, x = d * .05 + sin(t * w - u * 5.5 + q * 2) * .1 * u * f - sw * u * .22, y = 1.0 - L * (1 - lift) * .95 + sin(t * w * 1.23 - u * 6.5 + q) * .085 * u * f + .03 * lift * u, z = .19 + L * (.18 + .82 * lift), tw = sin(t * w * .8 - u * 4 + q) * .7 * u * f + .35 * d; for (let k = 0; k < 2; k++) { const o = ((q * n + i) * 2 + k) * 3, s = (k - .5) * .105; P[o] = x + cos(tw) * s; P[o + 1] = y + sin(tw) * s; P[o + 2] = z; } } g.attributes.position.needsUpdate = true; g.computeVertexNormals(); };
  return m;
}

/* ---------- 장애물 조각 ---------- */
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
const eyes = (x, y, z, r, dz) => [-1, 1].flatMap(d => [part(sphG(r, 18), { p: [d * x, y, z], c: '#0a0a0c', ro: .08, sn: 0 }), part(sphG(r * .32, 10), { p: [d * x - r * .25, y + r * .38, z + r * .8 + dz], c: '#ffffff', ro: .1, em: .4, sn: 0 })]);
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
function pianoGeo() {                                         // 반쯤 파묻힌 그랜드 피아노
  const S = new THREE.Shape(); S.moveTo(-.75, 0); S.lineTo(.75, 0); S.lineTo(.75, .62); S.bezierCurveTo(.75, 1.15, .28, 1.05, .2, 1.5); S.bezierCurveTo(.14, 1.95, -.3, 2.1, -.55, 1.98); S.quadraticCurveTo(-.75, 1.88, -.75, 1.6); S.closePath();
  const hole = new THREE.Path(); hole.moveTo(-.69, .36); hole.lineTo(-.69, 1.58); hole.quadraticCurveTo(-.69, 1.82, -.52, 1.91); hole.bezierCurveTo(-.3, 2.01, .08, 1.9, .14, 1.48); hole.bezierCurveTo(.22, .98, .69, 1.12, .69, .6); hole.lineTo(.69, .36); hole.closePath();
  const rim = S.clone(); rim.holes.push(hole); const blk = '#07080a', gold = '#d9a441', P = [], up = { r: [-HX, 0, 0] };
  P.push(part(extG(rim, .34, .012), { ...up, p: [0, .62, 0], c: blk, ro: .09, sn: .35 }), part(extG(S, .03, 0), { ...up, p: [0, .6, 0], c: blk, ro: .2, sn: 0 }));
  const inn = new THREE.Shape(hole.getPoints(20)); P.push(part(extG(inn, .02, 0), { ...up, p: [0, .76, 0], c: gold, ro: .3, me: 1, sn: .1 }));
  for (let i = 0; i < 26; i++) { const x = -.64 + i * .05, L = lerp(1.45, .3, pow(i / 25, .75)); P.push(part(cylG(.0035, .0035, L, 4), { p: [x, .83, -.42 - L / 2], r: [HX, 0, 0], c: '#e8e2cf', ro: .25, me: 1, sn: 0 })); }
  const lid = extG(S, .022, .006); P.push(part(lid, { m: new THREE.Matrix4().makeTranslation(-.76, .985, 0).multiply(new THREE.Matrix4().makeRotationZ(.72)).multiply(new THREE.Matrix4().makeTranslation(.76, 0, 0)), ...up, c: blk, ro: .07, sn: .5 }));
  P.push(part(cylG(.012, .012, .95, 8), { p: [.36, 1.3, -.7], r: [0, 0, -.32], c: gold, ro: .3, me: 1, sn: 0 }));
  P.push(part(boxG(1.5, .1, .3), { p: [0, .69, .13], c: blk, ro: .1, sn: .1 }), part(boxG(.09, .16, .32), { p: [-.705, .79, .13], c: blk, ro: .1, sn: .3 }), part(boxG(.09, .16, .32), { p: [.705, .79, .13], c: blk, ro: .1, sn: .3 }));
  const wk = extG([[-.0118, -.075], [.0118, -.075], [.0118, .075], [-.0118, .075]], .02, .002); for (let i = 0; i < 50; i++) P.push(part(wk, { ...up, p: [-.64 + i * .0261, .745 - (i === 17 || i === 21 ? .008 : 0), .18], c: '#f4f1e6', ro: .2, sn: 0 }));
  for (let i = 0; i < 49; i++) if ([0, 1, 3, 4, 5].includes(i % 7)) P.push(part(boxG(.013, .02, .095), { p: [-.627 + i * .0261, .776, .145], c: '#0a0a0c', ro: .2, sn: 0 }));
  P.push(part(extG([[-.42, 0], [.42, 0], [.36, .26], [-.36, .26]], .02, .004), { p: [0, .96, -.1], r: [-.32, 0, 0], c: blk, ro: .1, sn: .1 }), part(extG([[-.13, 0], [.13, 0], [.13, .19], [-.13, .19]], .004, 0), { p: [-.15, .985, -.083], r: [-.32, 0, 0], c: '#fbf8ee', ro: .8, sn: 0 }), part(extG([[-.13, 0], [.13, 0], [.13, .19], [-.13, .19]], .004, 0), { p: [.12, .985, -.083], r: [-.32, .04, .03], c: '#fbf8ee', ro: .8, sn: 0 }));
  const leg = latG([[0, 0], [.05, 0], [.055, .03], [.035, .07], [.05, .2], [.075, .42], [.06, .5], [.085, .54], [.085, .62], [0, .62]], 20); for (const [x, z] of [[-.6, -.02], [.6, -.02], [-.33, -1.6]]) P.push(part(leg, { p: [x, 0, z], c: blk, ro: .1, sn: .2 }));
  P.push(part(boxG(.76, .1, .34), { p: [.1, .47, .78], r: [0, .2, 0], c: '#3c0f12', ro: .5, sn: .7 })); for (const [x, z] of [[-.3, .7], [.4, .56], [-.2, 1.0], [.48, .86]]) P.push(part(cylG(.028, .02, .46, 10), { p: [x, .22, z], c: blk, ro: .15, sn: 0 }));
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
const DANCE = `vec3 dance(vec3 p,float ph){float h=max(p.y-.75,0.),t=uTime+ph,a=max(abs(p.x)-.52,0.)*step(1.,p.y);float g=min(h,1.6);
p.x+=sin(t*2.1)*.055*h*h+sin(h*1.45-t*6.2)*.17*g;p.z+=cos(h*1.25-t*4.7)*.15*g+sin(t*1.37)*.035*h*h;p.y-=.02*h*h*abs(sin(t*2.1))*1.3;p.y+=a*sin(t*7.3-a*2.2)*.62;p.z+=a*cos(t*5.1+a)*.4;return p;}`;
function danceGeo(col, col2, lo) {                                // 춤추는 풍선 인형
  const P = [], c = { c: col, ro: .5, em: .1, sn: 0 }, R = .47, tube = [[.44, .72]]; for (let i = 1; i <= 46; i += lo ? 3 : 1) tube.push([R + sin(i * 1.7) * .012, .72 + i * .105]); tube.push([R + .02, 5.6], [R - .02, 5.72]);
  P.push(part(latG(tube, lo ? 12 : 26), c));
  for (const d of [-1, 1]) { const a = latG(Array.from({ length: lo ? 7 : 19 }, (_, i) => [.17 - i * (lo ? .009 : .003), i * (lo ? .315 : .105)]), lo ? 6 : 14); P.push(part(a, { p: [d * .42, 3.85, 0], r: [0, 0, -d * (HX - .28)], ...c })); for (let i = 0; i < 6; i++) P.push(part(boxG(.05, .5, .012), { p: [d * (2.32 + .05), 4.44, (i - 2.5) * .055], r: [i * .2, 0, -d * 1.3], ...c })); }
  for (let i = 0; i < 16; i++) { const a = i / 16 * 2 * PI; P.push(part(boxG(.11, .62, .012), { p: [sin(a) * (R + .06), 5.98, cos(a) * (R + .06)], r: [cos(a) * .3, a, 0], c: i % 2 ? col : col2, ro: .5, em: .1, sn: 0 })); }
  for (const d of [-1, 1]) P.push(part(sphG(.17, lo ? 8 : 18), { p: [d * .185, 5.1, .4], s: [.85, 1.1, .4], c: '#ffffff', ro: .4, em: .2, sn: 0 }), part(sphG(.085, lo ? 6 : 14), { p: [d * .17, 5.08, .46], s: [1, 1.2, .4], c: '#0b0b0d', ro: .3, sn: 0 }));
  P.push(part(new THREE.CircleGeometry(.27, 24, PI, PI), { p: [0, 4.78, .485], c: '#0f0d0d', ro: .6, sn: 0 }), part(new THREE.CircleGeometry(.13, 18, 0, PI), { p: [0, 4.53, .495], c: '#e8405a', ro: .5, sn: 0 }));
  for (const y of [1.5, 2.3, 3.1]) P.push(part(torG(R + .008, .035, PI * 2, lo ? 12 : 30), { p: [0, y, 0], r: [HX, 0, 0], s: [1, 1, 3], c: col2, ro: .5, em: .1, sn: 0 }));
  const M = { c: '#1f242b', ro: .5, sn: .5 }; P.push(part(latG([[0, 0], [.62, 0], [.66, .06], [.6, .16], [.56, .55], [.6, .66], [.52, .74], [.44, .74], [.42, .5], [0, .5]], lo ? 12 : 32), M), part(boxG(.5, .4, .4), { p: [.62, .24, 0], ...M }), part(latG([[0, .02], [.17, .02], [.17, 0]], 20), { p: [.62, .24, .2], r: [HX, 0, 0], c: '#8b959f', ro: .4, me: 1, sn: 0 })); return merge(P);
}
function driftGeo() {                                         // 물체 밑동에 쌓인 눈더미
  const g = new THREE.CircleGeometry(1, 40, 0, PI * 2), rings = 8, seg = 36, P = [], I = []; for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) { const a = i / seg * 2 * PI, r = j / rings, q = 1 + nz2(cos(a) * 2 + 9, sin(a) * 2) * .22, h = pow(1 - r * r, 1.6) * (1 + nz2(cos(a) * r * 4, sin(a) * r * 4 + 5) * .25) - r * .12; P.push(cos(a) * r * q, h, sin(a) * r * q); }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const k = j * (seg + 1) + i; I.push(k, k + 1, k + seg + 1, k + 1, k + seg + 2, k + seg + 1); } g.dispose(); const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setIndex(I); G.computeVertexNormals(); return G;
}
const RAMP = { w: 2.6, l: 7.5, h: 1.25 };
const rampY = (du, ds) => abs(du) > RAMP.w || ds < 0 || ds > RAMP.l ? 0 : pow(ds / RAMP.l, 1.55) * RAMP.h * sst(RAMP.w, RAMP.w - .5, abs(du)) ;
function rampGeo() {
  const nx = 20, nz = 26, P = [], I = []; for (let j = 0; j <= nz + 2; j++) for (let i = 0; i <= nx; i++) { const x = (i / nx - .5) * 2 * (RAMP.w + .5), d = min(j / nz, 1) * RAMP.l, h = j > nz ? (j === nz + 1 ? .5 : -.3) : pow(d / RAMP.l, 1.55) * RAMP.h * sst(RAMP.w + .5, RAMP.w - .4, abs(x)) - .03; P.push(x + nz2(x * 3, d) * .04, h + (j <= nz ? nz2(x * 2, d * 2) * .025 : 0), -d - (j > nz ? (j - nz) * .12 : 0)); }
  for (let j = 0; j < nz + 2; j++) for (let i = 0; i < nx; i++) { const k = j * (nx + 1) + i; I.push(k, k + 1, k + nx + 1, k + 1, k + nx + 2, k + nx + 1); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setIndex(I); G.computeVertexNormals(); return G;
}

/* ---------- 장애물 종류: 충돌 원[좌우, 앞뒤, 반지름, 높이] ---------- */
const TYPES = {
  fish: { n: 17, from: 0, need: 1.5, cols: [[0, 0, .95, 2.9]], msg: '초대형 붕어빵에 정면으로 부딪혔어요', near: '붕어빵 냄새만 맡고 통과' },
  piano: { n: 4, from: 0, need: 2, cols: [[0, -.2, 1.15, 1.9], [-.25, -1.7, .9, 1.7]], msg: '그랜드 피아노를 온몸으로 연주했어요', near: '피아노 옆을 스쳤어요' },
  tub: { n: 4, from: 0, need: 1.9, cols: [[-.7, 0, .8, 1.6], [.5, 0, .85, 2]], msg: '목욕 중인 눈사람과 눈이 마주쳤어요', near: '눈사람이 물을 튀겼어요' },
  dance: { n: 12, from: 0, need: 1.1, cols: [[0, 0, .72, 5]], msg: '춤추는 풍선 인형 품에 안겼어요', near: '풍선 인형과 하이파이브' },
  duck: { n: 4, from: 260, need: 1.8, move: 1, cols: [[0, 0, 1.3, 2.6]], msg: '거대 고무 오리가 비켜 주지 않았어요', near: '오리 꽥! 아슬아슬' },
  penguin: { n: 14, from: 420, need: .9, move: 1, cols: [[0, 0, .42, 1.1]], msg: '길을 건너던 펭귄과 부딪혔어요', near: '펭귄이 깜짝 놀랐어요' },
  ufo: { n: 3, from: 700, need: 2.6, move: 1, cols: [[0, 0, 1.95, 9]], msg: '외계인에게 납치됐어요', near: 'UFO 광선을 피했어요' },
  ball: { n: 3, from: 950, need: 2.3, move: 1, cols: [[0, 0, 1.75, 3.6]], msg: '굴러가던 눈덩이와 한 몸이 됐어요', near: '눈덩이를 앞질렀어요' },
  ramp: { n: 3, from: 180, need: 2.6, ramp: 1, cols: [] },
  /* 숨은 우주 스테이지 */
  aster: { space: 1, n: 16, from: 0, need: 2.1, cols: [[0, 0, 1.3, 2.3]], msg: '소행성에 부딪혔어요', near: '소행성을 스쳤어요' },
  crys: { space: 1, n: 12, from: 0, need: 1.4, cols: [[0, 0, .85, 2.7]], msg: '얼음 결정에 꽂혔어요', near: '얼음 결정을 스쳤어요' },
  scow: { space: 1, n: 5, from: 0, need: 1.9, move: 1, cols: [[0, 0, 1.0, 2.5]], msg: '우주로 간 젖소와 부딪혔어요', near: '음메. 젖소가 지나갔어요' },
  sat: { space: 1, n: 4, from: 150, need: 4.1, cols: [[0, 0, .8, 1.9], [1.7, 0, .75, 1.6], [-1.7, 0, .75, 1.6], [3.1, 0, .8, 1.6], [-3.1, 0, .8, 1.6]], msg: '추락한 인공위성을 들이받았어요', near: '태양 전지판을 스쳤어요' },
  sfish: { space: 1, n: 5, from: 240, need: 2, move: 1, cols: [[0, 0, 1.15, 2.2]], msg: '헤엄치던 우주 붕어빵과 부딪혔어요', near: '우주 붕어빵이 꼬리를 쳤어요' },
  spen: { space: 1, n: 14, from: 380, need: 1.1, move: 1, cols: [[0, 0, .42, 1.6]], msg: '우주복 입은 펭귄과 부딪혔어요', near: '펭귄이 헬멧 속에서 놀랐어요' },
  hole: { space: 1, n: 3, from: 520, need: 2.6, cols: [[0, 0, 1.0, 3]], msg: '블랙홀에 빨려 들어갔어요', near: '블랙홀에서 빠져나왔어요' },
  iramp: { space: 1, n: 3, from: 160, need: 2.6, ramp: 1, cols: [] }
};
const pool = {}, POOLALL = [], GEO = {};
function addPools(make) {
  for (const k in make) { pool[k] = []; for (let i = 0; i < TYPES[k].n; i++) { const g = make[k](i); g.visible = false; g.kind = k; world.add(g); g.prox = []; g.lods = []; g.traverse(m => { if (!m.isMesh) return; m.renderOrder = m.renderOrder || -1; if (m.lo) g.lods.push(m); if (m.castShadow) g.prox.push([castProxy(m, m.lo), m]); }); pool[k].push(g); POOLALL.push(g); } }
}
async function buildThings(step) {
  const danceMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }), { rm: 1, key: 'dance', vp: 'uniform float uTime;' + DANCE, vm: 'transformed=dance(transformed,modelMatrix[3].x*1.7);' });
  const danceDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); danceDepth.onBeforeCompile = s => { s.uniforms.uTime = U.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;' + DANCE).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed=dance(transformed,modelMatrix[3].x*1.7);'); };
  const drift = driftGeo(), dMat = snowMaterial(0), mesh = (g, m = objMat, lo) => { const x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; if (lo) { x.hi = g; x.lo = lo; } return x; };
  const base = (r, h) => { const m = mesh(drift, dMat); m.scale.set(r, h, r); m.castShadow = false; return m; }, G = {};
  const Q = 2.3, two = (k, f) => { G[k] = f(1); G[k + 'L'] = f(Q); };             // L: 60m 밖과 그림자에만 쓰는 저밀도 버전
  await step('붕어빵 굽는 중'); two('fish', fishGeo); await step('오리 부는 중'); two('duck', duckGeo); await step('펭귄 모으는 중'); two('peng', penguinGeo); await step('피아노 조율 중'); G.piano = pianoGeo(); await step('목욕물 받는 중'); two('tub', tubGeo); await step('눈덩이 굴리는 중'); two('ball', ballGeo); await step('외계인 부르는 중'); G.ufo = ufoGeo(); two('cow', cowGeo);
  const DC = [['#e8231a', '#ffd21f'], ['#1c6fe0', '#ffffff'], ['#ffc414', '#e8231a']]; G.dance = DC.map(c => danceGeo(...c)); G.danceL = DC.map(c => danceGeo(...c, 1)); G.ramp = rampGeo();
  const beamM = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 v;varying vec3 n,e;void main(){v=uv;n=normalMatrix*normal;vec4 p=modelViewMatrix*vec4(position,1.);e=p.xyz;gl_Position=projectionMatrix*p;}', fragmentShader: `varying vec2 v;varying vec3 n,e;${GL_MIST}void main(){float f=pow(abs(dot(normalize(n),normalize(e))),1.6);float s=.65+.35*sin(v.y*46.+uTime*9.);float k=texture2D(uNz,vec2(v.x*3.,v.y*.6+uTime*.25)).r;gl_FragColor=vec4(vec3(.35,1.,.82)*f*s*(.45+k)*(.5+.75*v.y)*(1.-fogF(length(e))),.0);gl_FragColor.rgb*=.95;}` }); beamM.blending = THREE.CustomBlending; beamM.blendSrc = THREE.OneFactor; beamM.blendDst = THREE.OneFactor;
  const spotM = beamM.clone(); spotM.uniforms = U; spotM.vertexShader = 'varying vec2 v;varying vec3 e;void main(){v=uv*2.-1.;vec4 p=modelViewMatrix*vec4(position,1.);e=p.xyz;gl_Position=projectionMatrix*p;}'; spotM.fragmentShader = `varying vec2 v;varying vec3 e;${GL_MIST}void main(){float r=length(v);float f=smoothstep(1.,.75,r)*(.45+.55*smoothstep(.7,.95,r))*(.8+.2*sin(r*22.-uTime*10.));gl_FragColor=vec4(vec3(.3,1.,.8)*f*.55*(1.-fogF(length(e))),0.);}`;
  const domeM = patch(new THREE.MeshStandardMaterial({ color: '#9fe8e0', roughness: .04, metalness: 0, transparent: true, opacity: .34, envMapIntensity: 1.6 }), { key: 'dome' }); EDGE.domeM = domeM;
  const make = {
    fish: () => { const g = new THREE.Group(), m = mesh(G.fish, objMat, G.fishL); m.scale.setScalar(1.32); m.rotation.set(0, 0, HX); m.position.y = 1.86; const h = new THREE.Group(); h.add(m); g.add(h, base(1.7, .42)); g.body = h; g.tilt = .8; return g; },
    piano: i => { const g = new THREE.Group(), m = mesh(G.piano); m.scale.setScalar(1.5); m.position.y = -.12; m.rotation.set(.05, 0, -.05); const h = new THREE.Group(); h.add(m); g.add(h, base(2.2, .34)); g.body = h; return g; },
    tub: () => { const g = new THREE.Group(), m = mesh(G.tub, objMat, G.tubL); m.scale.setScalar(1.32); m.position.y = -.03; g.add(m, base(1.9, .3)); g.body = m; return g; },
    dance: i => { const g = new THREE.Group(), m = mesh(G.dance[i % 3], danceMat, G.danceL[i % 3]); m.customDepthMaterial = danceDepth; m.frustumCulled = false; g.body = m; g.tilt = 1; g.add(m, base(1.25, .3)); return g; },
    duck: () => { const g = new THREE.Group(), m = mesh(G.duck, objMat, G.duckL); m.scale.setScalar(1.45); m.position.y = -.16; g.add(m, base(1.75, .24)); g.body = m; return g; },
    penguin: i => { const g = new THREE.Group(), m = mesh(G.peng[i % 3 ? 0 : 1], objMat, G.pengL[i % 3 ? 0 : 1]); m.scale.setScalar(1.12); g.add(m); g.body = m; return g; },
    ball: () => { const g = new THREE.Group(), m = mesh(G.ball, objMat, G.ballL); m.position.y = 1.5; g.add(m); g.body = m; return g; },
    ufo: () => { const g = new THREE.Group(), s = new THREE.Group(), a = mesh(G.ufo[0]), l = mesh(G.ufo[1]), d = new THREE.Mesh(new THREE.SphereGeometry(1.05, 36, 18, 0, PI * 2, 0, HX), domeM), c = mesh(G.cow, objMat, G.cowL); d.position.y = .62; l.castShadow = false; s.add(a, l, d); s.position.y = 8; const h = 8.2, bm = new THREE.Mesh(new THREE.CylinderGeometry(.72, 1.95, h, 48, 1, true), beamM), sp = new THREE.Mesh(new THREE.CircleGeometry(2.05, 48), spotM); bm.position.y = 7.65 - h / 2; sp.rotation.x = -HX; sp.position.y = .1; bm.renderOrder = 6; sp.renderOrder = 3; d.renderOrder = 7; c.scale.setScalar(.95); g.add(s, bm, sp, c); Object.assign(g, { spot: sp, ship: s, lights: l, cow: c, beam: bm }); return g; },
    ramp: () => { const g = new THREE.Group(), m = mesh(G.ramp, dMat), e = RAMP.w - .75, ln = d => Array.from({ length: 9 }, (_, i) => [d * e, pow(i / 8 * .985, 1.55) * RAMP.h - .005, -i / 8 * .985 * RAMP.l]), dye = { c: '#1556c8', ro: .9, sn: .02 }, q = mesh(G.dye = G.dye || merge([part(tubG(ln(1), .05, 24, 6), dye), part(tubG(ln(-1), .05, 24, 6), dye), part(cylG(.06, .06, e * 2, 8), { p: [0, RAMP.h * .977 - .01, -RAMP.l * .985], r: [0, 0, HX], ...dye })])); q.castShadow = false; g.add(m, q); for (const d of [-1, 1]) { const f = mesh(EDGE.pole.geometry); f.position.set(d * (RAMP.w + .1), .9, -RAMP.l + .1); g.add(f); } return g; }
  };
  addPools(make); Object.assign(GEO, G);
}
