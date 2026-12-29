'use strict';
/* 썰매와 사람, 그리고 이상한 장애물들. 모양은 tools/sculpt.js에서 조각해 js/models.js로 줄여 둔 것을 쓴다 */
const HX = PI / 2;

/* ---------- 사람(뒷모습이 가장 많이 보인다) ---------- */
/* 바람에 펄럭이는 목도리 */
function makeScarf() {
  const n = 12, g = new THREE.BufferGeometry(), P = new Float32Array(n * 4 * 3), C = new Float32Array(n * 4 * 3), M = new Float32Array(n * 4 * 4), I = [], a = lin('#2f8f6b'), b = lin('#f3efe4');
  for (let q = 0; q < 2; q++) for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { const o = (q * n + i) * 2 + k; C.set(i === 8 || i === 10 ? b : a, o * 3); M.set([.95, 0, .03, 0], o * 4); if (i < n - 1 && !k) I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 12), 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('rm', new THREE.BufferAttribute(M, 4)); g.setIndex(I);
  const m = new THREE.Mesh(g, makeScarf.mat ||= patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }), { rm: 1, key: 'scarf' })); m.frustumCulled = false; m.castShadow = true;
  m.tick = (t, v, sw) => { const f = clamp(v / 22, .12, 1.25), w = 5 + v * .32; for (let q = 0; q < 2; q++) for (let i = 0; i < n; i++) { const u = i / (n - 1), d = q ? 1 : -1, L = (q ? .62 : .5) * u, lift = f > .5 ? 1 : f * 2, x = d * .05 + sin(t * w - u * 5.5 + q * 2) * .1 * u * f - sw * u * .22, y = 1.0 - L * (1 - lift) * .95 + sin(t * w * 1.23 - u * 6.5 + q) * .085 * u * f + .03 * lift * u, z = .19 + L * (.18 + .82 * lift), tw = sin(t * w * .8 - u * 4 + q) * .7 * u * f + .35 * d; for (let k = 0; k < 2; k++) { const o = ((q * n + i) * 2 + k) * 3, s = (k - .5) * .105; P[o] = x + cos(tw) * s; P[o + 1] = y + sin(tw) * s; P[o + 2] = z; } } g.attributes.position.needsUpdate = true; g.computeVertexNormals(); };
  m.dye = c => { const a = lin(c); for (let q = 0; q < 2; q++) for (let i = 0; i < n; i++) if (i !== 8 && i !== 10) for (let k = 0; k < 2; k++) C.set(a, ((q * n + i) * 2 + k) * 3); g.attributes.color.needsUpdate = true; };
  return m;
}

/* ---------- 장애물 조각 ---------- */
const DANCE = `vec3 dance(vec3 p,float ph){float h=max(p.y-.75,0.),t=uTime+ph,a=max(abs(p.x)-.52,0.)*step(1.,p.y);float g=min(h,1.6);
p.x+=sin(t*2.1)*.055*h*h+sin(h*1.45-t*6.2)*.17*g;p.z+=cos(h*1.25-t*4.7)*.15*g+sin(t*1.37)*.035*h*h;p.y-=.02*h*h*abs(sin(t*2.1))*1.3;p.y+=a*sin(t*7.3-a*2.2)*.62;p.z+=a*cos(t*5.1+a)*.4;return p;}`;
function driftGeo() {                                         // 물체 밑동에 쌓인 눈더미
  const rings = 4, seg = 14, P = [], I = []; for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) { const a = i / seg * 2 * PI, r = j / rings, q = 1 + nz2(cos(a) * 2 + 9, sin(a) * 2) * .22, h = pow(1 - r * r, 1.6) * (1 + nz2(cos(a) * r * 4, sin(a) * r * 4 + 5) * .25) - r * .12; P.push(cos(a) * r * q, h, sin(a) * r * q); }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const k = j * (seg + 1) + i; I.push(k, k + 1, k + seg + 1, k + 1, k + seg + 2, k + seg + 1); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setIndex(I); G.computeVertexNormals(); return G;
}
const RAMP = { w: 2.6, l: 7.5, h: 1.25 };
const rampY = (du, ds) => abs(du) > RAMP.w || ds < 0 || ds > RAMP.l ? 0 : pow(ds / RAMP.l, 1.55) * RAMP.h * sst(RAMP.w, RAMP.w - .5, abs(du)) ;
function rampGeo() {
  const nx = 10, nz = 13, P = [], I = []; for (let j = 0; j <= nz + 2; j++) for (let i = 0; i <= nx; i++) { const x = (i / nx - .5) * 2 * (RAMP.w + .5), d = min(j / nz, 1) * RAMP.l, h = j > nz ? (j === nz + 1 ? .5 : -.3) : pow(d / RAMP.l, 1.55) * RAMP.h * sst(RAMP.w + .5, RAMP.w - .4, abs(x)) - .03; P.push(x + nz2(x * 3, d) * .04, h + (j <= nz ? nz2(x * 2, d * 2) * .025 : 0), -d - (j > nz ? (j - nz) * .12 : 0)); }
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
const MAKE = {};
function growPool(k) {
  const g = MAKE[k](pool[k].length); g.visible = false; g.kind = k; world.add(g); g.prox = []; g.lods = []; g.bases = [];
  g.traverse(m => { if (!m.isMesh) return; m.renderOrder = m.renderOrder || -1; if (m.lo) g.lods.push(m); if (m.base) g.bases.push(m); if (m.castShadow) g.prox.push([castProxy(m, m.lo), m]); }); pool[k].push(g); POOLALL.push(g); return g;
}
function addPools(make) { for (const k in make) { MAKE[k] = make[k]; pool[k] = []; for (let i = 0; i < TYPES[k].n; i++) growPool(k); } }

/* ---------- 썰매 탄 사람 한 벌: 윗몸, 앉은 다리, 발차기 다리, 목도리 ---------- */
const SUITS = [                                              // [잠바, 어깨, 모자, 목도리, 이름표 색, 색 이름]
  ['#c2341b', '#e09a1c', '#173a5e', '#2f8f6b', '#ff6a45', '빨강'], ['#1a56a8', '#a9d4ee', '#8a1f1c', '#e0a51f', '#5aa9ff', '파랑'], ['#2f7d34', '#e8dc7a', '#4a3016', '#c2341b', '#6fd06a', '초록'], ['#6d3aa6', '#f0a9c6', '#1d1d24', '#1f8fa0', '#c79bff', '보라']
];
const _suit = [], suitGeo = i => _suit[i] ||= [0, 1].map(f => i ? recolor(model('riderUp', f), [0, 1, 2, 3].map(k => [SUITS[0][k], SUITS[i][k]])) : model('riderUp', f));
function makeRig(i) {
  const mk = (n, f) => { const m = new THREE.Mesh(n ? model(n) : suitGeo(i)[0], objMat); m.castShadow = m.receiveShadow = true; m.renderOrder = -3; return m; }, r = { g: new THREE.Group(), rider: new THREE.Group(), sled: mk('sled'), up: mk(), low: mk('riderLow'), kick: mk('riderKick'), scarf: makeScarf(), suit: i };
  r.kick.visible = false; r.scarf.renderOrder = -3; r.rider.add(r.up, r.low, r.kick, r.scarf); r.g.add(r.sled, r.rider); world.add(r.g);
  r.prox = [[r.sled, model('sled', 1)], [r.up, suitGeo(i)[1]], [r.low, model('riderLow', 1)], [r.kick, model('riderKick', 1)], [r.scarf, null]].map(([m, lo]) => [castProxy(m, lo), m]); dressRig(r, i); addBooster(r); return r;
}
/* 부스터전에서 썰매 양옆에 다는 빨간 통과 불꽃 */
function addBooster(r) {
  const B = addBooster.k ||= (() => {
    const can = [], fl = []; for (const d of [-1, 1]) { can.push(part(cylG(.085, .085, .52, 10), { p: [d * .4, .3, .5], r: [HX, 0, 0], c: '#c81e16', ro: .35, sn: .12 }), part(cylG(.088, .088, .07, 10), { p: [d * .4, .3, .42], r: [HX, 0, 0], c: '#f2c21a', ro: .5, sn: .1 }), part(cylG(.05, .078, .13, 10), { p: [d * .4, .3, .81], r: [HX, 0, 0], c: '#3a3f45', ro: .4, me: .7, sn: .05 })); }
    const P = [], C = [], I = []; for (const d of [-1, 1]) for (const [R, L, c] of [[.105, 1.9, [5.5, 1.3, .16]], [.06, 1.15, [5, 4.200, 3]]]) { const b = P.length / 3; for (let j = 0; j < 3; j++) for (let i = 0; i <= 8; i++) { const a = i / 8 * 2 * PI, w = R * [.75, 1, 0][j], q = [1, .62, 0][j]; P.push(d * .4 + cos(a) * w, .3 + sin(a) * w, .86 + L * [0, .28, 1][j]); C.push(c[0] * q, c[1] * q, c[2] * q); } for (let j = 0; j < 2; j++) for (let i = 0; i < 8; i++) { const k = b + j * 9 + i; I.push(k, k + 1, k + 9, k + 1, k + 10, k + 9); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
    return { can: merge(can), fl: g, m: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }) }; })();
  r.can = new THREE.Mesh(B.can, objMat); r.can.receiveShadow = true; r.can.renderOrder = -3; r.fire = new THREE.Mesh(B.fl, B.m); r.fire.renderOrder = 7; r.can.visible = r.fire.visible = false; r.sled.add(r.can, r.fire);
}
/* k: 1 부스터, 0.4 꺼지는 중, 0 꺼짐 */
function poseBooster(r, k) { r.fire.visible = k > 0; if (k > 0) { const z = k * rnd(.8, 1.15), w = .7 + k * .45; r.fire.scale.set(1, 1, z); r.fire.position.z = .86 * (1 - z); r.fire.material.opacity = 1; r.fire.position.y = rnd(-.006, .006) * w; } }
function dressRig(r, i) { r.suit = i; r.up.geometry = suitGeo(i)[0]; r.scarf.dye(SUITS[i][3]); }
/* 실력 룰의 다른 사람: 반투명. 깊이를 먼저 그려서 겹친 팔다리가 속까지 비치지 않게 한다 */
function setGhost(r, on) {
  if (!!r.ghost === on) return; const M = [r.sled, r.up, r.low, r.kick, r.scarf];
  if (!r.gm) {
    const mk = (key, side) => patch(new THREE.MeshStandardMaterial({ vertexColors: true, side, transparent: true, opacity: .4, depthWrite: false, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }), { rm: 1, key });
    const dm = setGhost.d ||= new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
    r.gm = [mk('ghost', THREE.FrontSide), mk('ghostS', THREE.DoubleSide)]; r.gd = M.map(m => { const d = new THREE.Mesh(m.geometry, dm); d.renderOrder = 5; d.frustumCulled = m.frustumCulled; m.add(d); return d; });
  }
  r.ghost = on; for (const m of M) { const s = m === r.scarf; m.material = on ? r.gm[+s] : s ? makeScarf.mat : objMat; m.renderOrder = on ? 5.1 : -3; } for (const d of r.gd) d.visible = on;
}
function tintGhost(r, a) { for (const m of r.gm) { m.opacity = a; m.envMap = objMat.envMap; m.envMapIntensity = objMat.envMapIntensity; } }
function dropRig(r) { if (r.gm) for (const m of r.gm) m.dispose(); for (const [p] of r.prox) SH.remove(p); for (const o of [r.g, r.rider, r.sled]) o.removeFromParent(); r.scarf.geometry.dispose(); }
/* 발차기: 0.08초에 뻗고 0.2초 버틴 뒤 접는다 */
const kickEnv = t => t < .08 ? t / .08 : t < .28 ? 1 : max(0, 1 - (t - .28) / .16);
function poseKick(r, t) { const k = kickEnv(t); r.kick.visible = k > 0; r.low.visible = k <= 0; if (k > 0) r.kick.scale.set(lerp(.3, 1.28, k), 1, 1); }
async function buildThings(step) {
  const danceMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }), { rm: 1, key: 'dance', vp: 'uniform float uTime;' + DANCE, vm: 'transformed=dance(transformed,modelMatrix[3].x*1.7);' });
  const danceDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); danceDepth.onBeforeCompile = s => { s.uniforms.uTime = U.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;' + DANCE).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed=dance(transformed,modelMatrix[3].x*1.7);'); };
  const drift = driftGeo(), dMat = snowMaterial(0), mesh = (g, m = objMat, lo) => { const x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; if (lo) { x.hi = g; x.lo = lo; } return x; };
  const base = (r, h) => { const m = mesh(drift, dMat); m.scale.set(r, h, r); m.castShadow = false; m.base = 1; return m; }, G = {};
  await step('붕어빵 굽는 중'); for (const k of ['fish', 'duck', 'piano', 'tub', 'ball', 'cow', 'ufo', 'ufoLight']) { G[k] = model(k); G[k + 'L'] = model(k, 1); } G.peng = [model('peng0'), model('peng1')]; G.pengL = [model('peng0', 1), model('peng1', 1)];
  const DC = [null, [['#e8231a', '#1c6fe0'], ['#ffd21f', '#ffffff']], [['#e8231a', '#ffc414'], ['#ffd21f', '#e8231a']]], dye3 = far => DC.map(c => c ? recolor(model('dance', far), c) : model('dance', far)); G.dance = dye3(0); G.danceL = dye3(1); G.ramp = rampGeo(); await step('펭귄 모으는 중');
  const beamM = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 v;varying vec3 n,e;void main(){v=uv;n=normalMatrix*normal;vec4 p=modelViewMatrix*vec4(position,1.);e=p.xyz;gl_Position=projectionMatrix*p;}', fragmentShader: `varying vec2 v;varying vec3 n,e;${GL_MIST}void main(){float f=pow(abs(dot(normalize(n),normalize(e))),1.6);float s=.65+.35*sin(v.y*46.+uTime*9.);float k=texture2D(uNz,vec2(v.x*3.,v.y*.6+uTime*.25)).r;gl_FragColor=vec4(vec3(.35,1.,.82)*f*s*(.45+k)*(.5+.75*v.y)*(1.-fogF(length(e))),.0);gl_FragColor.rgb*=.95;}` }); beamM.blending = THREE.CustomBlending; beamM.blendSrc = THREE.OneFactor; beamM.blendDst = THREE.OneFactor;
  const spotM = beamM.clone(); spotM.uniforms = U; spotM.vertexShader = 'varying vec2 v;varying vec3 e;void main(){v=uv*2.-1.;vec4 p=modelViewMatrix*vec4(position,1.);e=p.xyz;gl_Position=projectionMatrix*p;}'; spotM.fragmentShader = `varying vec2 v;varying vec3 e;${GL_MIST}void main(){float r=length(v);float f=smoothstep(1.,.75,r)*(.45+.55*smoothstep(.7,.95,r))*(.8+.2*sin(r*22.-uTime*10.));gl_FragColor=vec4(vec3(.3,1.,.8)*f*.55*(1.-fogF(length(e))),0.);}`;
  const domeM = patch(new THREE.MeshStandardMaterial({ color: '#9fe8e0', roughness: .04, metalness: 0, transparent: true, opacity: .34, envMapIntensity: 1.6 }), { key: 'dome' }); EDGE.domeM = domeM;
  const make = {
    fish: () => { const g = new THREE.Group(), m = mesh(G.fish, objMat, G.fishL); m.scale.setScalar(1.32); m.rotation.set(0, 0, HX); m.position.y = 1.86; const h = new THREE.Group(); h.add(m); g.add(h, base(1.7, .42)); g.body = h; g.tilt = .8; return g; },
    piano: i => { const g = new THREE.Group(), m = mesh(G.piano, objMat, G.pianoL); m.scale.setScalar(1.5); m.position.y = -.12; m.rotation.set(.05, 0, -.05); const h = new THREE.Group(); h.add(m); g.add(h, base(2.2, .34)); g.body = h; return g; },
    tub: () => { const g = new THREE.Group(), m = mesh(G.tub, objMat, G.tubL); m.scale.setScalar(1.32); m.position.y = -.03; g.add(m, base(1.9, .3)); g.body = m; return g; },
    dance: i => { const g = new THREE.Group(), m = mesh(G.dance[i % 3], danceMat, G.danceL[i % 3]); m.customDepthMaterial = danceDepth; m.frustumCulled = false; g.body = m; g.tilt = 1; g.add(m, base(1.25, .3)); return g; },
    duck: () => { const g = new THREE.Group(), m = mesh(G.duck, objMat, G.duckL); m.scale.setScalar(1.45); m.position.y = -.16; g.add(m, base(1.75, .24)); g.body = m; return g; },
    penguin: i => { const g = new THREE.Group(), m = mesh(G.peng[i % 3 ? 0 : 1], objMat, G.pengL[i % 3 ? 0 : 1]); m.scale.setScalar(1.12); g.add(m); g.body = m; return g; },
    ball: () => { const g = new THREE.Group(), m = mesh(G.ball, objMat, G.ballL); m.position.y = 1.5; g.add(m); g.body = m; return g; },
    ufo: () => { const g = new THREE.Group(), s = new THREE.Group(), a = mesh(G.ufo, objMat, G.ufoL), l = mesh(G.ufoLight, objMat, G.ufoLightL), d = new THREE.Mesh(new THREE.SphereGeometry(1.05, 20, 7, 0, PI * 2, 0, HX), domeM), c = mesh(G.cow, objMat, G.cowL); d.position.y = .62; l.castShadow = false; s.add(a, l, d); s.position.y = 8; const h = 8.2, bm = new THREE.Mesh(new THREE.CylinderGeometry(.72, 1.95, h, 24, 1, true), beamM), sp = new THREE.Mesh(new THREE.CircleGeometry(2.05, 24), spotM); bm.position.y = 7.65 - h / 2; sp.rotation.x = -HX; sp.position.y = .1; bm.renderOrder = 6; sp.renderOrder = 3; d.renderOrder = 7; c.scale.setScalar(.95); g.add(s, bm, sp, c); Object.assign(g, { spot: sp, ship: s, lights: l, cow: c, beam: bm }); return g; },
    ramp: () => { const g = new THREE.Group(), m = mesh(G.ramp, dMat), e = RAMP.w - .75, ln = d => Array.from({ length: 9 }, (_, i) => [d * e, pow(i / 8 * .985, 1.55) * RAMP.h - .005, -i / 8 * .985 * RAMP.l]), dye = { c: '#1556c8', ro: .9, sn: .02 }, q = mesh(G.dye = G.dye || merge([part(tubG(ln(1), .05, 8, 4), dye), part(tubG(ln(-1), .05, 8, 4), dye), part(cylG(.06, .06, e * 2, 8), { p: [0, RAMP.h * .977 - .01, -RAMP.l * .985], r: [0, 0, HX], ...dye })])); q.castShadow = false; g.add(m, q); for (const d of [-1, 1]) { const f = mesh(EDGE.pole.geometry); f.position.set(d * (RAMP.w + .1), .9, -RAMP.l + .1); g.add(f); } return g; }
  };
  addPools(make); Object.assign(GEO, G);
}
