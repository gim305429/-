'use strict';
/* 눈보라, 눈가루, 썰매 자국, 후처리(블룸, 빛줄기, 속도 흐림, 색보정) */
const PUFF = { n: 1500, i: 0 };
function buildPuffs() {
  const n = PUFF.n, g = new THREE.BufferGeometry(); PUFF.p = new Float32Array(n * 3); PUFF.d = new Float32Array(n * 4); PUFF.v = new Float32Array(n * 3); PUFF.l = new Float32Array(n * 5);   // l: 나이, 수명, 시작크기, 끝크기, 끌림
  g.setAttribute('position', new THREE.BufferAttribute(PUFF.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('d', new THREE.BufferAttribute(PUFF.d, 4).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.ShaderMaterial({ uniforms: { ...U, tP: { value: puffTex() }, uPx: PUFF.px = { value: 800 } }, transparent: true, depthWrite: false, vertexShader: `attribute vec4 d;varying vec4 vD;varying vec3 vP;uniform float uPx;void main(){vD=d;vec4 p=modelViewMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*p;gl_PointSize=min(d.x*uPx/max(-p.z,.3),700.);if(d.y<=.002)gl_Position=vec4(2.,2.,2.,1.);vD.y*=smoothstep(.9,4.6,-p.z);}`,
    fragmentShader: `varying vec4 vD;varying vec3 vP;uniform sampler2D tP;${GL_MIST}void main(){vec2 q=gl_PointCoord-.5;float c=cos(vD.z),s=sin(vD.z);q=mat2(c,-s,s,c)*q;float r=length(q);vec4 t=texture2D(tP,q+.5);float a=mix(t.a,smoothstep(.5,.2,r),vD.w);if(a<.01||r>.5)discard;
 float L=length(vP);vec3 V=vP/L;float f=max(dot(V,uSunV),0.);vec3 c3=(uAmbE*1.25+uSunE*(.42+.9*pow(f,6.))*(.7+.5*t.r))*.92*(.75+.35*t.r);gl_FragColor=vec4(mix(c3,mistC(dot(V,uSunV)),fogF(L)),a*vD.y);}` });
  const M = new THREE.Points(g, m); M.frustumCulled = false; M.renderOrder = 8; world.add(M); PUFF.g = g; PUFF.lastS = 0;
}
/* 위치는 원점 기준 좌표 */
function puff(x, y, z, vx, vy, vz, life, s0, s1, al, hard = 0, drag = 1.6) {
  const i = PUFF.i = (PUFF.i + 1) % PUFF.n; PUFF.p.set([x, y, z], i * 3); PUFF.v.set([vx, vy, vz], i * 3); PUFF.l.set([0, life, s0, s1, drag], i * 5); PUFF.d.set([s0, al, random6(), hard], i * 4); PUFF.a = PUFF.a || new Float32Array(PUFF.n); PUFF.a[i] = al; PUFF.gv = PUFF.gv || new Float32Array(PUFF.n); PUFF.gv[i] = hard ? 9 : .8;
}
const random6 = () => Math.random() * 6.28, rnd = (a, b) => a + (b - a) * Math.random();
function shiftPuffs(dy, dz) { for (let i = 0; i < PUFF.n; i++) { PUFF.p[i * 3 + 1] += dy; PUFF.p[i * 3 + 2] += dz; } }
function updatePuffs(dt) {
  const { p, v, l, d } = PUFF; if (!PUFF.a) return;
  for (let i = 0; i < PUFF.n; i++) { if (l[i * 5 + 1] <= 0) continue; const t = l[i * 5] += dt, L = l[i * 5 + 1]; if (t >= L) { l[i * 5 + 1] = 0; d[i * 4 + 1] = 0; continue; } const k = exp(-l[i * 5 + 4] * dt), q = t / L; v[i * 3] *= k; v[i * 3 + 1] = v[i * 3 + 1] * k - PUFF.gv[i] * dt; v[i * 3 + 2] *= k; p[i * 3] += v[i * 3] * dt; p[i * 3 + 1] += v[i * 3 + 1] * dt; p[i * 3 + 2] += v[i * 3 + 2] * dt; d[i * 4] = lerp(l[i * 5 + 2], l[i * 5 + 3], sqrt(q)); d[i * 4 + 1] = PUFF.a[i] * (1 - q) * min(1, t * 22); d[i * 4 + 2] += dt * .5 * (i % 2 ? 1 : -1); }
  PUFF.g.attributes.position.needsUpdate = PUFF.g.attributes.d.needsUpdate = true;
}

/* 떨어지는 눈: 속도가 붙을수록 길게 늘어난다 */
const FALL = {};
function buildFall(n) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const S = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) S[i] = Math.random(); g.setAttribute('sd', new THREE.InstancedBufferAttribute(S, 4)); g.instanceCount = n;
  FALL.u = { uOff: { value: V3() }, uVel: { value: V3() }, uBox: { value: V3(34, 20, 60) }, uShut: { value: .02 } };
  FALL.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, ...FALL.u }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `attribute vec4 sd;uniform vec3 uOff,uVel,uBox;uniform float uShut,uTime;varying vec2 v;varying vec3 vP;varying float a;
void main(){vec3 p=mod(sd.xyz*uBox-uOff+vec3(sin(uTime*.9+sd.w*40.),0.,cos(uTime*.7+sd.w*30.))*.35,uBox)-uBox*.5;p.z-=uBox.z*.36;vec4 A=viewMatrix*vec4(cameraPosition+p,1.),B=viewMatrix*vec4(cameraPosition+p+uVel*uShut,1.);
float r=mix(.007,.02,sd.w*sd.w);A.z=min(A.z,-.35);B.z=min(B.z,-.35);vec2 a2=A.xy/-A.z,b2=B.xy/-B.z,dv=b2-a2;float L=length(dv);vec2 t=L>1e-4?dv/L:vec2(1.,0.),nn=vec2(-t.y,t.x);vec4 C=mix(A,B,position.x);C.xy+=(nn*position.y+t*(position.x*2.-1.))*r;v=vec2(position.x*2.-1.,position.y);vP=C.xyz;a=mix(.95,.2,smoothstep(0.,.25,L))*smoothstep(.7,2.4,-A.z)*smoothstep(38.,18.,-A.z);gl_Position=projectionMatrix*C;}`,
    fragmentShader: `varying vec2 v;varying vec3 vP;varying float a;${GL_MIST}void main(){float r=max(0.,1.-v.y*v.y)*smoothstep(1.,.6,abs(v.x));float f=max(dot(normalize(vP),uSunV),0.);gl_FragColor=vec4((uAmbE*1.4+uSunE*(.5+1.5*pow(f,5.))),a*r);}` }));
  FALL.m.frustumCulled = false; FALL.m.renderOrder = 9; world.add(FALL.m);
}

/* 썰매 자국 */
const TRAIL = { n: 300, pts: [] };
function buildTrail() {
  const n = TRAIL.n, g = new THREE.BufferGeometry(), I = []; TRAIL.P = new Float32Array(n * 6); TRAIL.N = new Float32Array(n * 6); TRAIL.T = new Float32Array(n * 6);
  g.setAttribute('position', new THREE.BufferAttribute(TRAIL.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(TRAIL.N, 3)); g.setAttribute('tr', new THREE.BufferAttribute(TRAIL.T, 3)); for (let i = 0; i < n - 1; i++) { const k = i * 2; I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } g.setIndex(I); TRAIL.g = g;
  const m = patch(new THREE.MeshStandardMaterial({ color: '#fff', roughness: .5, transparent: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide, forceSinglePass: true }), { key: 'trail', vp: 'attribute vec3 tr;varying vec3 vT;varying vec3 vWN;', vm: 'vT=tr;vWN=normal;', fp: 'varying vec3 vT,vWN;', fm: `{float u=vT.x,a=abs(u),nz=texture2D(uNz,vec2(u*.4,vT.y*.35)).r-.5,g=a-.46+nz*.07;float gr=smoothstep(.13,.05,abs(g)),ed=smoothstep(.09,.0,abs(abs(g)-.13));float sl=g*smoothstep(.17,.06,abs(g))*13.*sign(u);
 vec3 Nw=normalize(vWN);normal=normalize((viewMatrix*vec4(normalize(Nw+vec3(sl+nz*.5,0.,nz*.6)),0.)).xyz);diffuseColor.rgb=vec3(.90,.93,.97)*(1.-.24*gr+.05*ed);diffuseColor.a=max(gr*.95,max(ed*.6,smoothstep(.62,.35,a)*.28))*vT.z*smoothstep(1.,.86,a);}` });
  const M = new THREE.Mesh(g, m); M.frustumCulled = false; M.receiveShadow = true; M.renderOrder = 1; world.add(M); TRAIL.mesh = M; TRAIL.mat = m;
}
function addTrail(s, x, on) { const L = TRAIL.pts[TRAIL.pts.length - 1]; if (L && s - L.s < .3) return; const e = .4; TRAIL.pts.push({ s, x, on: on ? 1 : 0, y0: Hrel(x - .5, s) - SL * s, y1: Hrel(x + .5, s) - SL * s, n: normalAt(x, s, e) }); if (TRAIL.pts.length > TRAIL.n - 1) TRAIL.pts.shift(); }
const normalAt = (x, s, e = .5, out) => { const dx = (Hrel(x + e, s) - Hrel(x - e, s)) / (2 * e), ds = (Hrel(x, s + e) - Hrel(x, s - e)) / (2 * e) - SL; return (out || V3()).set(-dx, 1, ds).normalize(); };
function updateTrail(s, x) {
  const { P, N, T, pts, g } = TRAIL; let k = 0; const put = (q, a) => { for (const d of [0, 1]) { P[k * 3] = q.x + (d - .5) * 1.0; P[k * 3 + 1] = (d ? q.y1 : q.y0) + SL * O.s + .022; P[k * 3 + 2] = -(q.s - O.s); N[k * 3] = q.n.x; N[k * 3 + 1] = q.n.y; N[k * 3 + 2] = q.n.z; T[k * 3] = d * 2 - 1; T[k * 3 + 1] = q.s % 1000; T[k * 3 + 2] = a; k++; } };
  pts.forEach((q, i) => put(q, q.on * min(1, i / 60))); if (pts.length) { const L = pts[pts.length - 1]; if (s > L.s + .02) put({ s, x, y0: Hrel(x - .5, s) - SL * s, y1: Hrel(x + .5, s) - SL * s, n: normalAt(x, s) }, L.on); }
  g.setDrawRange(0, max(0, (k / 2 - 1) * 6)); for (const a of ['position', 'normal', 'tr']) g.attributes[a].needsUpdate = true;
}

/* ---------- 후처리 ---------- */
class Post {
  constructor(r, msaa) {
    this.r = r; this.sc = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.sc.add(this.q);
    const T = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });
    this.main = T({ depthBuffer: true, samples: msaa }); this.dn = []; this.up = []; for (let i = 0; i < 6; i++) { this.dn.push(T()); this.up.push(T()); } this.ray = [T(), T()];
    const M = (f, u) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;' + f });
    this.mD = M(`uniform sampler2D t;uniform vec2 px;uniform float first;void main(){vec3 c=texture2D(t,v).rgb*.25;vec4 o=vec4(-1.,1.,0.,1.5);c+=(texture2D(t,v+px*o.xx).rgb+texture2D(t,v+px*o.xy).rgb+texture2D(t,v+px*o.yx).rgb+texture2D(t,v+px*o.yy).rgb)*.125;c+=(texture2D(t,v+px*o.wz).rgb+texture2D(t,v-px*o.wz).rgb+texture2D(t,v+px*o.zw).rgb+texture2D(t,v-px*o.zw).rgb)*.0625;if(first>.5){c=min(c,vec3(24.));}gl_FragColor=vec4(c,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.mU = M(`uniform sampler2D t,b;uniform vec2 px;void main(){vec3 c=texture2D(t,v).rgb*4.;vec4 o=vec4(-1.,1.,0.,1.);c+=(texture2D(t,v+px*o.xz).rgb+texture2D(t,v+px*o.yz).rgb+texture2D(t,v+px*o.zx).rgb+texture2D(t,v+px*o.zy).rgb)*2.;c+=texture2D(t,v+px*o.xx).rgb+texture2D(t,v+px*o.xy).rgb+texture2D(t,v+px*o.yx).rgb+texture2D(t,v+px*o.yy).rgb;gl_FragColor=vec4(texture2D(b,v).rgb+c/16.*.92,1.);}`, { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() } });
    this.mR = M(`uniform sampler2D t;uniform vec2 sp;uniform float k,first,asp;void main(){if(k<.01){gl_FragColor=vec4(0.);return;}vec2 d=(sp-v)*(first>.5?.055:.0082);vec2 p=v;vec3 c=vec3(0.);float w=1.,W=0.;for(int i=0;i<12;i++){vec4 s=texture2D(t,p);vec3 q=s.rgb;if(first>.5){vec2 e=(p-sp)*vec2(asp,1.);q=min(q,vec3(6.))*s.a*exp(-dot(e,e)*7.);}c+=q*w;W+=w;w*=.95;p+=d;}gl_FragColor=vec4(c/W,1.);}`, { t: { value: null }, sp: { value: new THREE.Vector2() }, k: { value: 0 }, first: { value: 1 }, asp: { value: 1 } });
    this.mC = M(`uniform sampler2D t,b,g;uniform vec2 vp,px;uniform float ex,mb,tm,night,ray,flash,asp;
vec3 aces(vec3 x){x*=.62;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
float hs(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec2 d=v-vp;float r2=dot(d*vec2(asp,1.),d*vec2(asp,1.));vec3 c;float s=mb*smoothstep(.035,.75,r2);float j=hs(v*917.+tm);
 if(s>.0008){c=vec3(0.);vec2 q=d*s*.1;${Array.from({ length: 12 }, (_, k) => { const i = k - 1, w = x => x.toFixed(1); return `c+=texture2D(t,v-q*(${w(i)}+j)).rgb*vec3(${w(i > 9 ? 0 : i < 0 || i === 9 ? .5 : 1)},${w(i < 0 || i > 9 ? 0 : 1)},${w(i < 0 ? 0 : i === 0 || i === 10 ? .5 : 1)});`; }).join('')}c*=.1;}
 else{c=texture2D(t,v).rgb;vec3 n=texture2D(t,v+vec2(px.x,0.)).rgb+texture2D(t,v-vec2(px.x,0.)).rgb+texture2D(t,v+vec2(0.,px.y)).rgb+texture2D(t,v-vec2(0.,px.y)).rgb;vec3 sh=c+(c-n*.25)*.32;c=clamp(sh,c*.75,c*1.25);}
 c=mix(c,texture2D(b,v).rgb*.182,.085);c+=texture2D(g,v).rgb*ray;c*=ex;c=aces(c);
 float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.03);c=mix(c,c*c*(3.-2.*c),.34);
 vec2 q=v-.5;c*=1.-dot(q,q)*.5;c+=flash;c=mix(c*12.92,1.055*pow(max(c,0.0031),vec3(1./2.4))-.055,step(.0031308,c));c+=(hs(v*1311.+tm*3.1)-.5)*.018;gl_FragColor=vec4(c,1.);}`, { t: { value: null }, b: { value: null }, g: { value: null }, vp: { value: new THREE.Vector2(.5, .5) }, px: { value: new THREE.Vector2() }, ex: { value: 1 }, mb: { value: 0 }, tm: { value: 0 }, night: { value: 0 }, ray: { value: 0 }, flash: { value: 0 }, asp: { value: 1 } });
  }
  size(w, h) { this.main.setSize(w, h); let a = w, b = h; for (let i = 0; i < 6; i++) { a = max(2, a >> 1); b = max(2, b >> 1); this.dn[i].setSize(a, b); this.up[i].setSize(a, b); if (i === 1) this.ray.forEach(t => t.setSize(a, b)); } this.w = w; this.h = h; }
  pass(m, to) { this.q.material = m; this.r.setRenderTarget(to); this.r.render(this.sc, this.cam); }
  render(sp, vis) {
    const { mD, mU, mR, mC, dn, up, ray } = this, C = mC.uniforms;
    let src = this.main; for (let i = 0; i < 6; i++) { mD.uniforms.t.value = src.texture; mD.uniforms.px.value.set(1 / src.width, 1 / src.height); mD.uniforms.first.value = i ? 0 : 1; this.pass(mD, dn[i]); src = dn[i]; }
    let t = dn[5]; for (let i = 4; i >= 0; i--) { mU.uniforms.t.value = t.texture; mU.uniforms.b.value = dn[i].texture; mU.uniforms.px.value.set(1 / t.width, 1 / t.height); this.pass(mU, up[i]); t = up[i]; }
    mR.uniforms.sp.value.copy(sp); mR.uniforms.k.value = vis; mR.uniforms.asp.value = this.w / this.h; if (vis >= .01) { mR.uniforms.t.value = this.main.texture; mR.uniforms.first.value = 1; this.pass(mR, ray[0]); mR.uniforms.t.value = ray[0].texture; mR.uniforms.first.value = 0; this.pass(mR, ray[1]); }
    C.t.value = this.main.texture; C.b.value = up[0].texture; C.g.value = ray[1].texture; C.ray.value = vis >= .01 ? vis : 0; C.px.value.set(1 / this.w, 1 / this.h); C.asp.value = this.w / this.h; this.pass(mC, null);
  }
}

/* ---------- 소리 ---------- */
const SND = { on: true };
function initSound() {
  if (SND.c) { SND.c.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = SND.c = new A(), g = SND.g = c.createGain(); g.gain.value = SND.on ? .8 : 0; const cp = c.createDynamicsCompressor(); g.connect(cp); cp.connect(c.destination);
  const b = SND.b = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = l * .96 + w * .04; d[i] = w * .5 + l * 1.6; }
  const loop = (type, f, q) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const F = c.createBiquadFilter(); F.type = type; F.frequency.value = f; F.Q.value = q; const G = c.createGain(); G.gain.value = 0; s.connect(F); F.connect(G); G.connect(g); s.start(0, Math.random() * 2); return { F, G }; };
  SND.wind = loop('bandpass', 400, .7); SND.hiss = loop('highpass', 3200, .4); SND.rum = loop('lowpass', 150, .6); const o = c.createOscillator(), o2 = c.createOscillator(), lg = c.createGain(), G = c.createGain(); o.type = 'sine'; o.frequency.value = 330; o2.frequency.value = 5.5; lg.gain.value = 26; o2.connect(lg); lg.connect(o.frequency); G.gain.value = 0; o.connect(G); G.connect(g); o.start(); o2.start(); SND.ufo = { o, G };
}
const ramp = (p, v, t = .08) => p.setTargetAtTime(v, SND.c.currentTime, t);
function soundTick(v, carve, air, ufo) { if (!SND.c) return; const k = clamp(v / 55, 0, 1.4); ramp(SND.wind.G.gain, .03 + k * k * .55); ramp(SND.wind.F.frequency, 260 + k * 950); ramp(SND.hiss.G.gain, air ? 0 : min(.34, k * .1 + carve * .22 * min(1, k * 2.5))); ramp(SND.rum.G.gain, air ? .02 : k * .6); ramp(SND.ufo.G.gain, ufo * .13); ramp(SND.ufo.o.frequency, 260 + ufo * 260); }
function burst(f, q, dur, vol, type = 'lowpass', f2) { if (!SND.c) return; const c = SND.c, s = c.createBufferSource(), F = c.createBiquadFilter(), G = c.createGain(), t = c.currentTime; s.buffer = SND.b; F.type = type; F.frequency.setValueAtTime(f, t); if (f2) F.frequency.exponentialRampToValueAtTime(f2, t + dur); F.Q.value = q; G.gain.setValueAtTime(0, t); G.gain.linearRampToValueAtTime(vol, t + .012); G.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(F); F.connect(G); G.connect(SND.g); s.start(t, Math.random()); s.stop(t + dur + .05); }
function tone(f, t0, dur, vol, type = 'triangle', f2) { if (!SND.c) return; const c = SND.c, o = c.createOscillator(), G = c.createGain(), t = c.currentTime + t0; o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); G.gain.setValueAtTime(0, t); G.gain.linearRampToValueAtTime(vol, t + .008); G.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(G); G.connect(SND.g); o.start(t); o.stop(t + dur + .05); }
const SFX = {
  near(k) { burst(900, 1.2, .38, .55, 'bandpass', 260); if (k === 'piano') [523, 659, 784, 1047].forEach((f, i) => { tone(f, i * .05, 1.1, .13); tone(f * 2, i * .05, .5, .04, 'sine'); }); else if (k === 'duck') { tone(520, 0, .13, .2, 'sawtooth', 330); tone(480, .16, .16, .2, 'sawtooth', 280); } else if (k === 'penguin') tone(700, 0, .16, .12, 'square', 420); else if (k === 'tub') burst(1400, 2, .5, .4, 'bandpass', 500); else if (k === 'dance') burst(300, 3, .4, .6, 'bandpass', 700); else tone(880, .02, .25, .07, 'sine', 1320); },
  crash(k) { burst(260, .8, 1.1, 1.4); burst(2600, .5, .9, .7, 'highpass'); tone(95, 0, .5, .8, 'sine', 32); if (k === 'piano') [65, 98, 139, 208, 233, 311, 370, 554, 740].forEach((f, i) => { tone(f, i * .012, 3.2, .13); tone(f * 2.01, i * .012, 1.6, .04, 'sine'); }); if (k === 'duck') tone(900, .05, .7, .3, 'sawtooth', 240); if (k === 'dance') burst(700, 4, .9, .8, 'bandpass', 160); if (k === 'penguin') [0, .12, .22].forEach(t => tone(760, t, .14, .15, 'square', 380)); },
  full() { tone(740, 0, .12, .12, 'square'); tone(1110, .09, .2, .12, 'square'); }, empty() { tone(190, 0, .1, .1, 'square'); },
  boost() { burst(700, .7, 2.2, 1.1, 'bandpass', 2600); burst(190, .7, 2.0, 1.2); tone(90, 0, 1.6, .35, 'sawtooth', 210); }, smash(k) { burst(420, .8, .5, 1); burst(2600, .6, .4, .55, 'highpass'); tone(120, 0, .25, .5, 'sine', 45); if (k === 'piano') [98, 139, 233, 370, 740].forEach((q, i) => tone(q, i * .012, 1.6, .1)); if (k === 'duck') tone(900, .02, .4, .2, 'sawtooth', 300); },
  count() { tone(660, 0, .16, .16, 'square'); }, kick() { burst(1700, .8, .2, .5, 'bandpass', 500); tone(210, 0, .12, .16, 'triangle', 320); },
  bump(f) { tone(130, 0, .22, .35 + f * .35, 'sine', 48); burst(480, .8, .2, .5 + f * .6); burst(2400, .7, .12, .2 + f * .3, 'highpass'); }, win() { [523, 659, 784, 1047, 1319].forEach((q, i) => { tone(q, i * .1, .5, .13); tone(q * 2, i * .1, .3, .04, 'sine'); }); },
  rope() { tone(150, 0, .3, .3, 'triangle', 68); tone(312, 0, .16, .1, 'sine', 140); burst(1500, 1, .22, .4, 'bandpass', 600); },
  hole() { tone(320, 0, 1.7, .4, 'sine', 28); burst(1200, 1, 1.6, .7, 'bandpass', 60); },
  ufo() { tone(220, 0, 2.4, .25, 'sine', 1500); tone(224, 0, 2.4, .2, 'triangle', 1530); }, land() { burst(220, .7, .3, .9); burst(2400, .5, .35, .35, 'highpass'); }, mile() { [784, 988, 1175].forEach((f, i) => tone(f, i * .07, .35, .1)); }, go() { burst(1800, .6, .8, .5, 'bandpass', 500); }
};
