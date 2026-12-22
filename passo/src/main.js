import * as THREE from 'three';
import {R,M,at,tan,roadY,clamp,lerp,ss,rng} from './route.js';
import * as G from './glsl.js';
import * as T from './tex.js';
import * as W from './world.js';
import * as C from './car.js';
import * as F from './film.js';
import * as X from './post.js';
import {Sound} from './sound.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const $=id=>document.getElementById(id);
export function boot(progress){return new Promise((ok,bad)=>{
  const canvas=$('c');let rn;
  try{rn=new THREE.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance',stencil:false})}catch(e){bad(e);return}
  rn.autoClear=false;rn.info.autoReset=false;rn.shadowMap.enabled=false;rn.toneMapping=THREE.NoToneMapping;rn.outputColorSpace=THREE.LinearSRGBColorSpace;rn.sortObjects=true;rn.setPixelRatio(1);
  const U={};const u=(k,v)=>U[k]||(U[k]={value:v});
  // shared uniforms
  u('uT',0);u('uFr',0);u('uFL',new THREE.Vector4(0,0,0,0));u('uHSz',2048);u('uDusk',1);u('uGlow',1);u('uTun',0);u('uWet',.7);u('uStars',.6);u('uSun',V(-.985,0,.172).normalize());u('uAmbU',V());u('uAmbD',V());u('uFog',new THREE.Vector4(.004,.03,0,0));u('uNoise',null);
  u('uHM',new THREE.Matrix4());u('uHS',null);u('uHP0',V());u('uHP1',V());u('uHF',V(0,0,1));u('uHR',V(1,0,0));u('uHU',V(0,1,0));u('uHI',0);u('uHB',0);u('uTP',V());u('uTF',V());u('uTR',V());u('uTI',0);
  u('uTm',0);
  const steps=[];const scene=new THREE.Scene(),shScene=new THREE.Scene();scene.matrixWorldAutoUpdate=true;
  const mk=(v,f,un={},o={})=>new THREE.ShaderMaterial({vertexShader:v,fragmentShader:f,uniforms:{...U,...un},side:THREE.DoubleSide,...o});
  const cam=new THREE.PerspectiveCamera(50,16/9,.15,3200),cam2=new THREE.PerspectiveCamera(50,16/9,.15,3200);cam.layers.enable(1);
  const S={};let world,terr,plants,car={};
  const nBlend={blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor,transparent:true,depthWrite:false};
  steps.push(['빛과 재질',()=>{U.uNoise.value=T.noiseTex();S.signs=T.signTex();S.fir=T.firTex();S.frond=T.frondTex();S.grass=T.grassTex()}]);
  steps.push(['도로와 마을',()=>{
    S.stat=mk(G.STATIC_V,G.STATIC_F,{uSigns:{value:S.signs}});S.uRM={value:new THREE.Matrix4()};S.uRefl={value:null};S.uReflOn={value:1};
    S.wet=mk(G.WET_V,G.WET_F,{uRM:S.uRM,uRefl:S.uRefl,uReflOn:S.uReflOn,uFin:{value:M.arch}});
    world=W.buildWorld({stat:S.stat,wet:S.wet});scene.add(world.group);world.group.children.forEach(m=>{if(m.name==='wet')m.layers.set(1)})}]);
  steps.push(['산과 호수',()=>{const pt=[M.tun0,M.tun1].map((s,i)=>{const p=at(s),t=tan(s);if(i)t.negate();return[new THREE.Vector4(p.x,p.y,p.z,0),new THREE.Vector2(t.x,t.z)]});
    S.terr=mk(G.TERR_V,G.TERR_F,{uPort:{value:pt.map(p=>p[0])},uPortD:{value:pt.map(p=>p[1])}});terr=W.buildTerrain(S.terr);scene.add(...terr.mesh);
    S.uWM={value:new THREE.Matrix4()};S.uWR={value:null};S.wLow={value:0};S.wUp={value:0};
    const wm=on=>mk(G.WATER_V,G.WATER_F,{uWM:S.uWM,uWR:S.uWR,uWOn:on});
    const g=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);const lo=new THREE.Mesh(g,wm(S.wLow));lo.scale.set(640,1,460);lo.position.set(70,W_LOW,0);const up=new THREE.Mesh(new THREE.PlaneGeometry(1,1,1,1).rotateX(-Math.PI/2),wm(S.wUp));up.scale.set(2600,1,1500);up.position.set(-1300-246,W_UP,150);
    S.lo=lo;S.up=up;
    // upper water is trimmed to the dam curve
    {const sh=[],N=40,p=[],ix=[];for(let i=0;i<=N;i++){const z=lerp(-190,190,i/N),x=W_damX(clamp(z,-160,160))-3.5;p.push(x,0,z,-420,0,z)}for(let i=0;i<N;i++){const a=i*2;ix.push(a,a+1,a+2,a+2,a+1,a+3)}const b=p.length/3;p.push(-420,0,-900,-420,0,1300,-2900,0,-900,-2900,0,1300);ix.push(b,b+1,b+2,b+2,b+1,b+3);const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(p),3));gg.setIndex(ix);up.geometry=gg;up.scale.set(1,1,1);up.position.set(0,W_UP,0)}
    for(const m of[lo,up]){m.renderOrder=6;m.layers.set(1);scene.add(m);m.frustumCulled=false}}]);
  steps.push(['숲',()=>{const tk=(tex,k)=>mk(G.TREE_V,G.TREE_F,{uMap:{value:tex},uKind:{value:k}});S.mfir=tk(S.frond,0);S.mfar=tk(S.fir,1);S.mgr=tk(S.grass,2);
    plants=W.buildPlants({fir:S.mfir,far:S.mfar,grass:S.mgr},terr.look);scene.add(plants.group);plants.group.children.forEach(m=>{if(m.name==='grass')m.layers.set(1)});
    S.cull=[...world.group.children,...terr.mesh,...plants.group.children];
    // depth-only twins for the headlight shadow map
    const dm=new THREE.ShaderMaterial({vertexShader:'void main(){gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}',fragmentShader:G.DEPTH_F,side:THREE.DoubleSide});
    const td=new THREE.ShaderMaterial({vertexShader:G.TREE_V,fragmentShader:G.TREE_DEPTH_F,side:THREE.DoubleSide,uniforms:{uTm:U.uTm,uMap:{value:S.frond},uKind:{value:0}}});
    world.group.children.forEach(m=>{if(m.name!=='wet')shScene.add(new THREE.Mesh(m.geometry,dm))});plants.group.children.forEach(m=>{if(m.name==='fir')shScene.add(new THREE.Mesh(m.geometry,td))});shScene.children.forEach(m=>m.matrixAutoUpdate=false)}]);
  steps.push(['자동차',()=>{const g=C.buildCar();const lp=[...Array(10)].map(()=>new THREE.Vector4()),lc=[...Array(10)].map(()=>V());
    const cu={uLP:{value:lp},uLC:{value:lc},uPaint:{value:V(.86,.128,.010)},uTunC:{value:0},uBrake:{value:0},uStreet:{value:0},uHead:{value:0},uSkyV:{value:1},uTree:{value:0},uRoadS:{value:0},uExpG:{value:0},uGnd:{value:V()},uC2W:{value:new THREE.Matrix3()},uCarP:{value:V()}};car.u=cu;
    const m=(w,s=0)=>mk(C.CAR_V,C.CAR_F,{...cu,uIsWheel:{value:w},uSpin:{value:s}});const mb=m(0),mw=m(1),ms=m(1,1);S.carM=[mb,mw,ms];
    car.root=new THREE.Group();car.body=new THREE.Group();car.root.rotation.order='YXZ';car.body.rotation.order='YXZ';car.body.add(new THREE.Mesh(g.body,mb),new THREE.Mesh(g.parts,mb));car.root.add(car.body);car.w=[];
    const gf=[g.wheel(C.RF,.265),g.spokes(C.RF,.265),g.blur(C.RF,.265)],gr=[g.wheel(C.RR,.335),g.spokes(C.RR,.335),g.blur(C.RR,.335)];
    for(const[sx,z,rr,tr,gg]of[[1,C.WF,C.RF,C.TF,gf],[-1,C.WF,C.RF,C.TF,gf],[1,C.WR,C.RR,C.TR,gr],[-1,C.WR,C.RR,C.TR,gr]]){const h=new THREE.Group(),sp=new THREE.Group();h.position.set(sx*tr,rr,z);sp.scale.x=sx;const a=new THREE.Mesh(gg[0],mw),b=new THREE.Mesh(gg[1],mw),c=new THREE.Mesh(gg[2],ms);sp.add(a,b,c);h.add(sp);car.root.add(h);car.w.push({h,sp,b,c,rr,front:z>0,sx})}
    car.root.traverse(o=>{o.frustumCulled=false;o.renderOrder=-3});scene.add(car.root);
    // contact shade
    const am=new THREE.ShaderMaterial({vertexShader:'varying vec2 q;void main(){q=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 q;void main(){vec2 d=max(abs(q)-vec2(.72,1.95),0.);float a=exp(-dot(d,d)*9.);float e=smoothstep(1.7,1.2,abs(q.x))*smoothstep(3.1,2.6,abs(q.y));gl_FragColor=vec4(vec3(1.-.86*a*e),1.);}',transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.ZeroFactor,blendDst:THREE.SrcColorFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
    const ag=new THREE.PlaneGeometry(3.4,6.2).rotateX(-Math.PI/2);car.ao=new THREE.Mesh(ag,am);car.ao.position.y=.022;car.ao.layers.set(1);car.ao.renderOrder=7;car.root.add(car.ao)}]);
  steps.push(['타이어 자국',()=>{const N=S.mN=9000,g=new THREE.BufferGeometry(),P=S.mP=new THREE.BufferAttribute(new Float32Array(N*12),3),A=S.mA=new THREE.BufferAttribute(new Float32Array(N*12),3),ix=new Uint32Array(N*6);for(let i=0;i<N;i++){const a=i*4;ix.set([a,a+1,a+3,a,a+3,a+2],i*6)}P.setUsage(THREE.DynamicDrawUsage);A.setUsage(THREE.DynamicDrawUsage);g.setAttribute('position',P);g.setAttribute('aM',A);g.setIndex(new THREE.BufferAttribute(ix,1));g.setDrawRange(0,0);
    const m=new THREE.Mesh(g,mk(G.MARK_V,G.MARK_F,{},{transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.SrcAlphaFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-6}));m.frustumCulled=false;m.renderOrder=6;m.layers.set(1);S.marks=m;scene.add(m)}]);
  steps.push(['하늘과 안개',()=>{const sky=new THREE.Mesh(new THREE.SphereGeometry(1,48,32),mk(G.SKY_V,G.SKY_F,{},{depthWrite:false}));sky.frustumCulled=false;sky.renderOrder=-10;sky.material.depthTest=true;sky.renderOrder=9;scene.add(sky);
    const quad=()=>{const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3));g.setIndex([0,1,2,0,2,3]);return g};
    {const g=quad(),n=W.GLOWS.length,a=new Float32Array(n*4),c=new Float32Array(n*4);W.GLOWS.forEach((q,i)=>{a.set([q.p.x,q.p.y,q.p.z,q.s],i*4);c.set([...q.c,q.k],i*4)});g.setAttribute('aP',new THREE.InstancedBufferAttribute(a,4));g.setAttribute('aC',new THREE.InstancedBufferAttribute(c,4));g.instanceCount=n;const m=new THREE.Mesh(g,mk(G.GLOW_V,G.GLOW_F,{uAsp:{value:new THREE.Vector2(1,1)}},nBlend));m.frustumCulled=false;m.renderOrder=20;scene.add(m)}
    {const g=quad();car.fP=new THREE.InstancedBufferAttribute(new Float32Array(16),4);car.fC=new THREE.InstancedBufferAttribute(new Float32Array(16),4);g.setAttribute('aP',car.fP);g.setAttribute('aC',car.fC);g.instanceCount=4;const m=new THREE.Mesh(g,mk(G.GLOW_V,G.GLOW_F,{uAsp:{value:new THREE.Vector2(1,1)}},nBlend));m.frustumCulled=false;m.renderOrder=22;scene.add(m)}
    {const g=quad(),N=460;S.sN=N;S.sP=new THREE.InstancedBufferAttribute(new Float32Array(N*4),4);S.sC=new THREE.InstancedBufferAttribute(new Float32Array(N*4),4);g.setAttribute('aP',S.sP);g.setAttribute('aC',S.sC);g.instanceCount=N;const m=new THREE.Mesh(g,mk(X.SPRAY_V,X.SPRAY_F,{},{...nBlend,blendDst:THREE.OneMinusSrcAlphaFactor}));m.frustumCulled=false;m.renderOrder=15;scene.add(m)}}]);
  // ---------- targets ----------
  const HF=THREE.HalfFloatType;const rt=(w,h,o={})=>new THREE.WebGLRenderTarget(w,h,{type:HF,format:THREE.RGBAFormat,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:false,...o});
  let RT=null,size={w:0,h:0};const HMAP=2048;let RS={msaa:4,refl:.5};let out={w:0,h:0};
  function targets(w,h){if(RT)for(const k in RT){const q=RT[k];if(k==='sh')continue;(Array.isArray(q)?q:[q]).forEach(x=>{x.depthTexture?.dispose();x.dispose()})}
    const sh=RT?.sh||(()=>{const d=new THREE.DepthTexture(HMAP,HMAP,THREE.UnsignedIntType);d.minFilter=d.magFilter=THREE.NearestFilter;return new THREE.WebGLRenderTarget(HMAP,HMAP,{depthTexture:d,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter})})();
    const d=new THREE.DepthTexture(w,h,THREE.UnsignedIntType);d.minFilter=d.magFilter=THREE.NearestFilter;const e=v=>Math.max(2,Math.round(v));
    RT={sh,main:rt(w,h,{depthBuffer:true,depthTexture:d,samples:RS.msaa}),refl:rt(e(w*RS.refl),e(h*RS.refl),{depthBuffer:true,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter}),wat:rt(e(w*RS.refl),e(h*RS.refl),{depthBuffer:true,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter}),vol:rt(e(w/2),e(h/2)),mix:rt(w,h),ha:rt(w,h),hb:rt(w,h),comp:rt(w,h),ldr:rt(w,h),st:rt(e(w/8),e(h/8)),dn:[],up:[]};
    let a=e(w/2),b=e(h/2);for(let i=0;i<7&&Math.min(a,b)>4;i++){RT.dn.push(rt(a,b));RT.up.push(rt(a,b));a=e(a/2);b=e(b/2)}
    size={w,h}}
  // ---------- full-screen passes ----------
  const fsCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1),fsG=new THREE.PlaneGeometry(2,2),fsM=new THREE.Mesh(fsG),fsS=new THREE.Scene();fsM.frustumCulled=false;fsS.add(fsM);
  const pm=(f,un)=>new THREE.ShaderMaterial({vertexShader:X.FS_V,fragmentShader:f,uniforms:un,depthTest:false,depthWrite:false});
  const pass=(m,t)=>{fsM.material=m;rn.setRenderTarget(t);rn.render(fsS,fsCam)};
  const IVP=new THREE.Matrix4(),PVP=new THREE.Matrix4(),CP2=new THREE.Matrix4();
  const vl=[...Array(12)].map(()=>new THREE.Vector4()),vc=[...Array(12)].map(()=>V());
  const mVol=pm(X.VOL_F,{...U,tD:{value:null},uIVP:{value:IVP},uVL:{value:vl},uVC:{value:vc},uMist:{value:new THREE.Vector4(1,0,3,0)},uVR:{value:new THREE.Vector2()},uVG:{value:.03}});
  const RES={value:new THREE.Vector2()},CVP=new THREE.Matrix4(),LVP=new THREE.Matrix4(),LCAR=new THREE.Matrix4(),lastCar=new THREE.Matrix4(),lastVP=new THREE.Matrix4();let hist=null,fr=0,still=0;
  const mMix=pm(X.MIX_F,{tC:{value:null},tD:{value:null},tV:{value:null},uRes:RES});
  const EYE={value:V()};const mTaa=pm(X.TAA_F,{uEye:EYE,tC:{value:null},tH:{value:null},uIVP:{value:IVP},uCVP:{value:CVP},uPVP:{value:LVP},uCar:{value:LCAR},uRes:RES,uA:{value:1},uStill:{value:0}});
  const mStr=pm(X.STR_F,{tC:{value:null},uAsp:{value:1.78}});const mMb=pm(X.MB_F,{uEye:EYE,tC:{value:null},uIVP:{value:IVP},uCVP:{value:CVP},uPVP:{value:PVP},uCar:{value:CP2},uRes:RES,uShut:{value:1}});
  const mOut=pm(X.OUT_F,{tC:{value:null},uIn:RES,uOut:{value:new THREE.Vector2()},uSh:{value:.13},uFr:U.uFr});
  const halton=(i,b)=>{let f=1,r=0;while(i>0){f/=b;r+=f*(i%b);i=Math.floor(i/b)}return r};
  const mDn=pm(X.DOWN_F,{tC:{value:null},uPx:{value:new THREE.Vector2()},uFirst:{value:0}}),mUp=pm(X.UP_F,{tC:{value:null},tB:{value:null},uPx:{value:new THREE.Vector2()},uK:{value:1}});
  const mFin=pm(X.FIN_F,{tC:{value:null},tB:{value:null},tS:{value:null},uExpo:{value:1},uFade:{value:1},uTm:{value:0},uAsp:{value:1.78},uRes:{value:new THREE.Vector2()}});
  // ---------- mirrored cameras ----------
  const vcam=new THREE.PerspectiveCamera();const pl=new THREE.Plane(),cp=new THREE.Vector4(),qv=new THREE.Vector4();
  function mirror(tm,pt,n,target){const cw=V().setFromMatrixPosition(cam.matrixWorld);const view=V().subVectors(pt,cw);if(view.dot(n)>-.02)return false;view.reflect(n).negate().add(pt);const rot=new THREE.Matrix4().extractRotation(cam.matrixWorld);const look=V(0,0,-1).applyMatrix4(rot).add(cw);const tg=V().subVectors(pt,look).reflect(n).negate().add(pt);
    vcam.position.copy(view);vcam.up.set(0,1,0).applyMatrix4(rot).reflect(n);vcam.lookAt(tg);vcam.far=cam.far;vcam.near=cam.near;vcam.updateMatrixWorld();vcam.matrixWorldInverse.copy(vcam.matrixWorld).invert();vcam.projectionMatrix.copy(cam.projectionMatrix);
    tm.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    pl.setFromNormalAndCoplanarPoint(n,pt).applyMatrix4(vcam.matrixWorldInverse);cp.set(pl.normal.x,pl.normal.y,pl.normal.z,pl.constant);const P=vcam.projectionMatrix,e=P.elements;qv.set((Math.sign(cp.x)+e[8])/e[0],(Math.sign(cp.y)+e[9])/e[5],-1,(1+e[10])/e[14]);cp.multiplyScalar(2/cp.dot(qv));e[2]=cp.x;e[6]=cp.y;e[10]=cp.z+1-.003;e[14]=cp.w;vcam.projectionMatrixInverse.copy(P).invert();
    rn.setRenderTarget(target);rn.setClearColor(0x05070c,1);rn.clear();rn.render(scene,vcam);return true}
  // ---------- frame state ----------
  const hcam=new THREE.PerspectiveCamera(78,1.55,.45,135),bias=new THREE.Matrix4();const o3=[0,0,0];let aspect=16/9;
  const skyA=(d,dusk,glow,sun)=>{const e=Math.max(d.y,0),w=.5+.5*(d.x*sun.x+d.z*sun.z)/Math.max(1e-4,Math.hypot(d.x,d.z));const zen=[lerp(.0035,.013,dusk),lerp(.006,.026,dusk),lerp(.016,.072,dusk)],hor=[lerp(.010,.05,dusk),lerp(.015,.078,dusk),lerp(.032,.155,dusk)],k=1-Math.exp(-e*3.4);return[0,1,2].map(i=>lerp(hor[i],zen[i],k))};
  function setCam(c,q,t){c.position.copy(q.p);c.up.set(0,1,0);c.lookAt(q.l);if(q.roll)c.rotateZ(q.roll);
    // keep horizontal coverage on tall screens
    let f=q.fov;if(aspect<1.5){const hx=2*Math.atan(Math.tan(f*Math.PI/360)*1.5);f=Math.min(100,2*Math.atan(Math.tan(hx/2)/Math.max(aspect,.62))*180/Math.PI*lerp(.82,1,ss(.5,1.5,aspect)))}
    c.fov=f;c.aspect=aspect;c.updateProjectionMatrix();c.updateMatrixWorld();c.matrixWorldInverse.copy(c.matrixWorld).invert()}
  function placeCar(P,root=car.root,body=car.body){root.position.copy(P.p);root.rotation.set(-P.sl,P.yaw,0);body.rotation.set(P.pitch,0,P.roll);body.position.y=P.bump-.006;root.updateMatrixWorld(true)}
  const pkW=new Float64Array(16),pkF=new Float64Array(16),pkL=new Array(16);
  function pick(list,out,cols,p,rad,scale,n,bias2){let c=0;const rr=rad*rad;for(let i=0;i<list.length;i++){const l=list[i],dx=l.p.x-p.x,dy=l.p.y-p.y,dz=l.p.z-p.z,d2=dx*dx+dy*dy+dz*dz;if(d2>rr)continue;const f=1-d2/rr,w=l.i*f*f/(d2+bias2);if(c>n&&w<=pkW[n])continue;let j=Math.min(c,n);while(j>0&&pkW[j-1]<w){pkW[j]=pkW[j-1];pkF[j]=pkF[j-1];pkL[j]=pkL[j-1];j--}pkW[j]=w;pkF[j]=f;pkL[j]=l;if(c<=n)c++}
    const lim=c>n?pkW[n]:0;for(let i=0;i<n;i++){if(i>=c){out[i].set(0,-999,0,.1);cols[i].set(0,0,0);continue}const l=pkL[i],w=clamp((pkW[i]-lim)/(pkW[i]*.35+1e-9)),k=l.i*scale*w*Math.min(1,pkF[i]*2.5)*(n===12?l.vol:1);out[i].set(l.p.x,l.p.y,l.p.z,l.i>30?.10:.05);cols[i].set(l.c[0]*k,l.c[1]*k,l.c[2]*k)}}
  let dbg={};
  function frame(t,wall=0){
    t=clamp(t,0,F.DUR);const sh=F.shotAt(t),P=F.pose(t);let q=F.camAt(sh,t);
    if(dbg.cam)q=dbg.cam(P,t);
    const gy=terr.look(q.p.x,q.p.z);if(!(q.p.x<-190&&Math.abs(q.p.z)<175)&&!(P.s>M.tun0-30&&P.s<M.tun1+25))q.p.y=Math.max(q.p.y,Math.max(gy,W_LOW)+.35);
    const dtS=1/50;const t2=Math.max(sh.t0,t-dtS),q2=dbg.cam?dbg.cam(F.pose(t2),t2):F.camAt(sh,t2);const kS=t-t2>1e-5?dtS/(t-t2):0;if(!(q2.p.x<-190&&Math.abs(q2.p.z)<175)&&!(P.s>M.tun0-30&&P.s<M.tun1+25))q2.p.y=Math.max(q2.p.y,Math.max(terr.look(q2.p.x,q2.p.z),W_LOW)+.35);
    return core({t,sh,P,q,P2:F.pose(t2),q2,kS,wall,on:t<.75?0:(t<.86?1:t<.94?.12:1),rf:F.rolled(t)})}
  // which tiles can be seen from each stretch of road (worked out once, offline)
  const pvs=(()=>{try{if(!PVS||!PVS.n)return null;const b=atob(PVS.b),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a}catch(e){return null}})();let pvAt=-2,lastW=null,lastWk=0;
  function seen(s){const L=S.cull;if(s<0||!pvs||PVS.n!==L.length){if(pvAt!==-1){for(const m of L)m.visible=true;pvAt=-1}return}const b=clamp(Math.round(s/PVS.step),0,PVS.bins-1);if(b===pvAt)return;pvAt=b;const w=Math.ceil(PVS.n/8),o=b*w,c=at(b*PVS.step);for(let i=0;i<L.length;i++){const m=L[i];m.visible=(pvs[o+(i>>3)]>>(i&7)&1)===1&&(m.name!=='grass'||m.geometry.boundingSphere.center.distanceTo(c)<m.geometry.boundingSphere.radius+250)}}
  // one picture from a car pose and a camera; shared by the film and the game
  function core(o){const{t,sh,P,q,q2,kS}=o,wall=o.wall||0;seen(sh.game&&!dbg.all?P.s:-1);
    setCam(cam,q,t);setCam(cam2,q2,t);
    // previous car matrix for motion blur
    placeCar(o.P2);const pm_=car.root.matrixWorld.clone();placeCar(P);CP2.copy(pm_).multiply(car.root.matrixWorld.clone().invert());
    CVP.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
    // sub-pixel jitter for temporal anti-aliasing
    const cont=hist&&hist.sh===sh&&Math.abs(t-hist.t)<.2&&!dbg.reset;still=cont&&t===hist.t?still+1:0;fr=cont?fr+1:0;U.uFr.value=fr;{const i=fr%16+1,jx=(halton(i,2)-.5)*2/size.w,jy=(halton(i,3)-.5)*2/size.h;cam.projectionMatrix.elements[8]+=jx;cam.projectionMatrix.elements[9]+=jy;cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()}
    LVP.copy(cont?lastVP:CVP);LCAR.copy(cont?lastCar:car.root.matrixWorld).multiply(car.root.matrixWorld.clone().invert());lastVP.copy(CVP);lastCar.copy(car.root.matrixWorld);hist={sh,t};
    IVP.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse).invert();PVP.multiplyMatrices(cam2.projectionMatrix,cam2.matrixWorldInverse);
    // where is the camera, where is the car
    const s=P.s,camS=clamp(s+V().subVectors(q.p,P.p).dot(tan(s)),0,R.n);const A=k=>F.AIR[k](s);const inT=x=>ss(M.tun0-1,M.tun0+9,x)*(1-ss(M.tun1-9,M.tun1+1,x));
    const inside=!sh.high&&camS>M.tun0-2&&camS<M.tun1+2;const air=inside?camS:s;const AC=k=>F.AIR[k](sh.game?s:inside||sh.port?camS+(sh.port?8:0):s);
    U.uT.value=t;U.uTm.value=t+wall*0;U.uDusk.value=AC('dusk');U.uGlow.value=AC('glow');U.uTun.value=inside?inT(camS):0;U.uWet.value=A('wet')*(sh.game?lerp(1,.84,ss(M.gas+40,M.lake1,s)):1);{const fl=o.fill||0;U.uFL.value.set(P.p.x-Math.sin(P.yaw)*2.5,P.p.y+4.2,P.p.z-Math.cos(P.yaw)*2.5,fl)}U.uStars.value=1.1-U.uDusk.value;
    const g=U.uGlow.value,du=U.uDusk.value,sa=skyA(V(0,.55,1),du,g,U.uSun.value),sb=skyA(V(0,.1,1),du,g,U.uSun.value);U.uAmbU.value.set(sa[0]*1.25+.020*g,sa[1]*1.25+.013*g,sa[2]*1.25+.010*g);U.uAmbD.value.set(sb[0]*.30,sb[1]*.27,sb[2]*.24);
    const by=roadY(s);U.uFog.value.set(A('fog')*(sh.high?.42:1),.028,Math.min(by,q.p.y)-2,0);
    // lights of the car
    const on=o.on;const hb=A('high');const mw=car.body.matrixWorld;const hp=(x,y,z)=>V(x,y,z).applyMatrix4(mw);U.uHP0.value.copy(hp(.67,.60,1.98));U.uHP1.value.copy(hp(-.67,.60,1.98));
    const f=V(0,-.012,1).transformDirection(mw),rgt=V(-1,0,0).transformDirection(mw),up=V().crossVectors(rgt,f);U.uHF.value.copy(f);U.uHR.value.copy(rgt);U.uHU.value.copy(up);U.uHI.value=on*480;U.uHB.value=hb;
    U.uTP.value.copy(hp(0,.735,-2.42));U.uTF.value.set(0,0,-1).transformDirection(mw);U.uTI.value=(.30+.95*P.brake)*1.0;
    hcam.position.copy(hp(0,.60,1.98));hcam.up.copy(up);hcam.lookAt(V().copy(hcam.position).add(f));hcam.updateMatrixWorld();hcam.matrixWorldInverse.copy(hcam.matrixWorld).invert();U.uHM.value.multiplyMatrices(hcam.projectionMatrix,hcam.matrixWorldInverse);
    // car material
    const cu=car.u;cu.uBrake.value=P.brake;cu.uHead.value=on;cu.uTunC.value=inT(s);cu.uSkyV.value=1-inT(s)*.97;cu.uTree.value=A('tree');cu.uStreet.value=A('street');cu.uRoadS.value=s;cu.uCarP.value.copy(at(s));cu.uExpG.value=clamp(P.a/10)*.8+.1;
    pick(W.LAMPS,cu.uLP.value,cu.uLC.value,V().copy(P.p).add(V(0,1,0)),46,1/9,10,3);W.bakeE(P.p.x,P.p.y+.1,P.p.z,0,1,0,o3);const rl=ss(-3,0,P.v);cu.uGnd.value.set(U.uAmbU.value.x*.05+o3[0]*.10+on*.020,U.uAmbU.value.y*.05+o3[1]*.10+on*.019,U.uAmbU.value.z*.05+o3[2]*.10+on*.017);
    for(const w of car.w){const roll=w.front||o.rr===undefined?o.rf:o.rr;w.h.rotation.y=w.front?P.steer:0;const an=roll/w.rr;w.sp.rotation.x=an;const fast=P.v>9&&!(o.lockR&&!w.front)||!!o.spinR&&!w.front;w.b.visible=!fast;w.c.visible=fast}car.root.updateMatrixWorld(true);
    // flares
    const camD=V();[[.67,.60,1.96],[-.67,.60,1.96]].forEach((h,i)=>{const p=hp(...h);camD.subVectors(q.p,p);const d=camD.length();const fa=Math.max(0,camD.dot(f)/d);const k=on*(Math.pow(fa,10)*4.2+Math.pow(fa,2.5)*.8)*lerp(.55,1,ss(3,18,d));car.fP.array.set([p.x,p.y,p.z,lerp(.34,.95,ss(3,30,d))],i*4);car.fC.array.set([1,.95,.86,k],i*4)});
    [[.72,.735,-2.30],[-.72,.735,-2.30]].forEach((h,i)=>{const p=hp(...h);camD.subVectors(q.p,p);const d=camD.length();const ba=Math.max(0,camD.dot(U.uTF.value)/d);car.fP.array.set([p.x,p.y,p.z,.6],(i+2)*4);car.fC.array.set([1,.05,.02,ba*(.35+1.6*P.brake)],(i+2)*4)});car.fP.needsUpdate=car.fC.needsUpdate=true;
    // spray
    if(o.fx){o.fx(S.sP.array,S.sC.array,U,V);S.sP.needsUpdate=S.sC.needsUpdate=true}else{const rate=110,N=180,m0=Math.floor(t*rate);for(let k=0;k<N;k++){const m=m0-k,te=m/rate,j=k*4;const age=t-te,life=1.15;if(te<F.T0||age>life){S.sP.array[j+3]=0;S.sC.array[j+3]=0;continue}const h=x=>{const v=Math.sin(m*12.9898+x*78.233)*43758.5453;return v-Math.floor(v)};const Q=F.pose(te);const wet=F.AIR.wet(Q.s);const a=ss(6,34,Q.v)*wet*Math.pow(1-age/life,1.6)*Math.min(1,age*14)*.16;if(a<.003){S.sP.array[j+3]=0;S.sC.array[j+3]=0;continue}
        const y=Q.yaw,fx=Math.sin(y),fz=Math.cos(y),sd=(m&1?1:-1)*(.82+(h(1)-.5)*.3),bk=-1.7,sp=Q.v*.30*(1-age*.35)*age;const px=Q.p.x+fz*sd+fx*(bk+sp)+fz*(h(2)-.5)*age*2.6,pz=Q.p.z-fx*sd+fz*(bk+sp)-fx*(h(2)-.5)*age*2.6,py=Q.p.y+.18+age*(.7+h(3)*1.5)-age*age*.5;W.bakeE(px,py,pz,0,1,0,o3,1);const dx=px-U.uTP.value.x,dy=py-U.uTP.value.y,dz=pz-U.uTP.value.z,r2=dx*dx+dy*dy+dz*dz,tr=U.uTI.value*1.25/(r2+1.4);const am=U.uAmbU.value;const vis=1-inT(s);
        S.sP.array.set([px,py,pz,.22+age*(1.3+h(4))],j);S.sC.array.set([am.x*1.3*vis+o3[0]*.42+tr,am.y*1.3*vis+o3[1]*.42+tr*.05,am.z*1.3*vis+o3[2]*.42+tr*.03,a],j)}S.sP.needsUpdate=S.sC.needsUpdate=true}
    // air
    const fw=V(0,0,-1).transformDirection(cam.matrixWorld);pick(W.LAMPS,vl,vc,V().copy(q.p).addScaledVector(fw,sh.high?30:14),sh.high?140:80,1,12,60);
    const mb=sh.water==='low'?W_LOW+.2:sh.water==='up'&&!sh.high?Math.min(by,49):by;mVol.uniforms.uMist.value.set(A('mist')*(inside?.7:1)*(sh.high?.55:1)*(sh.mk||1),mb,sh.high?7:2.6,0);{const cd=q.p.distanceTo(P.p);if(sh.high&&cd<150)mVol.uniforms.uVR.value.set(Math.max(1,cd-34),cd+70);else mVol.uniforms.uVR.value.set(0,0);mVol.uniforms.uVG.value=sh.high?.30:.017}
    if(!sh.game)plants.group.children.forEach(m=>{if(m.name==='grass')m.visible=!sh.high});
    // ---------- render ----------
    rn.info.reset();U.uHS.value=null;rn.setRenderTarget(RT.sh);rn.clear();if(on>.2)rn.render(shScene,hcam);U.uHS.value=RT.sh.depthTexture;
    S.uRefl.value=null;S.uWR.value=null;
    // road mirror follows the car, or the camera when it looks at another stretch
    {const rs=sh.high?s:clamp(s,0,R.n);const p=at(rs),n=V(0,1,0),tn=tan(rs);const sl=(roadY(rs+1)-roadY(rs-1))/2;n.set(-tn.x*sl,1,-tn.z*sl).normalize();{const fy=V(0,0,-1).transformDirection(cam.matrixWorld);fy.y=0;fy.normalize().multiplyScalar(900).add(q.p).project(cam);const hh=sh.game&&fy.z<1?clamp((fy.y*.5+.5)+.24,.3,1):1;RT.refl.scissorTest=hh<1;RT.refl.scissor.set(0,0,RT.refl.width,Math.ceil(RT.refl.height*hh))}S.uReflOn.value=!sh.high&&mirror(S.uRM.value,p,n,RT.refl)?1:0}
    S.wLow.value=S.wUp.value=0;if(sh.water&&sh.game&&cont&&fr>2&&(fr&1)&&lastW===sh.water)(sh.water==='low'?S.wLow:S.wUp).value=lastWk;else if(sh.water){const y=sh.water==='low'?W_LOW:W_UP;const k=mirror(S.uWM.value,V(0,y,0),V(0,1,0),RT.wat)?1:0;(sh.water==='low'?S.wLow:S.wUp).value=k;lastW=sh.water;lastWk=k}
    S.uRefl.value=RT.refl.texture;S.uWR.value=RT.wat.texture;
    rn.setRenderTarget(RT.main);rn.setClearColor(0x05070c,1);rn.clear();rn.render(scene,cam);
    mVol.uniforms.tD.value=RT.main.depthTexture;rn.setRenderTarget(RT.vol);
    fsM.material=mVol;fsCam.position.copy(q.p);fsCam.updateMatrixWorld();rn.render(fsS,fsCam);
    RES.value.set(size.w,size.h);const dT=RT.main.depthTexture;mMix.uniforms.tC.value=RT.main.texture;mMix.uniforms.tD.value=dT;mMix.uniforms.tV.value=RT.vol.texture;pass(mMix,RT.mix);
    EYE.value.copy(q.p);mTaa.uniforms.tC.value=RT.mix.texture;mTaa.uniforms.tH.value=RT.ha.texture;mTaa.uniforms.uA.value=!cont?1:still?Math.max(1/(still+1),1/64):Math.max(.09,1/(fr+1));mTaa.uniforms.uStill.value=still?1:0;pass(mTaa,RT.hb);[RT.ha,RT.hb]=[RT.hb,RT.ha];
    mMb.uniforms.tC.value=RT.ha.texture;mMb.uniforms.uShut.value=kS*.9;pass(mMb,RT.mix);mMb.uniforms.tC.value=RT.mix.texture;mMb.uniforms.uShut.value=kS*.9/11;pass(mMb,RT.comp);
    const L=RT.dn.length;for(let i=0;i<L;i++){const src=i?RT.dn[i-1]:RT.comp;mDn.uniforms.tC.value=src.texture;mDn.uniforms.uPx.value.set(1/src.width,1/src.height);mDn.uniforms.uFirst.value=i?0:1;pass(mDn,RT.dn[i])}
    for(let i=L-2;i>=0;i--){const src=i===L-2?RT.dn[L-1]:RT.up[i+1];mUp.uniforms.tC.value=src.texture;mUp.uniforms.tB.value=RT.dn[i].texture;mUp.uniforms.uPx.value.set(1/src.width,1/src.height);mUp.uniforms.uK.value=1.0;pass(mUp,RT.up[i])}
    const fu=mFin.uniforms;fu.tC.value=RT.comp.texture;fu.tB.value=RT.up[0].texture;mStr.uniforms.tC.value=RT.up[Math.min(2,L-2)].texture;mStr.uniforms.uAsp.value=aspect;pass(mStr,RT.st);fu.tS.value=RT.st.texture;
    let ex=sh.game?A('expo'):inside||sh.port?F.AIR.expo(camS+(sh.port?10:0)):A('expo');fu.uExpo.value=ex*(sh.ex||1)*(dbg.expo||1);fu.uFade.value=ss(0,1.1,t);if(dbg.nofade)fu.uFade.value=1;fu.uTm.value=t;fu.uAsp.value=aspect;fu.uRes.value.set(size.w,size.h);pass(mFin,RT.ldr);mOut.uniforms.tC.value=RT.ldr.texture;mOut.uniforms.uSh.value=size.w<out.w*.98?.15:.09;pass(mOut,null);return{sh,P}}
  // canvas always at native size (ow,oh); the scene is drawn at w,h and reconstructed
  function resize(ow,oh,scale=1){ow=Math.max(2,Math.round(ow));oh=Math.max(2,Math.round(oh));aspect=ow/oh;const a=Math.max(2,Math.round(ow*scale)),b=Math.max(2,Math.round(oh*scale));if(ow!==out.w||oh!==out.h){rn.setSize(ow,oh,false);out={w:ow,h:oh}}if(a!==size.w||b!==size.h||RS.msaa!==size.m){targets(a,b);size.m=RS.msaa;hist=null}}
  function warm(){const all=[];seen(-1);for(const sc of[scene,shScene])sc.traverse(o=>{if(o.isMesh){all.push([o,o.frustumCulled,o.visible]);o.frustumCulled=false;o.visible=true}});const n0=S.marks.geometry.drawRange.count;S.marks.geometry.setDrawRange(0,6);const t=new THREE.WebGLRenderTarget(16,16,{type:HF,samples:RS.msaa}),l=U.uHS.value;U.uHS.value=null;rn.setRenderTarget(t);rn.render(shScene,hcam);rn.render(scene,cam);rn.setRenderTarget(null);U.uHS.value=l;t.dispose();S.marks.geometry.setDrawRange(0,n0);for(const[o,f,v]of all){o.frustumCulled=f;o.visible=v}pvAt=-2}
  let i=0;const next=()=>{if(i<steps.length){const st=steps[i];progress(i/steps.length,st[0]);setTimeout(()=>{try{st[1]()}catch(e){bad(e);return}i++;next()},16)}else{progress(1,'');ok({frame,core,warm,look:terr.look,inT:x=>ss(M.tun0-1,M.tun0+9,x)*(1-ss(M.tun1-9,M.tun1+1,x)),bakeE:W.bakeE,U,resize,rn,scene,dbg,RS,car,F,world,plants,S,cam,size:()=>size,out:()=>out,rt:()=>RT,M,at})}};next()})}
import {PVS} from './pvs.js';
import {LOW as W_LOW,UP as W_UP,damX as W_damX} from './route.js';
