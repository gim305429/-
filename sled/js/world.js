'use strict';
/* 하늘, 산맥, 끝없는 설원, 숲, 시간대 변화 */
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), COL = h => new THREE.Color(h);
const SL = .27, HALF = 11.5, CH = 40, NC = 15;          // 경사, 슬로프 반폭, 지형 조각 길이, 조각 수
const STG = { space: false, lim: 11.5, hw: .3, g: 18, ac: .3, inn: 9.95, off: 0 };   // 지금 스테이지의 규칙(좌우 한계, 충돌 폭, 중력, 공중 조종, 가장자리 안쪽, 코스 위치)
const MP = { on: false, T: 0, ps: [] };                       // 여럿이 타기 상태(multi.js)
const O = { s: 0 };                                      // 떠다니는 원점(무한 거리에서도 정밀도 유지)
const U = {                                              // 모든 셰이더가 공유하는 유니폼
  uTime: { value: 0 }, uSun: { value: V3(0, 1, 0) }, uSunV: { value: V3(0, 1, 0) }, uSunE: { value: COL('#fff') }, uAmbE: { value: COL('#88a') },
  uMist: { value: COL('#ddd') }, uGlow: { value: COL('#fa8') }, uZen: { value: COL('#36c') }, uHor: { value: COL('#eee') }, uStar: { value: 0 }, uAur: { value: 0 }, uDisc: { value: 1 },
  uNz: { value: null }, uBgP: { value: new THREE.Matrix4() }, uUpV: { value: V3(0, 1, 0) }, uFog: { value: 1 }, uDust: { value: 1 }
};
const GL_MIST = `
uniform vec3 uMist,uGlow,uSunV,uSun,uSunE,uAmbE,uUpV;uniform float uTime,uFog;uniform sampler2D uNz;
vec3 mistC(float c){c=max(c,0.);return uMist+uGlow*(.34*pow(c,5.)+.3*pow(c,36.));}
float fogF(float d){float k=d*.00288*uFog;return 1.-exp(-k*k*k-d*.00042*uFog);}
`;
/* 그림자 맵 가장자리를 부드럽게 */
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace('return shadow;', 'vec2 eS=abs(shadowCoord.xy-.5)*2.;return mix(shadow,1.,smoothstep(.82,1.,max(eS.x,eS.y)));');

{
  const C = THREE.ShaderChunk, s = C.shadowmap_pars_fragment, a = s.indexOf('shadow = (', s.indexOf('SHADOWMAP_TYPE_PCF_SOFT')), b = s.indexOf(') * ( 1.0 / 9.0 );', a) + 18, T = (x, y) => `texture2DCompare(shadowMap,uv+vec2(${x}.*dx,${y}.*dy),shadowCoord.z)`;
  C.shadowmap_pars_fragment = s.slice(0, a) + `{float c0=${T(0, 0)},c1=${T(1, 0)},c2=${T(0, 1)},c3=${T(1, 1)},k0=${T(-1, -1)},k1=${T(2, -1)},k2=${T(-1, 2)},k3=${T(2, 2)},sum=c0+c1+c2+c3+k0+k1+k2+k3;
if(sum<.5)shadow=0.;else if(sum>7.5)shadow=1.;else shadow=(c0+c1+c2+c3+mix(${T(-1, 0)},${T(2, 0)},f.x)+mix(${T(-1, 1)},${T(2, 1)},f.x)+mix(${T(0, -1)},${T(0, 2)},f.y)+mix(${T(1, -1)},${T(1, 2)},f.y)+mix(mix(k0,k1,f.x),mix(k2,k3,f.x),f.y))*(1./9.);}` + s.slice(b);
}
/* 꺼져 있거나 닿지 않는 조명은 계산을 건너뛴다(결과는 같다) */
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(/RE_Direct\( directLight/g, 'if(directLight.visible)RE_Direct( directLight');

const GL_FOG = `{float fd=length(vViewPosition);vec3 vd=-vViewPosition/fd;gl_FragColor.rgb=mix(gl_FragColor.rgb,mistC(dot(vd,uSunV)),fogF(fd));}`;
/* 표준 재질에 안개, 미세 요철, 쌓인 눈을 더한다 */
function patch(m, o = {}) {
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, o.u || {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vOP;${o.rm ? 'attribute vec4 rm;varying vec4 vRM;' : ''}${o.vp || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvOP=position;${o.rm ? 'vRM=rm;' : ''}${o.vm || ''}`);
    let f = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vOP;${o.rm ? 'varying vec4 vRM;uniform float uDust;' : ''}${GL_MIST}
float hh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 bmp(vec3 N,vec3 P,float h){vec3 a=dFdx(P),b=dFdy(P),r1=cross(b,N),r2=cross(N,a);float d=dot(a,r1);return normalize(abs(d)*N-sign(d)*(dFdx(h)*r1+dFdy(h)*r2));}
${o.fp || ''}`);
    if (o.rm) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
roughnessFactor=vRM.x;metalnessFactor=vRM.y;
{float vz=length(vViewPosition),dt=smoothstep(26.,5.,vz);vec3 q=vOP*uDet;
 float h=0.;if(dt>0.)h=(n3(q*46.)*.6+n3(q*110.)*.4)*.0035*vRM.x*dt/uDet;normal=bmp(normal,-vViewPosition,h);
 float n=n3(q*9.)*.6+n3(q*31.)*.4;roughnessFactor=clamp(roughnessFactor+(n-.5)*.22,.05,1.);diffuseColor.rgb*=.9+.2*n;
 float up=dot(normal,uUpV),sn=smoothstep(.62-vRM.w*.42,.8-vRM.w*.34,up+(n-.5)*.5)*step(.02,vRM.w)*uDust;
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.88,.92,.98),sn);roughnessFactor=mix(roughnessFactor,.85,sn);metalnessFactor*=1.-sn;totalEmissiveRadiance+=vColor*vRM.z*(1.-sn);}
${o.fm || ''}`); else if (o.fm) f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + o.fm);
    if (o.rm) sh.uniforms.uDet = { value: o.det || 1 }, f = f.replace('varying vec4 vRM;', 'varying vec4 vRM;uniform float uDet;');
    if (o.fa) f = f.replace('#include <alphatest_fragment>', o.fa + '\n#include <alphatest_fragment>');
    if (o.nf) f = f.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
    if (o.fl) f = f.replace('#include <opaque_fragment>', o.fl + '\n#include <opaque_fragment>');
    sh.fragmentShader = f.replace('#include <fog_fragment>', GL_FOG + (m.transparent ? '' : 'gl_FragColor.a=0.;'));
  };
  m.customProgramCacheKey = () => o.key || 'std' + (o.rm ? 1 : 0) + (o.det || 1); return m;
}

/* ---------- 시간대: 황금빛 아침 > 한낮 > 노을 > 오로라 밤 > 새벽 ---------- */
const DAYLEN = 3800;
const KEYS = [
  // p, 고도, 방위, 태양색, 세기, 천정, 지평선, 광채, 광채세기, 안개, 하늘빛, 땅빛, 반구세기, 별, 오로라, 노출
  [0, 13.5, -25, '#ffcb94', 6.6, '#1f5db4', '#f3d6b0', '#ff9a4d', .95, '#cdd0d9', '#93abd8', '#ccd0da', 1.7, 0, 0, 1],
  [.17, 28, -25, '#fff0da', 5.6, '#1b58b8', '#b9d3ee', '#ffe2b4', .45, '#cfdff0', '#9ab5e0', '#d4dce8', 1.8, 0, 0, .94],
  [.36, 12, -25, '#ffbd7e', 6, '#2f5f9f', '#f3cfa6', '#ff944a', 1.1, '#e2c9bb', '#8fa3d0', '#cfc6cf', 1.65, 0, 0, 1],
  [.5, 6, -25, '#ff9561', 5.2, '#2f4a80', '#efab84', '#ff7238', 1.15, '#b3a0a6', '#7f8cba', '#a7a0ac', 1.45, .05, 0, 1.08],
  [.57, -3, -25, '#ff6a4a', 0, '#15244a', '#75718f', '#b0605e', .4, '#5b6682', '#6f84b2', '#78819a', 1.9, .5, .2, 1.45],
  [.64, 24, 27, '#b9ccf2', 1.75, '#060c1d', '#1c2c4c', '#3a5278', .5, '#1f2b43', '#4d6596', '#3c4961', 1, 1, 1, 1.5],
  [.84, 34, 27, '#b9ccf2', 1.75, '#060c1d', '#1c2c4c', '#3a5278', .5, '#1f2b43', '#4d6596', '#3c4961', 1, 1, 1, 1.5],
  [.9, -3, -25, '#ff9a78', 0, '#12224a', '#6d7698', '#b0707a', .35, '#5b6784', '#6f86b4', '#7a849a', 1.8, .5, .2, 1.4],
  [.95, 6, -25, '#ff9c78', 4.4, '#335596', '#f4b7a2', '#ff7f5a', 1, '#caa9b2', '#7b8bd0', '#b7a8bc', 1.5, 0, 0, 1.05],
];
const KC = KEYS.map(k => k.map(v => typeof v === 'string' ? COL(v) : v));
const sunLight = new THREE.DirectionalLight('#fff', 5), hemi = new THREE.HemisphereLight('#fff', '#fff', 1), lamp = new THREE.SpotLight('#ffe6bd', 0, 150, .62, 1, 1.5);
const env = { exp: 1, night: 0, dir: V3() };
function setPhase(p) {
  p = ((p % 1) + 1) % 1; let i = KC.length - 1; while (i > 0 && KC[i][0] > p) i--;
  const a = KC[i], b = KC[(i + 1) % KC.length], e = i + 1 < KC.length ? b[0] : 1, t = clamp((p - a[0]) / (e - a[0]), 0, 1), L = k => lerp(a[k], b[k], t), C = (k, o) => o.copy(a[k]).lerp(b[k], t);
  const az = (a[4] > b[4] ? a : b)[2], el = a[2] === b[2] ? L(1) : (a[4] > b[4] ? a : b)[1], A = az * PI / 180, E = el * PI / 180;
  env.dir.set(sin(A) * cos(E), sin(E), -cos(A) * cos(E)); U.uSun.value.copy(env.dir);
  C(3, sunLight.color); sunLight.intensity = L(4); C(5, U.uZen.value); C(6, U.uHor.value); C(7, U.uGlow.value).multiplyScalar(L(8)); C(9, U.uMist.value); C(10, hemi.color); C(11, hemi.groundColor); hemi.intensity = L(12);
  U.uStar.value = L(13); U.uAur.value = L(14); env.exp = L(15); env.night = sst(.2, 1, L(14)); U.uDisc.value = sunLight.intensity / 6;
  U.uSunE.value.copy(sunLight.color).multiplyScalar(sunLight.intensity / PI); U.uAmbE.value.copy(hemi.color).lerp(hemi.groundColor, .35).multiplyScalar(hemi.intensity / PI);
  lamp.intensity = env.night * 300;
}

/* ---------- 배경 장면: 하늘 + 운해 + 산맥 ---------- */
const bg = new THREE.Scene(), BG = {};
const GL_VS = (v, m, z) => `varying vec3 vW${v};uniform mat4 uBgP;void main(){vW=position;${m}
#ifdef INWORLD
gl_Position=uBgP*vec4(mat3(viewMatrix)*position,1.);${z}
#else
gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
#endif
}`;
/* 반사용 환경맵을 구운 뒤, 배경을 본 장면으로 옮겨 맨 나중에 빈 픽셀만 칠한다 */
function bgIntoWorld(gl) {
  gl.depthRange(0, .9); [BG.mtn, BG.sky].forEach((m, i) => { m.material.defines = { INWORLD: 1 }; m.material.depthTest = true; m.material.needsUpdate = true; m.renderOrder = 100 + i; m.onBeforeRender = () => gl.depthRange(.9, 1); m.onAfterRender = () => gl.depthRange(0, .9); world.add(m); });
}
const _d = new THREE.Vector3();
function updateBg(cam) {
  const p = U.uBgP.value.copy(cam.projectionMatrix).elements, n = 500, f = 40000; p[10] = -(f + n) / (f - n); p[14] = -2 * f * n / (f - n);
  /* 화면에 들어오는 방위의 산맥만 */
  let a = 9, b = -9; const t = Math.tan(cam.fov * PI / 360); for (let i = 0; i < 9; i++) { if (i === 4) continue; _d.set((i % 3 - 1) * t * cam.aspect, (floor(i / 3) - 1) * t, -1).applyQuaternion(cam.quaternion); const z = atan2(_d.x, -_d.z); a = min(a, z); b = max(b, z); }
  const { na, col } = BG; if (b - a > 3) { a = -9; b = 9; } const q = x => (x + 2.1) / 4.2 * (na - 1), i0 = clamp(floor(q(a - .05)), 0, na - 1), i1 = clamp(ceil(q(b + .05)), 0, na - 1); BG.mtn.geometry.setDrawRange(col[i0], col[i1] - col[i0]);
}
function buildSky() {
  const m = new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false, depthTest: false, vertexShader: GL_VS('', '', 'gl_Position.z=gl_Position.w;'), fragmentShader: `
varying vec3 vW;${GL_MIST}uniform vec3 uZen,uHor;uniform float uStar,uAur,uDisc;
float fb(vec2 p){return texture2D(uNz,p).r*.55+texture2D(uNz,p*2.7+.3).g*.3+texture2D(uNz,p*7.3).b*.15;}
void main(){vec3 d=normalize(vW);float y=d.y,c=dot(d,uSun);
 vec3 col=mix(uHor,uZen,pow(smoothstep(-.03,.6,y),.5));
 float c0=max(c,0.);col+=uGlow*(.28*pow(c0,4.)*exp(-max(y,0.)*3.)+.35*pow(c0,24.)+.8*pow(c0,220.));
 if(uStar>.01&&y>-.05){vec3 q=d*170.;vec3 g=floor(q);vec3 r=fract(sin(vec3(dot(g,vec3(127.1,311.7,74.7)),dot(g,vec3(269.5,183.3,246.1)),dot(g,vec3(113.5,271.9,124.6))))*43758.5453);
  float s=smoothstep(.22,.0,length(fract(q)-.25-r*.5))*step(.985,r.x);col+=uStar*s*(1.+3.*r.y)*mix(vec3(.7,.8,1.),vec3(1.,.9,.75),r.z)*smoothstep(-.02,.2,y);
  col+=uStar*vec3(.05,.065,.12)*pow(fb(d.xy*.4+d.z*.2),2.)*smoothstep(0.,.4,y);}
 if(uAur>.01&&y>.02){vec3 a=vec3(0.);for(int i=0;i<18;i++){float f=float(i)/18.;vec2 p=d.xz/(y+.16)*(1.+f*.55);
   float w=texture2D(uNz,p*vec2(.035,.075)+vec2(uTime*.0025,.13)).r+.35*(texture2D(uNz,p*.14+uTime*.004).g-.5);
   float r=smoothstep(.075,.0,abs(w-.52))*(.55+.45*texture2D(uNz,p*vec2(.9,.12)+uTime*.012).b);a+=mix(vec3(.08,.95,.5),vec3(.5,.2,.95),smoothstep(.1,1.,f))*r*(1.-f)*(1.-f*.3);}
  col+=uAur*a*.115*smoothstep(.02,.22,y)*smoothstep(.95,.4,y);}
 if(y>.0){vec2 p=d.xz/(y+.1);float n=fb(p*vec2(.09,.034)+vec2(uTime*.0009,.2))+.25*(fb(p*vec2(.5,.12)+.7)-.5);float k=smoothstep(.55,.86,n)*smoothstep(.0,.2,y);
  col=mix(col,uHor*.55+uAmbE*.5+uGlow*.6*pow(c0,3.)+uSunE*.16,k*.72*(1.-uAur*.75));}
 vec3 mc=mistC(c);
 col=mix(mc,col,smoothstep(-.015,.11,y));
 if(y<.02){float t=.16/max(-y,.006);vec2 p=d.xz*t;float n=fb(p*.13+uTime*.0012),n2=fb(p*.13+uSun.xz*.02+uTime*.0012);float f=smoothstep(.0,-.12,y);
  vec3 sea=mc*(.9+(n-n2)*3.4*(1.-uAur*.5)+(n-.5)*.7);col=mix(col,sea,f*.85);}
 float dsk=smoothstep(.99982,.99994,c);col+=uSunE*uDisc*dsk*26.*step(-.02,uSun.y);
 if(uStar>.6){float mo=smoothstep(.99955,.99966,c);col=mix(col,vec3(1.9,2.,2.2)*(.75+.4*texture2D(uNz,d.xy*9.).r),mo*uAur);}
 gl_FragColor=vec4(col,1.);}` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(18000, 48, 32), m); s.frustumCulled = false; s.renderOrder = -10; bg.add(s); BG.sky = s;
}
function buildMountains(hi) {
  const na = hi ? 620 : 380, nr = hi ? 96 : 64, a0 = -2.1, a1 = 2.1, P = new Float32Array(na * nr * 3), H = new Float32Array(na * nr);
  const ridge = (x, z) => { let a = .5, f = 1, v = 0, w = 1; for (let o = 0; o < 7; o++) { let n = 1 - abs(nz2(x * f + o * 17.3, z * f - o * 9.1)); n *= n * w; w = clamp(n * 1.7, 0, 1); v += n * a; f *= 2.05; a *= .49; } return v; };
  for (let j = 0; j < nr; j++) for (let i = 0; i < na; i++) {
    const A = lerp(a0, a1, i / (na - 1)), r = 1700 * pow(8.2, j / (nr - 1)), x = sin(A) * r, z = -cos(A) * r, k = j * na + i;
    const near = sst(1700, 3600, r), open = lerp(1, .42, exp(-pow((A + .12) / .3, 2)) * sst(9500, 5000, r));
    const h = -1250 + (ridge(x / 3100 + 3.7, z / 3100 + 1.2) * 3300 * open + nz2(x / 5200, z / 5200) * 420) * near;
    P[k * 3] = x; P[k * 3 + 1] = h; P[k * 3 + 2] = z; H[k] = h;
  }
  const I = [], el = k => P[k * 3 + 1] / hypot(P[k * 3], P[k * 3 + 2]), all = [], col = BG.col = []; for (let j = 0; j < nr - 1; j++) for (let i = 0; i < na - 1; i++) { const k = j * na + i; all.push(k, k + 1, k + na, k + 1, k + na + 1, k + na); }
  /* 산맥은 늘 원점에서만 보므로, 앞 능선에 완전히 가려진 면은 처음부터 뺀다 */
  for (let i = 0; i < na - 1; i++) { let occ = -9; col.push(I.length); for (let j = 0; j < nr - 1; j++) { const k = j * na + i, a = el(k), b = el(k + 1), c = el(k + na), d = el(k + na + 1); occ = max(occ, min(a, b)); if (max(a, b, c, d) > occ - .0004) I.push(k, k + 1, k + na, k + 1, k + na + 1, k + na); } } col.push(I.length);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(all); g.computeVertexNormals(); g.setIndex(I); BG.na = na;
  const m = new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, vertexShader: GL_VS(',vN', 'vN=normal;', ''), fragmentShader: `
varying vec3 vW,vN;${GL_MIST}
void main(){vec3 N=normalize(vN);if(N.y<0.)N=-N;float r=length(vW);vec3 d=vW/r;
 vec4 a=texture2D(uNz,vW.xz/900.),b=texture2D(uNz,vW.xz/230.+.4),e=texture2D(uNz,vec2(vW.x+vW.z,vW.y*1.6)/520.);
 vec3 n=normalize(N+vec3(a.r-.5,0.,a.g-.5)*.9+vec3(b.b-.5,0.,b.g-.5)*.8);
 float st=N.y+(a.b-.5)*.22+(e.r-.5)*.3;float sn=smoothstep(.52,.68,st);
 vec3 rock=mix(vec3(.10,.10,.115),vec3(.24,.215,.2),e.g)*(.6+.8*b.r);vec3 al=mix(rock,vec3(.86,.9,.97),sn);
 float l=max(dot(n,uSun),0.)*smoothstep(-.06,.22,dot(N,uSun));
 vec3 c=al*(uSunE*l+uAmbE*(.55+.5*n.y));
 float hz=1.-exp(-r/15500.*(1.+.9*exp(-max(vW.y+500.,0.)/420.)));vec3 m=mistC(dot(d,uSun));c=mix(c,m*vec3(.9,.95,1.03),hz);
 float w=(texture2D(uNz,vW.xz/2600.+uTime*.0006).r-.5)*420.;c=mix(m,c,smoothstep(-760.,-300.,vW.y+w));
 gl_FragColor=vec4(c,1.);}` });
  const M = new THREE.Mesh(g, m); M.frustumCulled = false; bg.add(M); BG.mtn = M;
}

/* ---------- 지형 ---------- */
const cx = s => { const k = sst(60, 320, s), q = s + STG.off; return k ? k * (nz1(q / 190, 3) * 30 + nz1(q / 83, 7) * 6) : 0; };
const und = s => { const k = sst(30, 220, s), q = s + STG.off; return k ? k * (nz1(q / 64, 11) * 1.8 + nz1(q / 27, 12) * .3) : 0; };
function Hc(x, s, c, b) {
  const a = abs(x - c), o = sst(11, 19, a); let h = b + nz2(x / 5, s / 7) * .05 + nz2(x / 13, s / 15) * .15;
  if (o > 0) { h += o * (1.25 + nz2(x / 6 + 40, s / 6) * .42 + nz2(x / 2.3, s / 2.3) * .09); const q = max(0, a - 17) / 150; h += pow(q, 1.45) * 66 + nz2(x / 38, s / 44) * 6 * sst(20, 70, a); }
  return h;
}
const Hrel = (x, s) => STG.space ? Hice(x - cx(s)) + und(s) : Hc(x, s, cx(s), und(s));               // 기본 경사를 뺀 높이
const Yo = s => -SL * (s - O.s);                               // 원점 기준 기본 경사 높이
const gy = (x, s) => Hrel(x, s) + Yo(s);
const world = new THREE.Scene(), chunks = [], GX = 56, GS = 28;
let snowMat, objMat, treeMat, leafTex;

function snowMaterial(piste, extra = {}) {
  return patch(new THREE.MeshStandardMaterial({ color: '#fff', roughness: .8, ...extra }), {
    key: 'snow' + piste, u: { tGrain: { value: snowMaterial.grain }, tPiste: { value: snowMaterial.piste } },
    vp: `varying vec2 vS;varying float vUo,vAO;varying vec3 vWN;${piste ? 'attribute vec3 su;' : ''}`,
    vm: piste ? 'vS=vec2(position.x,su.x);vUo=su.y;vAO=su.z;vWN=normal;' : 'vec4 wp0=modelMatrix*vec4(position,1.);vS=vec2(wp0.x,-wp0.z);vUo=60.;vAO=1.;vWN=normalize(mat3(modelMatrix)*normal);',
    fp: `varying vec2 vS;varying float vUo,vAO;varying vec3 vWN;uniform sampler2D tGrain,tPiste;
vec3 h33(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}`,
    fm: `float dist=length(vViewPosition);vec4 nA=texture2D(uNz,vS/40.),nB=texture2D(uNz,vS/8.+.37);
float pis=1.-smoothstep(10.4,12.1,abs(vUo)+(nA.r-.5)*5.);
{vec4 gt=texture2D(tGrain,vS/2.5);vec3 g=gt.xyz*2.-1.,g2=texture2D(tGrain,vS/20.+.2).xyz*2.-1.;vec4 pt=texture2D(tPiste,vec2(vUo/26.+.5,vS.y/80.));vec3 pn=pt.xyz*2.-1.;
 vec2 t=g.xy*mix(.85,.3,pis)+g2.xy*mix(1.15,.3,pis)+pn.xy*1.25*pis;
 vec3 Nw=normalize(vWN),Tw=normalize(vec3(1,0,0)-Nw*Nw.x),Bw=cross(Nw,Tw);normal=normalize((viewMatrix*vec4(normalize(Nw+Tw*t.x+Bw*t.y),0.)).xyz);
 float cav=(pt.a-.5)*.5*pis+(gt.a-.5)*.16;
 diffuseColor.rgb=vec3(.90,.93,.97)*(1.+cav*.55)*(.95+.1*nB.g)*mix(1.,vAO,.85);diffuseColor.rgb*=mix(vec3(1.),vec3(.965,.985,1.),pis);roughnessFactor=mix(.72,.56,pis)+.12*(nB.r-.5);}`,
    fl: `{float lod=max(0.,floor(log2(max(dist,1.)*.62))),fq=150./exp2(lod);vec2 q=vS*fq,c=floor(q);vec3 r=h33(c+lod*17.);vec3 hv=normalize(uSunV+normalize(vViewPosition));
 vec3 mn=normalize(normal+(r-.5)*1.5);float gl=smoothstep(.9945,.9995,dot(mn,hv))*smoothstep(.42,.1,length(fract(q)-.3-r.yz*.4));
 float lit=smoothstep(.06,.3,dot(reflectedLight.directDiffuse,vec3(.33))/max(dot(uSunE,vec3(.33)),.02));outgoingLight+=uSunE*gl*lit*(7.+16.*r.x)*exp(-dist*.02);
 float sss=pow(max(dot(-normalize(vViewPosition),uSunV),0.),5.);outgoingLight+=uSunE*vec3(1.,.8,.62)*sss*.07*lit;}`
  });
}
/* 지형 삼각형 목록: 1은 가까운 조각, 2는 한 칸씩 건너뛴 먼 조각 */
const _ci = {}; function chunkIdx(q) { if (_ci[q]) return _ci[q]; const I = [], nx = GX + 1; for (let j = 0; j < GS; j += q) for (let i = 0; i < GX; i += q) { const k = j * nx + i, d = q * nx; I.push(k, k + q, k + d, k + q, k + d + q, k + d); } return _ci[q] = new THREE.BufferAttribute(new Uint16Array(I), 1); }
function makeChunk() {
  const nx = GX + 1, ns = GS + 1, g = new THREE.BufferGeometry(), n = nx * ns;
  for (const [k, c] of [['position', 3], ['normal', 3], ['su', 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * c), c).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(chunkIdx(1)); g.boundingSphere = new THREE.Sphere(V3(0, 10, -20), 215);
  const m = new THREE.Mesh(g, snowMat); m.receiveShadow = true; world.add(m); return { mesh: m, idx: -99, trees: [], cols: [] };
}
const uCol = i => { const t = i / GX * 2 - 1; return t * (14 + 158 * pow(abs(t), 2.5)); };
/* 지형 조각 채우기: 한 줄씩 진행해서 여러 프레임에 나눌 수 있다 */
const _rowT = [];
function* fillChunk(ch, idx) {
  const s0 = idx * CH, R = rng(idx * 7919 + 13), G3 = ch.mesh.geometry.attributes, P = G3.position.array, N = G3.normal.array, S = G3.su.array, nx = GX + 1, trees = [];
  for (let i = 0; i < 92; i++) {
    const side = R() < .5 ? -1 : 1, a = 14.6 + pow(R(), 1.55) * 118, s = s0 + R() * CH, sc = lerp(.5, 1.32, pow(R(), .8)) * (a < 19 ? .8 : 1), v = floor(R() * 3), ry = R() * 6.28;
    if (s < 26 && a < 24 || nz2(a * side / 17 + 9, s / 21) < -.18 && a < 80) continue; const x = cx(s) + side * a;
    trees.push({ x, s, y: Hrel(x, s) - SL * (s - s0), sc, v, ry, t: R(), d: 0 });
  }
  const near = trees.filter(t => abs(t.x - cx(t.s)) < 70); yield;
  for (let j = 0; j <= GS; j++) {
    const s = s0 + j * CH / GS, e = .5, r0 = [cx(s), und(s)], r1 = [cx(s + e), und(s + e)], r2 = [cx(s - e), und(s - e)]; _rowT.length = 0; for (const t of near) if (abs(t.s - s) < 5 * t.sc) _rowT.push(t);
    for (let i = 0; i < nx; i++) {
      const u = uCol(i), x = r0[0] + u, k = j * nx + i, h = Hc(x, s, r0[0], r0[1]), dx = (Hc(x + e, s, r0[0], r0[1]) - Hc(x - e, s, r0[0], r0[1])) / (2 * e), ds = (Hc(x, s + e, r1[0], r1[1]) - Hc(x, s - e, r2[0], r2[1])) / (2 * e) - SL, l = 1 / hypot(dx, 1, ds);
      P[k * 3] = x; P[k * 3 + 1] = h - SL * (s - s0); P[k * 3 + 2] = -(s - s0); N[k * 3] = -dx * l; N[k * 3 + 1] = l; N[k * 3 + 2] = ds * l;
      let ao = 1; if (abs(u) > 11 && abs(u) < 75) for (const t of _rowT) { const q = (t.x - x) ** 2 + (t.s - s) ** 2, w = 5 * t.sc * t.sc; if (q < w * 5) ao *= 1 - .5 * exp(-q / w); }
      S[k * 3] = (((idx % 16) + 16) % 16) * CH + (s - s0); S[k * 3 + 1] = u; S[k * 3 + 2] = max(ao, .3);
    }
    yield;
  }
  G3.position.needsUpdate = G3.normal.needsUpdate = G3.su.needsUpdate = true; ch.mesh.geometry.boundingSphere.center.x = cx(s0 + 20); ch.trees = trees; ch.idx = idx; ch.mesh.visible = true;
}
const JOB = { it: null };
function updateChunks(s, all, dt = .016) {
  const a = floor(s / CH) - 1; if (all) JOB.it = null;
  const next = () => { for (let i = a; i <= a + NC; i++) { let has = false; for (const c of chunks) if (c.idx === i) { has = true; break; } if (has) continue; for (const c of chunks) if (c.idx < a || c.idx > a + NC) { c.idx = -99; c.mesh.visible = false; c.trees = []; return JOB.it = fillChunk(c, i); } } return null; };
  if (all) while (next()) while (!JOB.it.next().done); else if (JOB.it || next()) for (let n = clamp(ceil(dt * 260), 3, 42); n--;) if (JOB.it.next().done) { JOB.it = null; break; }
  if (all) JOB.it = null; chunks.sort((p, q) => p.idx - q.idx);
  for (const c of chunks) { c.mesh.position.set(0, Yo(c.idx * CH), -(c.idx * CH - O.s)); c.mesh.geometry.index = chunkIdx(c.idx * CH - s > 130 ? 2 : 1); }
}

/* ---------- 눈 덮인 전나무 ---------- */
function leafAtlas() {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }), R = rng(5); g.lineCap = 'round';
  const greens = ['#16271d', '#1e3525', '#29462f', '#35563a', '#456845'], needle = (x, y, a, l) => { g.strokeStyle = greens[floor(R() * 5)]; g.lineWidth = 1.6 + R() * 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + cos(a) * l, y + sin(a) * l); g.stroke(); };
  const twig = (x, y, a, L, dens, side) => { const n = floor(L / dens); for (let i = 0; i <= n; i++) { const t = i / n, px = x + cos(a) * L * t, py = y + sin(a) * L * t, l = lerp(23, 10, t) * (.7 + R() * .6); for (const d of side ? [side] : [-1, 1]) needle(px, py, a + d * (.55 + R() * .55), l); needle(px, py, a + (R() - .5) * .5, l * .8); } };
  const blob = (x, y, r) => { const q = g.createRadialGradient(x - r * .2, y - r * .25, r * .1, x, y, r); q.addColorStop(0, '#fdfeff'); q.addColorStop(.62, '#edf3fa'); q.addColorStop(1, '#c2d2e6'); g.fillStyle = q; g.beginPath(); for (let i = 0; i <= 9; i++) { const a = i / 9 * 2 * PI, k = r * (.78 + R() * .34); i ? g.lineTo(x + cos(a) * k, y + sin(a) * k) : g.moveTo(x + cos(a) * k, y + sin(a) * k); } g.fill(); };
  g.save(); g.beginPath(); g.rect(0, 0, 512, 512); g.clip();
  twig(256, 508, -PI / 2, 486, 4, 0);                                   // 위에서 본 가지
  const tw = []; for (let i = 0; i < 26; i++) { const t = i / 26, y = 496 - t * 440, L = (1 - pow(abs(t - .22) / .85, 1.5)) * 212 + 18, d = i % 2 ? 1 : -1, a = -PI / 2 + d * (1.12 - t * .42); tw.push([y, a, L]); twig(256, y, a, L, 4.5, 0); }
  for (const [y, a, L] of tw) { const n = floor(L / 11); for (let i = 0; i < n; i++) if (R() < .93) { const t = i / n; blob(256 + cos(a) * L * t * .94 + (R() - .5) * 8, y + sin(a) * L * t * .94 + (R() - .5) * 8, lerp(18, 8, t) * (.7 + R() * .6)); } }
  for (let y = 500; y > 30; y -= 9) blob(256 + (R() - .5) * 12, y, lerp(7, 19, y / 512) * (.75 + R() * .5)); g.restore();
  g.save(); g.beginPath(); g.rect(512, 0, 512, 512); g.clip();           // 옆에서 본 가지: 왼쪽=아래, 오른쪽=위
  const X = 512 + 285; for (let y = 508; y > 14; y -= 3.2) { const t = 1 - y / 512, L = lerp(120, 30, t) * (.45 + R() * .8); twig(X, y, PI + .25 + R() * 1.1, L, 5, 0); } twig(X, 508, -PI / 2, 490, 4, 0);
  for (let y = 504; y > 20; y -= 7) { const r = lerp(12, 34, y / 512) * (.75 + R() * .5); blob(X + r * .55 + (R() - .5) * 6, y, r); if (R() < .35) blob(X - 26 - R() * 46, y, r * .42); } g.restore();
  const px = g.getImageData(0, 0, W, H).data, d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = ((H - 1 - y) * W + x) * 4, o = (y * W + x) * 4, a = px[i + 3] / 255; d[o] = lerp(96, px[i], a); d[o + 1] = lerp(112, px[i + 1], a); d[o + 2] = lerp(112, px[i + 2], a); d[o + 3] = px[i + 3]; }
  const t = dataTex(d, W, H, true); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; return t;
}
function treeGeo(seed, hi) {
  const R = rng(seed), P = [], N = [], T = [], I = [], C = [], lv = hi ? 17 : 13, Q = new THREE.Quaternion();
  const card = (org, dir, up, L, w, u0, c0) => {                          // 끝으로 갈수록 처지는 띠
    const b = P.length / 3, sd = V3().crossVectors(dir, up).normalize();
    for (let i = 0; i <= 3; i++) { const t = i / 3, c = org.clone().addScaledVector(dir, L * t); c.y -= t * t * L * .24;
      for (let k = 0; k < 2; k++) { const q = c.clone().addScaledVector(u0 ? up : sd, (k - .5) * w * (u0 ? 1 : lerp(.8, 1, t))); if (u0) q.addScaledVector(up, -w * .06); P.push(q.x, q.y, q.z); const o = V3(q.x, 0, q.z).normalize(); const n = V3(o.x * .62, .62 + (u0 && k ? .3 : 0), o.z * .62).normalize(); N.push(n.x, n.y, n.z); T.push(u0 + (k ? .498 : .002), t * .99 + .005); const s = lerp(.45, 1, t) * c0; C.push(s, s, s); } }
    for (let i = 0; i < 3; i++) { const k = b + i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  };
  /* 가지 위에 두툼하게 얹힌 눈 */
  const pad = (org, dir, up, L, w, h) => { const b = P.length / 3, sd = V3().crossVectors(dir, up).normalize(), a0 = .2 + R() * .14, a1 = .84 + R() * .12, nl = hi ? 4 : 3; for (let i = 0; i <= nl; i++) { const t = i / nl, a = lerp(a0, a1, t), e = sin(PI * clamp(t * .92 + .04, 0, 1)); for (let k = 0; k < 4; k++) { const q = (k / 3 - .5) * 2, r = (1 - q * q) * e, jj = .55 + R() * .8, p = org.clone().addScaledVector(dir, L * a).addScaledVector(sd, q * w * (.35 + .65 * e) * lerp(.7, 1.05, 1 - t) * jj).addScaledVector(up, (r * h - .035) * jj); p.y -= a * a * L * .24; P.push(p.x, p.y, p.z); const n = up.clone().addScaledVector(sd, q * .95).addScaledVector(dir, (t - .45) * 1.3).normalize(); N.push(n.x, n.y, n.z); T.push(.25, .3); const c = 1.78 + .22 * r; C.push(c, c, c); } } for (let i = 0; i < nl; i++) for (let k = 0; k < 3; k++) { const o = b + i * 4 + k; I.push(o, o + 1, o + 4, o + 1, o + 5, o + 4); } };
  for (let l = 0; l < lv; l++) {
    const t = l / (lv - 1), y = lerp(1.05, 9.35, pow(t, .92)), Rr = (1 - pow(t, 1.12)) * 2.75 + .32, n = max(3, round(lerp(hi ? 8 : 6, 3, t))), dr = lerp(-.42, .5, pow(t, 1.4)), off = R() * 6;
    for (let i = 0; i < n; i++) { const a = off + i / n * 2 * PI + (R() - .5) * .5, L = Rr * (.78 + R() * .42), d = V3(cos(a), dr + (R() - .5) * .22, sin(a)).normalize(), up = V3(0, 1, 0).addScaledVector(d, -d.y).normalize(), o = V3(0, y + (R() - .5) * .3, 0); card(o, d, up, L, L * .92, 0, 1); card(o, d, up, L * .97, L * .5, .5, .95); if (R() < .8) pad(o, d, up, L, L * (.1 + R() * .11), .06 + L * (.06 + R() * .07)); }
  }
  for (let i = 0; i < 3; i++) { const a = i * 2.1; card(V3(0, 8.9, 0), V3(cos(a) * .06, 1, sin(a) * .06).normalize(), V3(cos(a), 0, sin(a)), 1.25, .75, .5, 1); }
  const b = P.length / 3; for (let j = 0; j < 2; j++) for (let i = 0; i <= 6; i++) { const a = i / 6 * 2 * PI, r = j ? .04 : .2; P.push(cos(a) * r, j ? 8.5 : -.6, sin(a) * r); N.push(cos(a), 0, sin(a)); T.push(.25, .5); C.push(.11, .075, .05); } for (let i = 0; i < 6; i++) I.push(b + i, b + i + 7, b + i + 1, b + i + 1, b + i + 7, b + i + 8);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
/* 가까운 나무: 넓은 가지판과 눈 덩어리만으로 만든 가벼운 나무(약 400면) */
function treeLite(seed) {
  const R = rng(seed), P = [], N = [], T = [], I = [], C = [], lv = 11;
  const card = (o, d, up, L, w, side, c0) => { const b = P.length / 3, sd = V3().crossVectors(d, up).normalize(); for (let i = 0; i <= 2; i++) { const t = i / 2, c = o.clone().addScaledVector(d, L * t); c.y -= t * t * L * .26; for (let k = 0; k < 2; k++) { const q = c.clone().addScaledVector(side ? up : sd, (k - .5) * w * (side ? 1 : lerp(.85, 1, t))); if (side) q.addScaledVector(up, -w * .08); P.push(q.x, q.y, q.z); const n = V3(q.x, 0, q.z).normalize().multiplyScalar(.62); n.y = .62 + (side && k ? .3 : 0); n.normalize(); N.push(n.x, n.y, n.z); T.push((side ? .5 : 0) + (k ? .498 : .002), t * .99 + .005); const s = lerp(.5, 1, t) * c0; C.push(s, s, s); } } for (let i = 0; i < 2; i++) { const k = b + i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } };
  const pad = (o, d, up, L, w, h) => { const b = P.length / 3, sd = V3().crossVectors(d, up).normalize(); for (let i = 0; i <= 2; i++) { const a = [.16, .56, .97][i], e = [.45, 1, .3][i]; for (let k = -1; k <= 1; k++) { const p = o.clone().addScaledVector(d, L * a).addScaledVector(sd, k * w * e * (.8 + R() * .4)).addScaledVector(up, (k ? -.03 : h * e)); p.y -= a * a * L * .26; P.push(p.x, p.y, p.z); const n = up.clone().addScaledVector(sd, k * .95).addScaledVector(d, (i - 1) * .7).normalize(); N.push(n.x, n.y, n.z); T.push(.25, .3); const c = k ? 1.79 : 1.8 + .2 * e; C.push(c, c, c); } } for (let i = 0; i < 2; i++) for (let k = 0; k < 2; k++) { const q = b + i * 3 + k; I.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); } };
  for (let l = 0; l < lv; l++) { const t = l / (lv - 1), y = lerp(1.15, 8.9, pow(t, .84)), Rr = (1 - pow(t, 1.06)) * 2.8 + .46, n = l < 3 ? 5 : l < 6 ? 4 : 3, dr = lerp(-.42, .3, pow(t, 1.6)), off = l * 2.4 + R(); for (let i = 0; i < n; i++) { const a = off + i / n * 2 * PI + (R() - .5) * .4, L = Rr * (.86 + R() * .32), d = V3(cos(a), dr + (R() - .5) * .18, sin(a)).normalize(), up = V3(0, 1, 0).addScaledVector(d, -d.y).normalize(), o = V3(0, y + (R() - .5) * .3, 0); card(o, d, up, L, L * 1.25, 0, 1); if (i % 2 === 0 || l > 7) card(o, d, up, L * .97, L * (l > 7 ? .85 : .6), 1, .95); pad(o, d, up, L, L * (.19 + R() * .09), .08 + L * (.08 + R() * .05)); } }
  for (let i = 0; i < 2; i++) { const a = i * HPI; card(V3(0, 8.3, 0), V3(.02, 1, .02).normalize(), V3(cos(a), 0, sin(a)), 1.85, .85, 1, 1); }
  const b = P.length / 3; for (let j = 0; j < 2; j++) for (let i = 0; i <= 4; i++) { const a = i / 4 * 2 * PI, r = j ? .04 : .2; P.push(cos(a) * r, j ? 9.2 : -.6, sin(a) * r); N.push(cos(a), 0, sin(a)); T.push(.25, .5); C.push(.11, .075, .05); } for (let i = 0; i < 4; i++) I.push(b + i, b + i + 5, b + i + 1, b + i + 1, b + i + 5, b + i + 6);
  const g = new THREE.BufferGeometry(); for (const [k, a, c] of [['position', P, 3], ['normal', N, 3], ['uv', T, 2], ['color', C, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, c)); g.setIndex(I); return g;
}
const HPI = Math.PI / 2, round = Math.round, FOREST = { near: [], sh: [], cap: 110 };
function buildForest(renderer, hi) {
  leafTex = leafAtlas();
  const fa = `float pad=step(1.5,vColor.r),pn=0.;if(pad>.5){vec2 q=vOP.xz*.85+vOP.y*vec2(.37,.61);pn=texture2D(uNz,q).b*.6+texture2D(uNz,q*3.1).g*.4;if((vColor.r-1.78)/.22<pn*1.5-.52)discard;diffuseColor=vec4(vec3(.86,.89,.94)*(vColor.r-1.)*(.82+.32*pn),1.);}else{vec2 tx=vMapUv*vec2(1024.,512.);float l=max(0.,.5*log2(max(dot(dFdx(tx),dFdx(tx)),dot(dFdy(tx),dFdy(tx)))));diffuseColor.a*=1.+l*.32;}`;
  treeMat = patch(new THREE.MeshLambertMaterial({ map: leafTex, alphaTest: .42, side: THREE.DoubleSide, vertexColors: true }), { key: 'tree', nf: 1, fa, fm: `if(pad>.5&&length(vViewPosition)<60.)normal=bmp(normal,-vViewPosition,pn*.17);`, fl: `{float s=pow(max(dot(-normalize(vViewPosition),uSunV),0.),3.);outgoingLight+=reflectedLight.directDiffuse*s*1.3;}` });
  /* 먼 나무용 임포스터를 실제 나무에서 구워낸다 */
  const w = 256, h = 384, geos = [11, 22, 33].map(s => treeGeo(s, hi)), mk = () => new THREE.WebGLRenderTarget(w * 3, h, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, type: THREE.UnsignedByteType }), A = mk(), B = mk();
  const cam = new THREE.OrthographicCamera(-3.5, 3.5, 10.4, -.1, -20, 20), sc = new THREE.Scene(), alb = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { m: { value: leafTex }, k: { value: 0 } }, vertexShader: 'varying vec2 v;varying vec3 n,c;attribute vec3 color;void main(){v=uv;n=normal;c=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;varying vec3 n,c;uniform sampler2D m;uniform float k;void main(){vec4 t=texture2D(m,v);if(t.a<.4)discard;gl_FragColor=vec4(k>.5?normalize(n)*.5+.5:c.r>1.5?sqrt(vec3(.86,.90,.96)*(c.r-1.)):sqrt(t.rgb*c),1.);}' });
  const old = renderer.autoClear, cc = new THREE.Color(); renderer.getClearColor(cc); const ca = renderer.getClearAlpha();
  [A, B].forEach((rt, q) => { alb.uniforms.k.value = q; renderer.setRenderTarget(rt); renderer.setClearColor(q ? new THREE.Color(.5, .8, .5) : new THREE.Color(.5, .54, .55), 0); renderer.autoClear = false; renderer.clear();
    geos.forEach((g, i) => { const m = new THREE.Mesh(g, alb); sc.clear(); sc.add(m); rt.viewport.set(i * w, 0, w, h); rt.scissor.set(i * w, 0, w, h); rt.scissorTest = true; renderer.setRenderTarget(rt); renderer.render(sc, cam); }); rt.scissorTest = false; rt.viewport.set(0, 0, w * 3, h); });
  renderer.setRenderTarget(null); renderer.autoClear = old; renderer.setClearColor(cc, ca);
  geos.forEach(g => g.dispose());
  /* 그림자는 해 쪽을 보는 판 한 장(2면)에 나무 그림을 오려 붙인 것 */
  const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: A.texture, alphaTest: .45, side: THREE.DoubleSide }), sm = new THREE.MeshBasicMaterial({ map: A.texture, alphaTest: .45, side: THREE.DoubleSide });
  [11, 22, 33].forEach((sd, i) => { const m = new THREE.InstancedMesh(treeLite(sd), treeMat, FOREST.cap), sg = new THREE.PlaneGeometry(7, 10.5).translate(0, 5.15, 0), uv = sg.attributes.uv; for (let k = 0; k < 4; k++) uv.setX(k, (i + uv.getX(k)) / 3); const h = new THREE.InstancedMesh(sg, sm, FOREST.cap); m.receiveShadow = true; h.customDepthMaterial = dm; h.castShadow = true; for (const q of [m, h]) { q.frustumCulled = false; q.count = 0; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); } m.renderOrder = -2; world.add(m); SH.add(h); FOREST.near.push(m); FOREST.sh.push(h); });
  const cap = 1700, q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-3.5, -.1, 0, 3.5, -.1, 0, 3.5, 10.4, 0, -3.5, 10.4, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]);
  q.setAttribute('ip', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage)); q.setAttribute('iv', new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2).setUsage(THREE.DynamicDrawUsage)); q.instanceCount = 0;
  FOREST.far = new THREE.Mesh(q, new THREE.ShaderMaterial({ uniforms: { ...U, tA: { value: A.texture }, tB: { value: B.texture } }, vertexShader: `attribute vec4 ip;attribute vec2 iv;varying vec2 v;varying vec3 R,F,W;varying float t;
void main(){vec3 d=cameraPosition-ip.xyz;F=normalize(vec3(d.x,0.,d.z));R=vec3(F.z,0.,-F.x);vec3 p=ip.xyz+(R*position.x*(iv.y>.5?1.:-1.)+vec3(0.,position.y,0.))*ip.w;v=vec2((iv.x+position.x/7.+.5)/3.,(position.y+.1)/10.5);t=fract(iv.y*2.);if(iv.y<=.5)R=-R;W=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying vec2 v;varying vec3 R,F,W;varying float t;uniform sampler2D tA,tB;${GL_MIST}
void main(){vec2 tx=v*vec2(768.,384.);float l=max(0.,.5*log2(max(dot(dFdx(tx),dFdx(tx)),dot(dFdy(tx),dFdy(tx)))));vec4 a=texture2D(tA,v);if(a.a*(1.+l*.3)<.45)discard;vec3 n=texture2D(tB,v).xyz*2.-1.;vec3 N=normalize(R*n.x+vec3(0.,n.y,0.)+F*n.z);
 vec3 al=a.rgb*a.rgb;vec3 V=W-cameraPosition;float d=length(V);V/=d;float ol=smoothstep(0.,.55,v.y);
 vec3 L=uSunE*max(dot(N,uSun),0.)*(1.+1.3*pow(max(dot(V,uSun),0.),3.))*mix(.35,1.,ol);vec3 c=al*(L+uAmbE*(.62+.4*N.y)*mix(.55,1.,ol))*(.86+.28*t);
 gl_FragColor=vec4(mix(c,mistC(dot(V,uSun)),fogF(d)),0.);}` }));
  FOREST.far.frustumCulled = false; FOREST.far.renderOrder = 2; world.add(FOREST.far); FOREST.cap2 = cap;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = V3(), _s = V3(), _sp = new THREE.Sphere(), NEAR = [], _yy = V3(0, 1, 0);
/* 그림자는 별도의 가벼운 장면(SH)에서만 그린다 */
const SH = new THREE.Scene(), PROX = new THREE.MeshBasicMaterial(), PROX2 = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
const LB = { c: V3(), r: V3(), u: V3(), w: 80, h: 58, hit(x, y, z, R) { x -= this.c.x; y -= this.c.y; z -= this.c.z; const r = this.r, u = this.u; return abs(x * r.x + y * r.y + z * r.z) < this.w + R && abs(x * u.x + y * u.y + z * u.z) < this.h + R; } };
function castProxy(mesh, lo) { const m = new THREE.Mesh(lo || mesh.geometry, mesh.material.side === THREE.DoubleSide ? PROX2 : PROX); m.castShadow = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.matrixWorld = mesh.matrixWorld; m.frustumCulled = mesh.frustumCulled; if (mesh.customDepthMaterial) m.customDepthMaterial = mesh.customDepthMaterial; mesh.castShadow = false; SH.add(m); return m; }
/* 구를 빛 방향으로 L만큼 끈 기둥이 화면에 걸리는지 */
function sweptVisible(fr, c, R, dir, L) { for (const p of fr.planes) { const a = p.distanceToPoint(c), b = a - (p.normal.x * dir.x + p.normal.y * dir.y + p.normal.z * dir.z) * L; if (a < -R && b < -R) return false; } return true; }
const upRange = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; };
function updateForest(cs, cxp, R2, fr) {
  const cnt = [0, 0, 0], sc = [0, 0, 0], ip = FOREST.far.geometry.attributes.ip.array, iv = FOREST.far.geometry.attributes.iv.array, SW = 34 / max(.12, env.dir.y * .965 - env.dir.z * .26); let f = 0; NEAR.length = 0;
  for (const c of chunks) { const by = Yo(c.idx * CH); for (const t of c.trees) {
    const ds = t.s - cs; if (ds < -34) continue; const dx = t.x - cxp, d = ds * ds + dx * dx, near = d < R2, y = t.y + by, z = -(t.s - O.s); _sp.center.set(t.x, y + 5.1 * t.sc, z); _sp.radius = 6.4 * t.sc; const vis = fr.intersectsSphere(_sp);
    const lit = d < 14400 && LB.hit(t.x, y + 5.1 * t.sc, z, 6.4 * t.sc) && sweptVisible(fr, _sp.center, _sp.radius, env.dir, SW * t.sc); if (vis && near || lit) { t.d = d; t.vis = vis && near; t.lit = lit; t.wy = y; t.wz = z; NEAR.push(t); }
    if (vis && !near && f < FOREST.cap2) { ip[f * 4] = t.x; ip[f * 4 + 1] = y; ip[f * 4 + 2] = z; ip[f * 4 + 3] = t.sc; iv[f * 2] = t.v; iv[f * 2 + 1] = t.t; f++; }
  } }
  NEAR.sort((a, b) => a.d - b.d);                              // 가까운 것부터 그려 가려진 픽셀 계산을 줄인다
  for (const t of NEAR) { const k = t.sc * (.9 + t.t * .25); _m.compose(_p.set(t.x, t.wy, t.wz), _q.setFromEuler(_e.set((t.t - .5) * .08, t.ry, (t.t * 7 % 1 - .5) * .08)), _s.set(k, t.sc, k)); if (t.vis && cnt[t.v] < FOREST.cap) _m.toArray(FOREST.near[t.v].instanceMatrix.array, cnt[t.v]++ * 16); if (t.lit && sc[t.v] < FOREST.cap) _m.compose(_p, _q.setFromAxisAngle(_yy, atan2(env.dir.x, env.dir.z)), _s).toArray(FOREST.sh[t.v].instanceMatrix.array, sc[t.v]++ * 16); }
  for (let i = 0; i < 3; i++) { const m = FOREST.near[i], h = FOREST.sh[i]; m.count = cnt[i]; h.count = sc[i]; m.visible = cnt[i] > 0; h.visible = sc[i] > 0; upRange(m.instanceMatrix, cnt[i] * 16); upRange(h.instanceMatrix, sc[i] * 16); }
  const g = FOREST.far.geometry; g.instanceCount = f; upRange(g.attributes.ip, f * 4); upRange(g.attributes.iv, f * 2);
}

/* 슬로프 가장자리 깃대와 바위 */
const EDGE = {}, FENCE = { u: 12, st: 18, key: null, hit: { value: new THREE.Vector3() } };
const poleAt = (k, d) => { const S = k * FENCE.st + (d > 0 ? 0 : 9); return { S, x: cx(S) + d * FENCE.u, rx: h2(k, d + 9) * .12 - .06, rz: h2(k, d + 3) * .14 - .07 }; };
/* 봉과 봉 사이에 두른 안전띠. 멀어도 보이도록 화면에서 너무 얇아지지 않게 한다 */
function buildFence() {
  const sp = 26, seg = 9, n = 2 * 2 * (sp * seg + 1) * 2, g = new THREE.BufferGeometry(), I = []; FENCE.sp = sp; FENCE.seg = seg;
  for (const [k, c] of [['position', 3], ['normal', 3], ['fa', 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * c), c).setUsage(THREE.DynamicDrawUsage));
  for (let r = 0; r < 4; r++) for (let i = 0; i < sp * seg; i++) { const k = (r * (sp * seg + 1) + i) * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } g.setIndex(I);
  const m = FENCE.m = new THREE.Mesh(g, patch(new THREE.MeshStandardMaterial({ roughness: .5, side: THREE.DoubleSide }), { key: 'fence', u: { uHit: FENCE.hit }, vp: 'attribute vec3 fa;varying vec3 vF;uniform vec3 uHit;uniform float uTime;',
    vm: 'vF=fa;{float dd=-(modelViewMatrix*vec4(position,1.)).z;transformed.y+=fa.x*(max(1.,dd*.024)-1.);float w=(position.z-uHit.y)/3.5;transformed.x+=uHit.x*exp(-w*w)*uHit.z;transformed.x+=sin(uTime*2.3+fa.y*.7)*.02;}', fp: 'varying vec3 vF;',
    fm: '{float q=vF.y/1.5,f=fract(q),w=fwidth(q)*.7+.001;float st=smoothstep(0.,w,f)*(1.-smoothstep(.62,.62+w,f));st=mix(st,.62,smoothstep(.25,.8,w));diffuseColor.rgb=mix(vec3(.93,.94,.95),vec3(.95,.09,.015),vF.z>.5?1.:st);}', fl: 'outgoingLight+=diffuseColor.rgb*(uSunE*.09+uAmbE*.3);' }));
  m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = -1; world.add(m); FENCE.sh = castProxy(m);
}
function updateFence(s, dt) {
  const { sp, seg, st, m, hit } = FENCE, k0 = floor(s / st) - 1, A = k0 * st, key = k0 + STG.off; m.position.set(0, Yo(A), -(A - O.s)); m.updateMatrixWorld(); hit.value.z *= exp(-4 * dt); if (hit.value.z > .001) hit.value.x = (hit.value.x < 0 ? -1 : 1) * abs(sin((FENCE.ht = (FENCE.ht || 0) + dt) * 34)) * .5; if (FENCE.key === key) return; FENCE.key = key;
  const P = m.geometry.attributes.position.array, N = m.geometry.attributes.normal.array, F = m.geometry.attributes.fa.array; let i = 0; const rows = [];
  for (const d of [-1, 1]) { const line = []; for (let k = 0; k < sp; k++) { const a = poleAt(k0 + k, d), b = poleAt(k0 + k + 1, d); for (let j = 0; j < seg + (k === sp - 1 ? 1 : 0); j++) { const t = j / seg, S = lerp(a.S, b.S, t), x = cx(S) + d * FENCE.u; line.push([x, Hrel(x, S) - SL * (S - A), S, t, lerp(a.rz, b.rz, t), lerp(a.rx, b.rx, t)]); } } rows.push([d, line]); }
  for (const [y0, w, solid] of [[1.0, .17, 0], [.52, .09, 1]]) for (const [d, line] of rows) for (const [x, y, S, t, rz, rx] of line) for (const o of [-1, 1]) { const h = y0 - .1 * 4 * t * (1 - t) * (solid ? .7 : 1); P[i * 3] = x - rz * h - d * .035; P[i * 3 + 1] = y + h + o * w / 2; P[i * 3 + 2] = -(S - A) + rx * h; N[i * 3] = -d * .92; N[i * 3 + 1] = .3; N[i * 3 + 2] = .25; F[i * 3] = o * w / 2; F[i * 3 + 1] = S % 720; F[i * 3 + 2] = solid; i++; }
  for (const k of ['position', 'normal', 'fa']) m.geometry.attributes[k].needsUpdate = true;
}
function bumpFence(sd, s, f) { FENCE.hit.value.set(sd, -(s - (floor(s / FENCE.st) - 1) * FENCE.st), clamp(f, .3, 1)); FENCE.ht = 0; }
function buildEdge() {
  for (const [k, g, sg, n] of [['pole', model('pole'), model('pole'), 64], ['rock', model('rock'), model('rock', 1), 60], ['rockF', model('rock', 1), model('rock', 1), 60]]) { const m = new THREE.InstancedMesh(g, objMat, n), h = new THREE.InstancedMesh(sg, PROX, n); m.receiveShadow = h.castShadow = true; m.frustumCulled = h.frustumCulled = false; h.instanceMatrix = m.instanceMatrix; m.renderOrder = -1; world.add(m); SH.add(h); EDGE[k] = m; m.sh = h; }
  buildFence();
}
function updateEdge(s) {
  let n = 0; const st = 18; for (let k = floor(s / st) - 1; k < floor(s / st) + 24; k++) for (const d of [-1, 1]) { const { S, x, rx, rz } = poleAt(k, d); _m.compose(_p.set(x, gy(x, S), -(S - O.s)), _q.setFromEuler(_e.set(rx, 0, rz)), _s.set(1, 1, 1)); EDGE.pole.setMatrixAt(n++, _m); } EDGE.pole.count = n; EDGE.pole.sh.count = min(n, 20); EDGE.pole.instanceMatrix.needsUpdate = true;
  n = 0; let nf = 0; for (let k = floor(s / 7) - 2; k < floor(s / 7) + 45; k++) { const d = h2(k, 91) < .5 ? -1 : 1, S = k * 7 + h2(k, 92) * 7, a = 16.5 + pow(h2(k, 93), 1.6) * 42, x = cx(S) + d * a, z = .5 + h2(k, 94) * 1.5; if (h2(k, 97) < .35) continue; _m.compose(_p.set(x, gy(x, S) - .1, -(S - O.s)), _q.setFromEuler(_e.set(0, h2(k, 95) * 6.28, 0)), _s.set(z, z * .9, z * (.7 + h2(k, 96) * .6))); S - s < 48 ? EDGE.rock.setMatrixAt(n++, _m) : EDGE.rockF.setMatrixAt(nf++, _m); } for (const [m, c] of [[EDGE.rock, n], [EDGE.rockF, nf]]) { m.count = c; m.instanceMatrix.needsUpdate = true; } EDGE.rock.sh.count = n; EDGE.rockF.sh.count = min(nf, 16);
}
