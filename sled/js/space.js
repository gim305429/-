'use strict';
/* 숨은 스테이지: 행성 고리 위에 놓인 얼음 트랙을 비행접시로 미끄러진다.
   처음 들어갈 때 한 번만 만들기 때문에 눈썰매 쪽 로딩과 속도에는 영향이 없다 */
const SP = { ready: false }, SNOW_RULE = { space: false, lim: 11.5, hw: .3, g: 18, ac: .3, inn: 9.95, off: 0 }, SPACE_RULE = { space: true, lim: 11.05, hw: .75, g: 10, ac: .62, inn: 9.0, off: 5200 };
const TILT = Math.atan(SL), CT = cos(TILT), STL = sin(TILT);
/* 트랙 단면: 가운데는 평평하고 양옆이 봅슬레이 코스처럼 말려 올라간다 */
const Hice = u => { const a = abs(u); if (a > 12.7) return -90; const q = max(0, a - 8.9) / 2.8; return q * q * 1.55; };

/* ---------- 우주 하늘: 별, 은하수, 고리 행성, 발밑의 얼음 고리 ---------- */
const GL_SPACE = `varying vec3 vW;${GL_MIST}uniform vec3 uSunT,uPC;uniform float uTrav;
float fb(vec2 p){return texture2D(uNz,p).r*.55+texture2D(uNz,p*2.7+.3).g*.3+texture2D(uNz,p*7.3).b*.15;}
vec3 h3(vec3 g){return fract(sin(vec3(dot(g,vec3(127.1,311.7,74.7)),dot(g,vec3(269.5,183.3,246.1)),dot(g,vec3(113.5,271.9,124.6))))*43758.5453);}
float ringD(float r){float b=texture2D(uNz,vec2(r*1.7,.31)).r*.5+texture2D(uNz,vec2(r*6.1,.62)).g*.32+texture2D(uNz,vec2(r*23.,.12)).b*.18;float e=smoothstep(1.2,1.3,r)*smoothstep(2.46,2.38,r);e*=1.-.94*smoothstep(.03,.018,abs(r-2.2))-.8*smoothstep(.012,.006,abs(r-1.62));return e*clamp(.1+2.3*(b-.3),.04,1.);}
vec3 stars(vec3 d,float k,float th,float sz){vec3 q=d*k,g=floor(q),r=h3(g);float s=smoothstep(sz,sz*.25,length(fract(q)-.3-r.yzx*.4))*step(th,r.x);return s*(.35+5.*pow(r.y,7.))*mix(vec3(.62,.76,1.),mix(vec3(1.),vec3(1.,.74,.5),smoothstep(.55,1.,r.z)),smoothstep(.1,.5,r.z));}
void main(){vec3 w=normalize(vW),d=vec3(w.x,w.y*${CT.toFixed(5)}-w.z*${STL.toFixed(5)},w.z*${CT.toFixed(5)}+w.y*${STL.toFixed(5)});
 vec3 mb=normalize(vec3(.42,.7,.58)),e1=normalize(cross(mb,vec3(0.,1.,0.)));float g=dot(d,mb),a1=dot(d,e1);vec2 mp=vec2(a1*.55,g*.9+.4);
 float band=exp(-g*g*8.),n1=fb(mp),n2=fb(mp*2.3+.17),lane=smoothstep(.5,.68,n2)*exp(-g*g*34.);
 vec3 col=vec3(.0035,.0045,.009)+band*(.006+.10*pow(max(n1-.3,0.),2.)*3.)*mix(vec3(.5,.62,1.),vec3(1.,.82,.62),exp(-g*g*26.))*(1.-.8*lane);
 col+=vec3(.010,.016,.026)*pow(fb(d.xy*.4+.2),3.);
 col+=stars(d,95.,.95-.05*band,.12)*1.8+stars(d.yzx,170.,.90-.12*band,.17)*.6+stars(d.zxy,260.,.86-.2*band,.24)*.22;
 /* 고리 행성: 반지름 1, 우리는 중심에서 uPC만큼 떨어져 있다 */
 float b=dot(d,uPC),D=b*b-dot(uPC,uPC)+1.;
 if(b>0.){vec3 nl=normalize(d*b-uPC+vec3(1e-5,0.,0.));float lt=smoothstep(-.35,.7,dot(nl,uSunT));col+=vec3(.95,.72,.42)*uSunE*.10*exp(min(D,0.)*26.)*lt*step(D,0.);
  if(D>0.){vec3 n=d*(b-sqrt(D))-uPC;float la=n.y,wv=(fb(vec2(atan(n.x,-n.z)*.42,la*1.6))-.5);float y=la+wv*.05*(1.-la*la);
   float bd=texture2D(uNz,vec2(.37,y*.95)).r*.55+texture2D(uNz,vec2(.71,y*3.1)).g*.3+texture2D(uNz,vec2(atan(n.x,-n.z)*.9,y*9.)).b*.15;
   vec3 pc=mix(vec3(.46,.27,.13),vec3(.95,.79,.55),smoothstep(.32,.66,bd));pc=mix(pc,vec3(.86,.60,.36),smoothstep(.05,.0,abs(y-.18))*.5);pc=mix(pc,vec3(.42,.52,.58),smoothstep(.5,.98,abs(la))*.75);
   float nl2=dot(n,uSunT),l=smoothstep(-.07,.62,nl2);l*=l*(1.2-.2*l);float t2=-n.y/uSunT.y;float sh=1.;if(t2>0.){vec3 q=n+uSunT*t2;sh=1.-.82*ringD(length(q.xz));}
   float mu=clamp(dot(n,-d),0.,1.);vec3 pl=pc*uSunE*(l*sh*(.55+.45*pow(mu,.35))+.0035);pl+=vec3(1.,.72,.42)*uSunE*.12*pow(1.-mu,3.)*l;col=mix(col,pl,smoothstep(0.,.012,D));}}
 /* 발밑 고리: 수평선까지 이어지는 얼음 알갱이의 평원 */
 if(d.y<-.00002){float t=.00075/-d.y;vec2 q=d.xz*t;vec3 Q=vec3(q.x,0.,q.y)-uPC;float r=length(Q.xz),den=ringD(r);vec2 pm=d.xz*(15./-d.y);float far=smoothstep(60.,900.,length(pm));pm.y-=uTrav;
  float gr=fb(pm/40.)*.6+fb(pm/8.+.3)*.4;den*=mix(.35+1.15*gr,1.,far);
  float bb=dot(Q,uSunT),cc=dot(Q,Q)-1.,sd=bb<0.?smoothstep(.012,-.012,bb*bb-cc):1.;
  float ph=.5+.7*pow(max(dot(d,uSunT),0.),3.);vec3 rc=mix(vec3(.62,.58,.54),vec3(.93,.90,.85),texture2D(uNz,vec2(r*2.9,.8)).r)*uSunE*.36*ph*sd+uAmbE*.03;
  rc*=mix(.55+.9*gr,1.,far);vec3 c3=vec3(floor(pm/1.7),3.),r3=h3(c3);float sp=smoothstep(.2,.04,length(fract(pm/1.7)-.3-r3.yz*.4))*step(.8,r3.x)*(1.-smoothstep(40.,130.,length(d.xz*(15./-d.y))));rc+=uSunE*sp*.5*sd;
  col=mix(col,rc,clamp(den*mix(.92,1.,far),0.,.97));}
 float c=dot(d,uSunT),c0=max(c,0.);col+=uSunE*(smoothstep(.99990,.99996,c)*34.+.55*pow(c0,2600.)+.05*pow(c0,120.)+.012*pow(c0,14.));
 if(!(dot(col,col)<1e8))col=vec3(0.);gl_FragColor=vec4(col,1.);}`;

/* ---------- 얼음 텍스처: 금 간 자국, 공기 방울, 긁힌 자국 ---------- */
function iceTex() {
  const n = 512, d = new Uint8Array(n * n * 4), H = new Float32Array(n * n), vor = (x, y, per, k) => { const X = floor(x), Y = floor(y); let a = 9, b = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const cx0 = X + i, cy0 = Y + j, px = ((cx0 % per) + per) % per, py = ((cy0 % per) + per) % per, q = hypot(cx0 + h2(px + k, py) - x, cy0 + h2(px, py + k) - y); if (q < a) { b = a; a = q; } else if (q < b) b = q; } return b - a; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, wx = tn(u * 24, v * 24, 24, 3) * .09, wy = tn(u * 24, v * 24, 24, 4) * .09, c1 = vor(u * 3 + wx, v * 3 + wy, 3, 31), c2 = vor(u * 9 + wx, v * 9 + wy, 9, 57), m = tn(u * 6, v * 6, 6, 9) * .5 + .5, m2 = tn(u * 9, v * 9, 9, 13) * .5 + .5;
    const cr = max(sst(.02, .0, c1) * sst(.3, .55, m), sst(.022, .0, c2) * .6 * sst(.56, .8, m2), sst(.11, .0, c1) * .16 * sst(.3, .7, m)), cl = clamp(tn(u * 4, v * 4, 4, 5) * .5 + tn(u * 9, v * 9, 9, 6) * .3 + tn(u * 21, v * 21, 21, 7) * .2 + .5, 0, 1), sc = pow(clamp(tn(u * 90, v * 5, 90, 8) * .5 + .5, 0, 1), 6), i = (y * n + x) * 4;
    d[i] = cr * 255; d[i + 1] = cl * 255; d[i + 2] = sc * 255; d[i + 3] = 255; H[y * n + x] = -cr * .7 + cl * 1.5 - sc * .9 + tn(u * 40, v * 40, 40, 11) * .16;
  }
  return [dataTex(d, n, n), normalTex(H, n, n, 1.5, 1.5)];
}
const alphaOver = { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
function iceMaterial(kind) {                                  // 1: 트랙, 0: 점프대
  const [t, n] = SP.tex; return patch(new THREE.MeshStandardMaterial({ roughness: .1, transparent: true, envMap: SP.env, envMapIntensity: 1.5, ...alphaOver }), { key: 'ice' + kind, u: { tIce: { value: t }, tIceN: { value: n } },
    vp: `${kind ? 'attribute vec3 su;' : ''}varying vec3 vI;varying vec3 vWN;`, vm: kind ? 'vI=su;vWN=normal;' : 'vI=vec3(-position.z+9.,position.x+3.,position.y);vWN=normalize(mat3(modelMatrix)*normal);', fp: 'varying vec3 vI;varying vec3 vWN;uniform sampler2D tIce,tIceN;',
    fm: `{vec2 p=vI.yx;float dist=length(vViewPosition);vec3 Vw=normalize((vec4(vViewPosition,0.)*viewMatrix).xyz),Nw=normalize(vWN),Tw=normalize(vec3(1,0,0)-Nw*Nw.x),Bw=cross(Nw,Tw);
 vec4 a=texture2D(tIce,p/10.);vec3 n1=texture2D(tIceN,p/4.).xyz*2.-1.,n2=texture2D(tIceN,p/20.).xyz*2.-1.;normal=normalize((viewMatrix*vec4(normalize(Nw+Tw*(n1.x*.030+n2.x*.018)+Bw*(n1.y*.030+n2.y*.018)),0.)).xyz);
 vec2 ov=-vec2(dot(Vw,Tw),dot(Vw,Bw))/max(dot(Vw,Nw),.2)*.6;
 float c0=a.r,c1=texture2D(tIce,(p+ov*.4)/8.).r,c2=texture2D(tIce,(p+ov*1.2)/16.+.2).r,c3=texture2D(tIce,(p+ov*2.6)/32.+.6).r,cl=texture2D(tIce,(p+ov*1.9)/32.+.4).g;
 float fr=smoothstep(.50,.80,texture2D(uNz,vec2(p.x/8.,p.y/64.)+.1).g*.45+texture2D(uNz,p/6.4).b*.3+a.g*.25),sk=texture2D(tIce,vec2(p.x/3.2,p.y/32.)).b+.7*texture2D(tIce,vec2(p.x/5.+.4,p.y/64.)).b;
 vec3 ic=mix(vec3(.010,.040,.070),vec3(.045,.165,.225),smoothstep(.3,.78,cl))+vec3(.55,.85,.97)*(c1*.42+c2*.20+c3*.10);ic=mix(ic,vec3(.60,.73,.82),clamp(fr*.34+c0*.55+sk*.30,0.,.8));
 float rim=smoothstep(8.6,11.6,abs(vI.y))*${kind ? '1.' : '0.'};ic=mix(ic,vec3(.42,.80,.95),rim*.6);
 diffuseColor.rgb=ic;roughnessFactor=mix(.05,.42,fr)+.12*min(sk,1.);float bk=pow(max(dot(-Vw,uSun),0.),2.);totalEmissiveRadiance+=ic*(uSunE*(.055+.10*bk+.10*rim)+uAmbE*.35);${kind ? 'diffuseColor.a=1.-smoothstep(330.,520.,dist);' : 'totalEmissiveRadiance+=vec3(.02,.10,.12);'}}` });
}

/* ---------- 트랙 조각 ---------- */
const PROF = (() => { const h = []; for (let i = 0; i <= 14; i++) h.push([8.9 * i / 14, 0]); for (let i = 1; i <= 9; i++) { const u = 8.9 + 3.1 * i / 9; h.push([u, Hice(u)]); } h.push([12.18, 1.98], [12.36, 1.94], [12.5, 1.6], [12.52, .7], [12.3, -.4], [11.4, -1.3]); return [...h.slice(1).reverse().map(p => [-p[0], p[1]]), ...h]; })();
const TRK = { n: 15, rows: 20 };
function makeTrack() {
  const nx = PROF.length, g = new THREE.BufferGeometry(), I = [], n = nx * (TRK.rows + 1); for (const k of ['position', 'normal', 'su']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  for (let j = 0; j < TRK.rows; j++) for (let i = 0; i < nx - 1; i++) { const k = j * nx + i; I.push(k, k + 1, k + nx, k + 1, k + nx + 1, k + nx); } g.setIndex(I); g.boundingSphere = new THREE.Sphere(V3(0, 0, -20), 60);
  const m = new THREE.Mesh(g, SP.iceMat); m.receiveShadow = true; m.renderOrder = -5; SP.grp.add(m); return { m, idx: -99 };
}
function fillTrack(c, idx) {
  c.idx = idx; const s0 = idx * CH, A = c.m.geometry.attributes, P = A.position.array, N = A.normal.array, S = A.su.array, nx = PROF.length, a = V3(), b = V3();
  for (let j = 0; j <= TRK.rows; j++) { const s = s0 + j * CH / TRK.rows, x0 = cx(s), h0 = und(s), dx = (cx(s + .5) - cx(s - .5)), dh = und(s + .5) - und(s - .5) - SL;
    for (let i = 0; i < nx; i++) { const k = (j * nx + i) * 3, p = PROF[i], l = PROF[max(0, i - 1)], r = PROF[min(nx - 1, i + 1)]; P[k] = x0 + p[0]; P[k + 1] = h0 + p[1] - SL * (s - s0); P[k + 2] = -(s - s0); a.set(r[0] - l[0], r[1] - l[1], 0); b.set(dx, dh, -1); a.cross(b).normalize().toArray(N, k); S[k] = (((idx % 16) + 16) % 16) * CH + (s - s0); S[k + 1] = p[0]; S[k + 2] = p[1]; } }
  for (const k in A) A[k].needsUpdate = true; c.m.geometry.boundingSphere.center.x = cx(s0 + 20);
}

/* ---------- 우주선과 장애물 조각 ---------- */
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

/* ---------- 만들기(처음 들어갈 때 한 번) ---------- */
async function buildSpace() {
  if (SP.ready) return; const rest = () => new Promise(r => setTimeout(r, 0)); SP.tex = iceTex(); await rest();
  const A = 47 * PI / 180, E = 19 * PI / 180, sT = V3(sin(A) * cos(E), sin(E), -cos(A) * cos(E)); SP.dir = V3(sT.x, sT.y * CT + sT.z * STL, sT.z * CT - sT.y * STL);
  SP.u = { ...U, uSunT: { value: sT }, uPC: { value: V3(sin(-.66) * 1.92, 0, -cos(-.66) * 1.92) }, uTrav: { value: 0 } };
  const sky = new THREE.Mesh(BG.sky.geometry, new THREE.ShaderMaterial({ uniforms: SP.u, side: THREE.BackSide, depthWrite: false, depthTest: false, vertexShader: GL_VS('', '', 'gl_Position.z=gl_Position.w;'), fragmentShader: GL_SPACE })); sky.frustumCulled = false;
  const sc = new THREE.Scene(), gl = R3.getContext(); sc.add(sky); spaceLight(); gl.depthRange(0, 1); const pm = new THREE.PMREMGenerator(R3); SP.env = pm.fromScene(sc, 0, 50, 40000).texture; pm.dispose(); gl.depthRange(0, .9);
  sky.material.defines = { INWORLD: 1 }; sky.material.depthTest = true; sky.material.needsUpdate = true; sky.renderOrder = 101; sky.onBeforeRender = () => gl.depthRange(.9, 1); sky.onAfterRender = () => gl.depthRange(0, .9);
  SP.grp = new THREE.Group(); SP.grp.visible = false; world.add(SP.grp); SP.grp.add(sky); SP.iceMat = iceMaterial(1); SP.trk = Array.from({ length: TRK.n + 1 }, makeTrack); await rest();
  const rk = SP.rocks = new THREE.InstancedMesh(iceRockGeo(), objMat, 260); rk.frustumCulled = false; rk.renderOrder = -1; SP.grp.add(rk); await rest();
  /* 비행접시와 유리 헬멧 */
  const [hull, lights] = shipGeo(), ship = SP.ship = new THREE.Group(), hm = new THREE.Mesh(hull, objMat), lm = new THREE.Mesh(lights, objMat); hm.receiveShadow = true; hm.renderOrder = lm.renderOrder = -3; ship.add(hm, lm); SP.lights = lm;
  const add = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }, disc = (fs, r) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.ShaderMaterial({ uniforms: U, ...add, vertexShader: 'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 v;${GL_MIST}void main(){float r=length(v);${fs}}` })); m.rotation.x = -HX; m.renderOrder = 3; return m; };
  const glow = SP.glow = disc('float g=pow(max(0.,1.-r),2.2)*1.5+.25*smoothstep(.12,.0,abs(r-.5));gl_FragColor=vec4(vec3(.16,.95,.80)*g*(.9+.1*sin(uTime*23.)),0.);', 2.3); glow.position.y = .07; ship.add(glow); hero.add(ship); ship.visible = false; SP.shp = castProxy(hm);
  const helmM = SP.helmM = patch(new THREE.MeshStandardMaterial({ color: '#dcebf5', roughness: .02, transparent: true, opacity: .13, envMap: SP.env, envMapIntensity: 2.4, depthWrite: false }), { key: 'helm', fl: 'diffuseColor.a=clamp(.10+.75*pow(1.-abs(dot(normal,normalize(vViewPosition))),3.),0.,.8);' });
  const helm = SP.helm = new THREE.Mesh(new THREE.SphereGeometry(.31, 32, 22), helmM); helm.position.set(0, 1.215, .1); helm.renderOrder = 7; helm.visible = false; riderG.add(helm);
  SP.trailMat = new THREE.ShaderMaterial({ uniforms: U, ...add, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide, vertexShader: 'attribute vec3 tr;varying vec3 t;void main(){t=tr;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 t;${GL_MIST}void main(){float a=abs(t.x),n=texture2D(uNz,vec2(t.x*.2,t.y*.12)).r;gl_FragColor=vec4(vec3(.10,.72,.66)*t.z*t.z*(exp(-a*a*5.)*.32+smoothstep(.1,.0,abs(a-.55))*.5)*(.5+n),0.);}` });
  await rest();
  /* 장애물 */
  const G = {}, two = (k, f) => { G[k] = f(1); G[k + 'L'] = f(2.3); }; two('ast', asteroidGeo); await rest(); G.sat = satGeo(); G.crys = crystalGeo(); await rest(); const rampM = iceMaterial(0);
  const mesh = (g, m = objMat, lo) => { const x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; if (lo) { x.hi = g; x.lo = lo; } return x; }, bowl = (r, y, z = 0) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 18), helmM); m.position.set(0, y, z); m.renderOrder = 7; return m; }, grp = (...a) => { const g = new THREE.Group(); g.add(...a); return g; };
  const hole = `vec2 p=v;float R=length(p),sw=.30;vec2 q=vec2(p.x,p.y/.15+.12);float rd=length(q),an=atan(q.y,q.x)/6.2832;
 float ns=.45+1.1*texture2D(uNz,vec2(an*2.+uTime*.22/(.35+rd),rd*1.1)).r;float dop=1.-.55*p.x/max(R,.2);
 float front=smoothstep(.37,.45,rd)*pow(smoothstep(1.02,.42,rd),1.5)*(step(sw,R)+step(R,sw)*step(p.y,0.));
 float back=exp(-pow((R-.42)/.075,2.))*(.35+.65*smoothstep(-.3,.35,p.y))*(.6+.6*texture2D(uNz,vec2(atan(p.y,p.x)/6.2832*2.+uTime*.12,.4)).g);float ph=exp(-pow((R-.322)/.013,2.));
 float I=(front*1.5*ns+back*.95)*dop+ph*.9;vec3 c=mix(vec3(1.,.30,.06),vec3(1.,.84,.60),smoothstep(.1,1.4,I))*I*2.6;float a=smoothstep(sw+.012,sw-.012,R);c+=vec3(1.,.4,.12)*.05*pow(max(0.,1.-R),2.);`;
  const holeM = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, vertexShader: 'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 v;${GL_MIST}void main(){${hole}c=mix(c,vec3(0.),a*(1.-step(p.y,0.)*smoothstep(.0,.3,front)));gl_FragColor=vec4(c,max(a,clamp(I*.5,0.,.8)));}` });
  const make = {
    aster: () => { const m = mesh(G.ast, objMat, G.astL), g = grp(m); m.position.y = .68; g.body = m; return g; },
    sat: () => { const m = mesh(G.sat), g = grp(m); m.scale.setScalar(1.12); m.position.y = .82; g.body = m; return g; },
    crys: () => { const m = mesh(G.crys), g = grp(m); m.scale.setScalar(1.15); g.body = m; return g; },
    scow: () => { const m = mesh(GEO.cow, objMat, GEO.cowL), b = bowl(.42, 1.42, .98), h = grp(m, b), g = grp(h); m.position.y = b.position.y -= .95; m.position.y = -.95; h.scale.setScalar(1.15); g.body = h; return g; },
    spen: i => { const k = i % 3 ? 0 : 1, m = mesh(GEO.peng[k], objMat, GEO.pengL[k]), h = grp(m, bowl(.27, .99, .05)), g = grp(h); h.scale.setScalar(1.15); g.body = h; return g; },
    sfish: () => { const m = mesh(GEO.fish, objMat, GEO.fishL), h = grp(m), g = grp(h); m.scale.setScalar(1.15); g.body = h; return g; },
    hole: () => { const q = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 6.6), holeM), d = disc('float g=pow(max(0.,1.-r),1.6);gl_FragColor=vec4(vec3(1.,.42,.12)*g*(.5+.12*sin(uTime*7.+r*18.)),0.);', 4.4); q.renderOrder = 6; d.position.y = .09; const g = grp(q, d); g.face = q; q.position.y = 1.5; return g; },
    iramp: () => { const m = mesh(GEO.ramp, rampM), e = RAMP.w - .5, pt = (d, i) => [d * e, pow(i / 8 * .985, 1.55) * RAMP.h + .02, -i / 8 * .985 * RAMP.l], ln = d => Array.from({ length: 9 }, (_, i) => pt(d, i)), o = { c: '#35ffd8', em: 4, sn: 0 }, q = mesh(G.neon = G.neon || merge([part(tubG(ln(1), .035, 24, 6), o), part(tubG(ln(-1), .035, 24, 6), o), part(cylG(.04, .04, e * 2, 8), { p: [0, RAMP.h * .98, -RAMP.l * .985], r: [0, 0, HX], ...o })])); q.castShadow = false; m.renderOrder = -4; return grp(m, q); }
  };
  addPools(make); SP.ready = true;
}
function spaceLight() {
  env.dir.copy(SP.dir); U.uSun.value.copy(env.dir); sunLight.color.set('#fff2e2'); sunLight.intensity = 7; hemi.color.set('#56647c'); hemi.groundColor.set('#a9bccb'); hemi.intensity = 2.7; U.uSunE.value.copy(sunLight.color).multiplyScalar(7 / PI); U.uAmbE.value.copy(hemi.color).lerp(hemi.groundColor, .5).multiplyScalar(1.2 / PI);
  U.uMist.value.set(0, 0, 0); U.uGlow.value.set(0, 0, 0); U.uFog.value = 0; U.uDust.value = 0; U.uDisc.value = 1; env.exp = 1.02; env.night = 0; lamp.intensity = 0;
}

/* ---------- 스테이지 전환 ---------- */
function setStage(space) {
  if (STG.space === space) return; Object.assign(STG, space ? SPACE_RULE : SNOW_RULE); FENCE.key = null; const snow = !space;
  for (const m of [...FOREST.near, ...FOREST.sh, FOREST.far, FENCE.m, FENCE.sh, BG.sky, BG.mtn, sledM, ...['pole', 'rock', 'rockF'].flatMap(k => [EDGE[k], EDGE[k].sh])]) m.visible = snow;
  if (space) { JOB.it = null; for (const c of chunks) { c.idx = -99; c.mesh.visible = false; c.trees = []; } GATE.g.visible = GATE.b.visible = false; for (const p of GATE.prox) p[0].visible = false; for (const t of SP.trk) t.idx = -99; spaceLight(); for (const m of [objMat, scarf.material, EDGE.domeM]) m.envMap = SP.env; objMat.envMapIntensity = 1.7; } else U.uFog.value = U.uDust.value = 1;
  SP.grp.visible = SP.ship.visible = SP.helm.visible = space; TRAIL.mesh.material = space ? SP.trailMat : TRAIL.mat; $('bl').textContent = space ? '우주 최고 기록' : '최고 기록'; $('best').textContent = fmt(space ? G.best2 : G.best); $('home').hidden = snow; $('again').textContent = space ? '우주에서 다시' : '다시 타기';
}
function resetSpaceGen() { put('crys', 70, -8.6); put('crys', 70, 8.6); put('aster', 104, -3.6); put('crys', 112, 10.6); put('scow', 138, 0, { lo: 1.5, hi: 8, w: .7 }); put('crys', 146, -10.6); put('sat', 176, -5.4, { rot: .3 }); put('crys', 184, 10.6); GEN.next = 222; GEN.safe = 2.5; GEN.open = { '-1': 0, 1: 0 }; }

/* ---------- 매 프레임 ---------- */
function updateSpace(dt) {
  const s = P.s, a = floor(s / CH) - 1; SP.u.uTrav.value = s % 3200; SP.lights.rotation.y += dt * (1.5 + P.v * .06); SP.ship.children[0].rotation.y -= dt * .8;
  for (let i = a; i < a + TRK.n; i++) if (!SP.trk.some(t => t.idx === i)) { const t = SP.trk.find(t => t.idx < a || t.idx >= a + TRK.n); if (t) fillTrack(t, i); } for (const t of SP.trk) t.m.position.set(0, Yo(t.idx * CH), -(t.idx * CH - O.s));
  let n = 0; const st = 2.6; for (let k = floor(s / st) - 6; k < floor(s / st) + 150 && n < 260; k++) for (let j = 0; j < 2; j++) { const q = h2(k, 201 + j), d = h2(k, 211 + j) < .5 ? -1 : 1, S = k * st + h2(k, 221 + j) * st, z = .16 + pow(h2(k, 231 + j), 3.2) * 3.6, u = d * (14.6 + z * 1.4 + pow(q, 1.6) * 74); if (j && S - s > 170) continue; const x = cx(S) + u, y = Yo(S) + und(S) + (h2(k, 241 + j) * 2 - 1.25) * (2 + abs(u) * .17), t = G.t * (.12 + h2(k, 251 + j) * .3) / (.5 + z); _m.compose(_p.set(x, y, -(S - O.s)), _q.setFromEuler(_e.set(t + q * 9, t * .7 + k, q * 5)), _s.set(z, z * (.7 + q * .5), z)); SP.rocks.setMatrixAt(n++, _m); } SP.rocks.count = n; SP.rocks.instanceMatrix.needsUpdate = true;
  /* 배경 음악: 속도에 맞춰 빨라지는 아르페지오 */
  if (G.mode === 'play' && SND.c) { SP.bt = (SP.bt || 0) - dt; if (SP.bt <= 0) { SP.bt = lerp(.25, .14, clamp(P.v / 70, 0, 1)); const i = SP.bi = ((SP.bi || 0) + 1) % 64, ch = [[0, 7, 12, 15], [-4, 3, 8, 15], [-7, 5, 8, 12], [-2, 5, 10, 14]][i >> 4], f = n => 220 * pow(2, n / 12); tone(f(ch[[0, 2, 1, 3, 2, 1, 3, 2][i % 8]] + (i % 16 > 11 ? 12 : 0)), 0, .5, .055, 'triangle'); if (i % 8 === 0) tone(f(ch[0] - 24), 0, 1.1, .16, 'sine'); } }
}
function spaceThing(a, g, dt, t) {                            // 우주 장애물 움직임. [좌우 회전, 옆 기울기]
  const m = (a.lo + a.hi) / 2, A = (a.hi - a.lo) / 2; g.scale.setScalar(max(.001, sst(480, 415, a.s - P.s)));
  if (a.k === 'scow') { a.u = m + sin(a.t * a.w + a.ph) * A; g.body.position.y = 1.35 + sin(a.t * 1.3 + a.ph) * .22; g.body.rotation.set(sin(a.t * .7 + a.ph) * .5, a.t * .55 + a.ph, cos(a.t * .9) * .6); return [0, 0]; }
  if (a.k === 'sfish') { a.u = m + sin(a.t * a.w + a.ph) * A; const d = cos(a.t * a.w + a.ph), q = clamp(d * 3, -1, 1); g.body.position.y = 1.35 + sin(a.t * 2.1) * .14; g.body.rotation.set(0, (1 - q) * HX + sin(a.t * 9) * .2, sin(a.t * 2.1) * .1); return [0, 0]; }
  if (a.k === 'spen') { const span = max(.1, a.hi - a.lo), q = (a.t * a.w + a.ph) % (span * 2), f = q < span ? q : span * 2 - q; if (!a.fly) { a.u = a.lo + f; g.body.rotation.z = sin(a.t * 6 + a.ph * 5) * .2; g.body.position.y = pow(abs(sin(a.t * 3 + a.ph * 5)), .8) * .5; } return [(q < span ? 1 : -1) * HX, 0]; }
  if (a.k === 'aster') { g.body.rotation.set(a.ph, a.ph * 2 + a.t * .12, a.ph * .7); return [a.rot, 0]; }
  if (a.k === 'sat') { g.body.rotation.set(-.32, 0, .16); return [a.rot, 0]; }
  if (a.k === 'hole') { g.face.quaternion.copy(cam.quaternion); g.face.rotateZ(sin(t * .2 + a.ph) * .12); if (a.s - P.s < 90 && Math.random() < dt * 46) { const q = rnd(0, 6.28), r = rnd(2, 4), p = locate(a.s + sin(q) * r, a.u + cos(q) * r); puff(p.x, p.y + rnd(.2, 2.4), p.z, -cos(q) * r * 1.6 - sin(q) * 2.4, 0, sin(q) * r * 1.6 - cos(q) * 2.4, .6, .05, .02, .9, 1, 0); } return [0, 0]; }
  return [a.rot, 0];
}
/* 블랙홀은 가까이 지나가면 끌어당긴다 */
function holePull(dt) { for (const a of GEN.act) if (a.k === 'hole') { const ds = a.s - P.s; if (ds > -4 && ds < 36) { const du = a.u - P.u; P.vu += du / (abs(du) + 1.2) * 27 * exp(-abs(du) / 4.6) * sst(36, 6, ds) * dt; } } }

/* ---------- 비밀 신호: 납치되는 동안 왼쪽 왼쪽 오른쪽 ---------- */
function secret(c) {
  if (G.mode !== 'crash' || P.dead !== 'ufo' || G.code) return; G.seq = (G.seq + c).slice(-3); const n = G.seq === 'llr' ? 3 : G.seq.endsWith('ll') ? 2 : c === 'l' ? 1 : 0; if (n) tone([523, 659, 988][n - 1], 0, .3, .16, 'square'); else tone(170, 0, .2, .12, 'square');
  if (n === 3) { G.code = 1; [988, 1319, 1568, 1976].forEach((f, i) => tone(f, .12 + i * .08, .4, .13)); pop('외계인이 알아들었어요', 1); }
}
async function warp() {
  if (G.warp) return; G.warp = 1; const w = $('warp'); w.classList.add('on'); const d = floor(P.s); if (d > G.best) { G.best = d; store.set('best', d); inkGate(); } await new Promise(r => setTimeout(r, 480));
  try { await buildSpace(); } catch (e) { console.error(e); w.classList.remove('on'); G.code = 0; G.warp = 0; over(); return; }
  start(true); for (const g of POOLALL) if (TYPES[g.kind].space) { g.userData.v = g.visible; g.visible = true; } update(.001); draw(.001); for (const g of POOLALL) if (TYPES[g.kind].space) g.visible = GEN.act.some(a => a.g === g); G.last = 0; w.classList.remove('on'); G.warp = 0; pop('숨은 스테이지: 우주', 1);
}
