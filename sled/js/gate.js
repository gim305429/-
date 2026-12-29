'use strict';
/* 출발선: 슬로프를 가로질러 매단 현수막(제목)과 이용 안내판(기록) */
const GATE = { s: 15 };
const F1 = "'Black Han Sans','Do Hyeon','Apple SD Gothic Neo','Malgun Gothic',sans-serif", F2 = "'Gothic A1','Apple SD Gothic Neo','Malgun Gothic',sans-serif", F3 = "'Nanum Pen Script','Gaegu','Apple SD Gothic Neo',cursive";
const canv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const fitText = (g, t, w, px, font) => { g.font = `${px}px ${font}`; const m = g.measureText(t).width; if (m > w) g.font = `${floor(px * w / m)}px ${font}`; };
function ctex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

/* 시장통 현수막처럼: 노란 천에 빨간 큰 글씨, 접었던 자국 */
function drawBanner(c, tall) {
  const g = c.getContext('2d'), W = c.width, H = c.height; g.fillStyle = '#ffd21a'; g.fillRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const big = (t, x, y, w, px) => { fitText(g, t, w, px, F1); g.lineWidth = px * .1; g.strokeStyle = '#fff'; g.strokeText(t, x, y); g.fillStyle = '#d0121b'; g.fillText(t, x, y); }, small = (t, x, y, w, px) => { fitText(g, t, w, px, F1); g.fillStyle = '#0d2b7a'; g.fillText(t, x, y); };
  if (tall) { small('브레이크 없음', W / 2, H * .115, W * .8, H * .12); big('무한', W / 2, H * .36, W * .8, H * .36); big('눈썰매', W / 2, H * .7, W * .88, H * .36); small('부딪히면 끝', W / 2, H * .925, W * .8, H * .1); }
  else { big('무한 눈썰매', W * .5, H * .53, W * .6, H * .82); small('브레이크', W * .1, H * .34, W * .15, H * .27); small('없음', W * .1, H * .68, W * .15, H * .27); small('부딪히면', W * .9, H * .34, W * .15, H * .27); small('바로 끝', W * .9, H * .68, W * .15, H * .27); }
  for (let i = 1; i < (tall ? 4 : 8); i++) { const x = W * i / (tall ? 4 : 8), q = g.createLinearGradient(x - 9, 0, x + 9, 0); q.addColorStop(0, '#0000'); q.addColorStop(.42, '#00000026'); q.addColorStop(.5, '#ffffff30'); q.addColorStop(1, '#0000'); g.fillStyle = q; g.fillRect(x - 9, 0, 18, H); }
  const q = g.createLinearGradient(0, H / 2 - 7, 0, H / 2 + 7); q.addColorStop(0, '#0000'); q.addColorStop(.45, '#0000001c'); q.addColorStop(.55, '#ffffff26'); q.addColorStop(1, '#0000'); g.fillStyle = q; g.fillRect(0, H / 2 - 7, W, 14);
  g.fillStyle = '#8d8f92'; for (const x of [26, W - 26]) for (const y of [26, H - 26]) { g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill(); g.fillStyle = '#3a3a3a'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.fillStyle = '#8d8f92'; }
}
/* 외계어. 글꼴이 아니라 직접 그은 획이다. l: 선, a: 호, d: 점 (칸 하나를 0~1로 본 좌표) */
const ALIEN = [
  [['a', .5, .42, .3, -2.6, 2.2], ['l', .5, .42, .5, 1], ['d', .5, .42, .07]], [['l', .15, .1, .85, .1], ['l', .32, .1, .15, .95], ['l', .68, .1, .85, .6], ['d', .55, .82, .08]], [['a', .5, .75, .34, 3.14, 6.28], ['l', .5, .05, .5, .75], ['l', .3, .22, .7, .22]],
  null, [['l', .2, .05, .2, .95], ['a', .2, .5, .5, -1.1, 1.1], ['d', .45, .5, .08]], [['a', .35, .3, .22, 0, 6.28], ['a', .66, .74, .2, 0, 6.28], ['l', .82, .1, .18, .92]], [['l', .5, .0, .12, .6], ['l', .5, .0, .88, .6], ['l', .12, .6, .88, .6], ['l', .5, .6, .5, 1]], [['a', .5, .2, .36, .2, 2.94], ['a', .5, .62, .36, .2, 2.94], ['d', .5, .08, .07]],
  null, [['l', .1, .5, .9, .5], ['a', .5, .5, .4, 1.57, 4.71], ['l', .5, .1, .8, .1], ['d', .74, .8, .08]], [['l', .2, 1, .2, .3], ['a', .42, .3, .22, 3.14, 6.28], ['l', .64, .3, .64, .7], ['l', .64, .7, .92, .7], ['d', .42, .62, .07]], [['a', .5, .5, .42, .5, 5.8], ['l', .5, .28, .5, .72], ['l', .28, .5, .72, .5]]];
function drawAlien(g, x, y, w, h, gap) { for (const c of ALIEN) { if (!c) { x += gap * .6; continue; } for (const [k, a, b, p, q, r] of c) { g.beginPath(); if (k === 'l') { g.moveTo(x + a * w, y + b * h); g.lineTo(x + p * w, y + q * h); g.stroke(); } else if (k === 'a') { g.ellipse(x + a * w, y + b * h, p * w, p * w, 0, q, r); g.stroke(); } else { g.arc(x + a * w, y + b * h, p * w, 0, 7); g.fill(); } } x += w + gap; } }
function drawArrow(g, x, y, w, d) { const t = x + (d > 0 ? w : 0), h = w * .3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y); g.moveTo(t - d * h, y - h * .9); g.lineTo(t, y); g.lineTo(t - d * h, y + h * .9); g.stroke(); }
/* 이용 안내: 인쇄한 규칙, 누군가 끼워 넣은 4번, 그 밑에 매직으로 적은 최고 기록 */
function drawBoard(c, best) {
  const g = c.getContext('2d'), W = c.width, H = c.height; g.fillStyle = '#f4f4ef'; g.fillRect(0, 0, W, H); g.fillStyle = '#1b4aa0'; g.fillRect(0, 0, W, 168); g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `800 98px ${F2}`; g.fillText('이용 안내', W / 2, 88);
  g.textAlign = 'left'; g.fillStyle = g.strokeStyle = '#1c1f24'; g.font = `700 71px ${F2}`; ['1. 브레이크는 없습니다.', '2. 부딪히면 끝납니다.', '3. 붕어빵은 못 먹습니다.', '4.'].forEach((t, i) => g.fillText(t, 72, 252 + i * 104));
  g.lineCap = g.lineJoin = 'round'; g.lineWidth = 8; drawAlien(g, 158, 532, 52, 62, 19); g.lineWidth = 10; [-1, -1, 1].forEach((d, i) => drawArrow(g, 164 + i * 128, 658, 84, d));
  g.strokeStyle = '#b9bcc0'; g.lineWidth = 3; g.setLineDash([12, 9]); g.beginPath(); g.moveTo(W * .06, 736); g.lineTo(W * .94, 736); g.stroke(); g.setLineDash([]);
  g.save(); g.translate(W * .08, 878); g.rotate(-.035); g.fillStyle = '#c4161c'; const t = best ? `최고 기록 ${best.toLocaleString('ko-KR')} m` : '최고 기록 아직 없음'; fitText(g, t, W * .84, 172, F3); g.fillText(t, 0, 0); g.restore();
  g.lineCap = 'butt'; g.lineJoin = 'miter'; g.strokeStyle = '#2b3038'; g.lineWidth = 8; g.strokeRect(4, 4, W - 8, H - 8);
}
/* 네 귀퉁이를 당겨 맨 천: 가운데가 처지고 모서리에서 주름이 뻗는다 */
function clothGeo(w, h) {
  const nx = 72, ny = 14, P = [], T = [], I = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = i / nx, v = j / ny, e = 1 - pow(abs(u * 2 - 1), 2.2), d = min(hypot(u, 1 - v), hypot(1 - u, 1 - v), hypot(u, v), hypot(1 - u, v)); P.push((u - .5) * w * (1 - .012 * sin(v * PI)), (v - .5) * h - e * h * .055 * (.4 + v * .6), sin(u * 21 + v * 3.1) * .045 * e + sin(u * 9 - v * 4) * .07 * e + sin(atan2(v - .5, abs(u - .5) * 3) * 16) * .035 * exp(-d * 5) + nz2(u * 14, v * 4) * .03); T.push(u, v); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * (nx + 1) + i; I.push(k, k + 1, k + nx + 1, k + 1, k + nx + 2, k + nx + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
function buildGate() {
  const grp = GATE.g = new THREE.Group(), b = GATE.b = new THREE.Group(); world.add(grp, b); GATE.prox = [];
  /* 천 뒤에서 드는 햇빛이 비쳐 보이게 한다 */
  GATE.mat = patch(new THREE.MeshStandardMaterial({ roughness: .62, side: THREE.DoubleSide }), { key: 'cloth', vm: 'transformed.z+=(sin(uTime*1.7+position.x*.9)*.09+sin(uTime*3.1+position.x*2.3+position.y)*.03)*(1.-pow(abs(uv.x*2.-1.),4.));', vp: 'uniform float uTime;', fl: 'outgoingLight+=diffuseColor.rgb*uSunE*.2;' });
  GATE.bm = patch(new THREE.MeshStandardMaterial({ roughness: .45 }), { key: 'board' });
  /* 안내판 */
  const bc = GATE.bc = canv(1024, 1024); drawBoard(bc, G.best); GATE.bm.map = ctex(bc);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 1.24), GATE.bm), wood = { c: '#8a6a47', ro: .85, sn: .4 }, body = new THREE.Mesh(merge([part(boxG(1.28, 1.28, .035), { p: [0, 1.22, -.02], c: '#d9dbd8', ro: .6, sn: .3 }), part(boxG(.07, 1.95, .06), { p: [-.42, .8, -.065], ...wood }), part(boxG(.07, 1.95, .06), { p: [.42, .8, -.065], ...wood })]), objMat);
  face.position.set(0, 1.22, .001); face.receiveShadow = body.receiveShadow = true; const dr = new THREE.Mesh(driftGeo(), snowMaterial(0)); dr.scale.set(.95, .2, .6); dr.receiveShadow = true; b.add(face, body, dr); body.castShadow = true; GATE.prox.push([castProxy(body), body, b]);
  layoutGate();
}
function layoutGate() {
  GATE.side = innerWidth / innerHeight > 1.42; $('rec0').textContent = !GATE.side && G.best ? `최고 기록 ${G.best.toLocaleString('ko-KR')} m` : '';   // 안내판이 잘리는 좁은 화면에서는 기록만 글로
  const tall = innerWidth / innerHeight < .85; if (GATE.tall === tall) return; GATE.tall = tall; const g = GATE.g; for (const p of GATE.prox.splice(1)) SH.remove(p[0]); g.clear();
  const w = tall ? 7.2 : 13.4, h = tall ? 4.9 : 2.35, y0 = 3.55, X = w / 2 + (tall ? .75 : 1.1), top = y0 + h + .35, c = GATE.c = canv(tall ? 1280 : 2048, tall ? 871 : 360); drawBanner(c, tall); GATE.mat.map?.dispose(); GATE.mat.map = ctex(c); GATE.mat.needsUpdate = true;
  const cloth = new THREE.Mesh(clothGeo(w, h), GATE.mat); cloth.position.y = y0 + h / 2; cloth.receiveShadow = true;
  const P = [], steel = { c: '#9aa3aa', ro: .38, me: .85, sn: .25 }; for (const d of [-1, 1]) { P.push(part(cylG(.055, .055, top + .9, 14), { p: [d * X, (top - .3) / 2, 0], ...steel }), part(sphG(.06, 10), { p: [d * X, top + .15, 0], ...steel })); for (let i = 0; i < 4; i++) P.push(part(cylG(.0575, .0575, .3, 14), { p: [d * X, .75 + i * .6, 0], c: '#d21f1f', ro: .6, sn: .15 })); for (const y of [y0 + .05, y0 + h - .05]) P.push(part(tubG([[d * w / 2 * .992, y, .02], [d * (w / 2 + X) / 2, y + (y > y0 + 1 ? .06 : -.05), .02], [d * X, y + (y > y0 + 1 ? .17 : -.14), .03]], .011, 8, 5), { c: '#e9e4d2', ro: .9, sn: 0 }), part(torG(.064, .013, PI * 2, 14), { p: [d * X, y + (y > y0 + 1 ? .17 : -.14), 0], r: [HX, 0, 0], c: '#e9e4d2', ro: .9, sn: 0 })); }
  const pol = new THREE.Mesh(merge(P), objMat); pol.receiveShadow = pol.castShadow = cloth.castShadow = true; g.add(cloth, pol); const dm = snowMaterial.drift || (snowMaterial.drift = snowMaterial(0)); for (const d of [-1, 1]) { const m = new THREE.Mesh(driftGeo(), dm); m.position.x = d * X; m.scale.set(.8, .26, .8); m.receiveShadow = true; g.add(m); }
  for (const m of [cloth, pol]) GATE.prox.push([castProxy(m), m, g]);
}
function placeGate() {
  const on = P.s < 45; GATE.g.visible = on; GATE.b.visible = on && GATE.side && !MP.on; for (const p of GATE.prox) p[0].visible = p[2].visible; if (!on) return;
  GATE.g.position.set(0, Yo(GATE.s) + Hrel(0, GATE.s), -(GATE.s - O.s)); const s = .9, x = -3.75; GATE.b.position.set(x, gy(x, s) - .03, -(s - O.s)); GATE.b.rotation.set(0, .34, -.03);
}
/* 글꼴이 늦게 도착하면 다시 그린다 */
function inkGate() { drawBanner(GATE.c, GATE.tall); GATE.mat.map.needsUpdate = true; drawBoard(GATE.bc, G.best); GATE.bm.map.needsUpdate = true; }
function gateFonts() { const d = document.fonts; if (!d?.load) return Promise.resolve(); return Promise.all([d.load("40px 'Black Han Sans'", '무한 눈썰매 브레이크 없음 부딪히면 바로 끝'), d.load("800 40px 'Gothic A1'", '이용 안내'), d.load("700 40px 'Gothic A1'", '브레이크는 없습니다. 부딪히면 끝납니다. 붕어빵은 못 먹습니다.'), d.load("40px 'Nanum Pen Script'", '최고 기록 아직 없음 m0123456789,')]).catch(() => { }); }
