import * as THREE from 'three';
import {R,M,at,tan,roadY,slope,curv,clamp,lerp,ss,vnoise} from './route.js';
import {Drive,autopilot,limL,limR,SHOW} from './drive.js';
import {gearbox} from './sound.js';
import * as C from './car.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),TAU=Math.PI*2,ad=(a,b)=>{let d=(a-b)%TAU;if(d>Math.PI)d-=TAU;if(d<-Math.PI)d+=TAU;return d};
export const SPLITS=[['주유소',M.gas],['호숫길',M.lake1],['고갯길',M.tun0],['터널',M.tun1],['댐',M.dam1],['FINISH',M.arch]];
export class Game{
  constructor(A){this.A=A;this.D=new Drive();this.t=0;this.view=0;this.sh=[0,1,2].map(i=>({name:'game'+i,game:1,water:0}));this.water=true;this.mHead=0;this.mCount=0;this.wheel=[0,1,2,3].map(()=>({on:0,p:null,d:0}));this.P=[];for(let i=0;i<A.S.sN;i++)this.P.push({life:0,age:1,x:0,y:0,z:0,vx:0,vy:0,vz:0,s0:0,g:0,a:0,k:0});this.pi=0;this.em=0;this.o3=[0,0,0];this.restart(0)}
  restart(t=3){this.D.reset();this.state='count';this.cd=t;this.time=0;this.splits=[];this.best=0;this.top=0;this.hits=0;this.lastHit=0;this.score=0;this.chain=0;this.chainT=0;this.idle=0;this.camYaw=this.D.yaw;this.camP=null;this.prev=null;this.doneT=0;this.bz=0;this.D.evB=0;this.ev=[];for(const w of this.wheel){w.on=0;w.p=null}return this}
  get chainPts(){return Math.round(this.chain*this.mult)}
  get mult(){return 1+Math.min(3,Math.floor(this.chainT/1.1)*.5)}
  // ---------- one step of play ----------
  update(dt,inp){const D=this.D;this.t+=dt;this.ev.length=0;const n=Math.max(1,Math.ceil(dt*120)),h=dt/n;
    if(this.state==='count'){const c0=Math.ceil(this.cd);this.cd-=dt;const c1=Math.ceil(this.cd);if(c1<c0)this.ev.push(['count',c1]);if(this.cd<=0){this.state='run';this.ev.push(['go'])}}
    let use=inp;if(this.state==='done'){this.doneT+=dt;const a=autopilot(D,{ay:9});const left=Math.max(1,R.n-14-D.s);use={steer:a.steer,gas:0,brake:clamp((D.v*D.v/(2*left))/14+.12,0,1),hand:false};if(D.v<.4)use.brake=1;D.boost=D.mini=D.chance=0;const vm=Math.sqrt(2*24*Math.max(.05,R.n-14-D.s));if(D.v>vm){const f=vm/D.v;D.vx*=f;D.vz*=f}}
    for(let i=0;i<n;i++){D.step(h,use,this.state==='count'||this.state==='done'&&D.v<.3);if(D.hit>.14&&this.lastHit<=.14||D.hit>this.lastHit+.12){this.ev.push(['hit',D.hit]);this.sparks(D);if(this.state==='run')this.hits++;if(this.chain>0&&D.hit>.3){this.chain=0;this.chainT=0;this.ev.push(['lost'])}}this.lastHit=D.hit;if(D.evB){this.ev.push(['boost',D.evB]);D.evB=0}this.marks(h)}this.bz+=((D.boost>0?1:D.mini>0?.6:0)-this.bz)*(1-Math.exp(-dt*(D.boost>0||D.mini>0?9:3)));
    if(this.state==='run'){this.time+=dt;this.top=Math.max(this.top,D.v);const k=this.splits.length;if(k<SPLITS.length&&D.s+2.1>=SPLITS[k][1]){this.splits.push(this.time);this.ev.push(['split',k,this.time]);if(k===SPLITS.length-1){this.bank();this.state='done';this.ev.push(['finish',this.time])}}
      // drift points: angle x speed, multiplied by how long it is held
      const b=Math.abs(D.beta);if(D.drift&&b>.10&&D.v>7){this.chain+=b*57.3*D.v*dt*.80;this.chainT+=dt;this.idle=0}else if(this.chain>0){this.idle+=dt;if(this.idle>.9)this.bank()}
      this.stuck=D.v<1.2&&inp.gas>.5?(this.stuck||0)+dt:0}
    this.particles(dt);return this.ev}
  bank(){if(this.chain>0){const p=this.chainPts;if(p>20){this.score+=p;this.ev.push(['bank',p])}this.chain=0;this.chainT=0;this.idle=0}}
  recover(){const s=this.D.s,k=this.D.rolled,k2=this.D.rolledR;this.D.reset(s);const p=at(s,0,0);this.D.x=p.x;this.D.z=p.z;this.D.lat=0;this.D.rolled=k;this.D.rolledR=k2;this.camYaw=this.D.yaw;this.chain=0;this.chainT=0}
  // ---------- tyre marks ----------
  wheelAt(i){const D=this.D,front=i<2,sx=i%2?-1:1,z=front?C.WF:C.WR,x=sx*(front?C.TF:C.TR),sy=Math.sin(D.yaw),cy=Math.cos(D.yaw);const X=D.x+cy*x+sy*z,Z=D.z-sy*x+cy*z;const ds=sy*0+z*Math.cos(D.th||0);const P=V(X,0,Z);const s=clamp(D.s+ds+Math.sin(D.th||0)*0,1,R.n-1);const c=at(s),T=tan(s);const lat=-(X-c.x)*T.z+(Z-c.z)*T.x;P.y=roadY(s)+(s<M.villageEnd+3&&Math.abs(lat)>4.02?.13:0)+.014;P.lat=lat;P.s=s;return P}
  marks(h){const D=this.D,S=this.A.S;for(let i=0;i<4;i++){const w=this.wheel[i],front=i<2,k=(front?D.slipF:D.slipR);const need=w.on?.10:.20;if(k<need||D.v<1&&!(D.thr>.9)){w.on=0;w.p=null;continue}
      const p=this.wheelAt(i);if(Math.abs(p.lat)>4.02&&p.s>M.villageEnd&&!(p.s>M.gas-62&&p.s<M.gas+36&&p.lat>0)&&!(p.s>M.dam0-19&&p.s<M.dam1+17)){w.on=0;w.p=null;continue} // no rubber on grass
      if(!w.p){w.p=p;w.on=1;w.a=0;w.L=null;continue}const dx=p.x-w.p.x,dz=p.z-w.p.z,l=Math.hypot(dx,dz);if(l<.24)continue;
      // width across the direction of travel; a sideways tyre draws a wider streak
      const mv=Math.atan2(dx,dz),slip=Math.abs(Math.sin(ad(mv,D.yaw)));const hw=(front?.125:.170)*(1+slip*.55);const nx=dz/l*hw,nz=-dx/l*hw;const a=Math.min(.95,(front?.62:.80)+k*.35)*ss(0,.42,k)*(w.a>0?1:.35);
      const L=w.L||[w.p.x+nx,w.p.y,w.p.z+nz,w.p.x-nx,w.p.y,w.p.z-nz],N=[p.x+nx,p.y,p.z+nz,p.x-nx,p.y,p.z-nz];const j=this.mHead,o=j*12;S.mP.array.set([...L,...N],o);S.mA.array.set([-1,w.d,w.a,1,w.d,w.a,-1,w.d+l,a,1,w.d+l,a],o);this.mHead=(j+1)%S.mN;this.mCount=Math.min(S.mN,this.mCount+1);(this.dirty||(this.dirty=[])).push(j);w.d+=l;w.a=a;w.p=p;w.L=N}}
  flush(){const S=this.A.S;if(!this.dirty||!this.dirty.length)return;let lo=Math.min(...this.dirty),hi=Math.max(...this.dirty);for(const b of[S.mP,S.mA]){b.clearUpdateRanges();if(hi-lo<600)b.addUpdateRange(lo*12,(hi-lo+1)*12);b.needsUpdate=true}S.marks.geometry.setDrawRange(0,this.mCount*6);this.dirty.length=0}
  clearMarks(){this.mHead=this.mCount=0;this.A.S.marks.geometry.setDrawRange(0,0)}
  // ---------- smoke, spray, sparks ----------
  emit(k,x,y,z,vx,vy,vz,s0,g,life,a){const p=this.P[this.pi];this.pi=(this.pi+1)%this.P.length;Object.assign(p,{k,x,y,z,vx,vy,vz,s0,g,life,a,age:0,r:Math.random()})}
  sparks(D){const T=tan(D.s),n=D.hitSide||1,rx=-T.z*n,rz=T.x*n;const m=Math.min(34,8+D.hit*34)|0;for(let i=0;i<m;i++){const f=(Math.random()*2-1)*1.9,sp=.35+Math.random()*.6;this.emit(2,D.x+T.x*f+rx*1.02,roadY(D.s)+.35+Math.random()*.4,D.z+T.z*f+rz*1.02,D.vx*sp-rx*(1+Math.random()*4)+(Math.random()-.5)*2,.6+Math.random()*3.6,D.vz*sp-rz*(1+Math.random()*4)+(Math.random()-.5)*2,.020+Math.random()*.022,0,.35+Math.random()*.55,1)}}
  particles(dt){const D=this.D,wet=this.A.F.AIR.wet(D.s),sy=Math.sin(D.yaw),cy=Math.cos(D.yaw),slip=clamp((D.slipR-.22)/.6);this.em+=dt*(slip*105+ss(9,36,D.v)*wet*46);
    while(this.em>1){this.em-=1;const sd=Math.random()<.5?-1:1,x=sd*(C.TR+(Math.random()-.5)*.24),z=C.WR-.25;const X=D.x+cy*x+sy*z,Z=D.z-sy*x+cy*z,y=roadY(D.s)+.12;const q=()=>Math.random()-.5;
      if(slip>0&&Math.random()<slip*105/(slip*105+ss(9,36,D.v)*wet*46+1e-6))this.emit(0,X,y,Z,D.vx*.34+q()*2.2,.5+Math.random()*1.1,D.vz*.34+q()*2.2,.26,2.6+Math.random()*1.6,1.15+Math.random()*.9,(.13+slip*.15)*lerp(.45,1,ss(3,12,D.v)));
      else this.emit(1,X,y+.05,Z,D.vx*.30+q()*2.2,.7+Math.random()*1.4,D.vz*.30+q()*2.2,.20,1.35,.95,ss(8,36,D.v)*wet*.13)}
    for(const p of this.P){if(p.age>=p.life)continue;p.age+=dt;const d=Math.exp(-dt*(p.k===2?.6:1.7));p.vx*=d;p.vz*=d;p.vy=p.vy*d-(p.k===2?9.8:p.k===1?.9:-.12)*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;if(p.k===2){const g=roadY(D.s)+.02;if(p.y<g&&p.vy<0){p.y=g;p.vy*=-.42}}}}
  fx(sP,sC,U){const cp=this.A.cam.position,am=U.uAmbU.value,tp=U.uTP.value,ti=U.uTI.value,o=this.o3,vis=1-this.A.inT(this.D.s)*.8;this.P.forEach((p,i)=>{const j=i*4;if(p.age>=p.life){sP[j+3]=0;sC[j+3]=0;return}const u=p.age/p.life;if(p.k===2){const f=(1-u)*(1-u);sP.set([p.x,p.y,p.z,p.s0*(1+.4*f)],j);sC.set([9*f+.6,3.6*f*f+.1,.9*f*f*f,.95],j);return}
      this.A.bakeE(p.x,p.y+.3,p.z,0,1,0,o,1);const dx=p.x-tp.x,dy=p.y-tp.y,dz=p.z-tp.z,r2=dx*dx+dy*dy+dz*dz,tr=ti*(p.k?1.25:.42)/(r2+1.6);const m=p.k?1.3:1,l=p.k?.42:.40,gy=p.k?0:(am.x*.3+am.y*.5+am.z*.2)*2.3*vis+Math.min(.16,(o[0]+o[1]+o[2])*.07)+.012,a=p.a*ss(1.6,5.2,Math.hypot(p.x-cp.x,p.y-cp.y,p.z-cp.z))*Math.min(1,p.age*(p.k?14:9))*Math.pow(1-u,p.k?1.6:1.25);sP.set([p.x,p.y+(p.k?0:p.g*u*.30),p.z,p.s0+p.g*Math.pow(u,.62)*(p.k?1:.62)],j);p.k?sC.set([am.x*m*vis+o[0]*l+tr,am.y*m*vis+o[1]*l+tr*.05,am.z*m*vis+o[2]*l+tr*.03,a],j):sC.set([gy*.98+Math.min(.10,o[0]*.08)+tr,gy+Math.min(.08,o[1]*.08)+tr*.12,gy*1.08+Math.min(.07,o[2]*.08)+tr*.10,a],j)})}
  // ---------- camera ----------
  camera(dt,P){const D=this.D,v=D.v,vy=v>3?Math.atan2(D.vx,D.vz):D.yaw,back=D.vf<-1;let ty=back?D.yaw:D.yaw+ad(vy,D.yaw)*ss(3,12,v)*(D.drift?.62:.8);
    this.camYaw+=ad(ty,this.camYaw)*(1-Math.exp(-dt*(D.drift?4.4:6.2)));const y=this.camYaw,shk=D.hit*.16+D.grass*ss(4,20,v)*.035+ss(28,54,v)*.010+this.bz*.012,t=this.t,nx=(vnoise(t*17,3)-.5)*shk*2,ny=(vnoise(t*19,9)-.5)*shk*2;
    if(this.state==='count'&&this.cd>0||this.state==='done'){const done=this.state==='done';const k=done?this.doneT:0,u=done?0:clamp(this.cd/3),yw=D.yaw;const an=done?yw+.42+Math.min(1.9,k*.16)+(k<.0?0:0):yw+Math.PI+E(u)*-2.5,rd=done?lerp(6.4,7.6,ss(0,6,k)):lerp(6.4,7.0,u),hh=done?lerp(1.3,2.1,ss(0,7,k)):lerp(2.0,.85,u);if(done&&k<1.1){/* keep chasing for a beat */}else{let p=V(D.x+Math.sin(an)*rd,P.p.y+hh,D.z+Math.cos(an)*rd);p=this.keepIn(p,hh);return{p,l:V(D.x,P.p.y+(done?.8:lerp(1.05,.7,u)),D.z).add(done?V():V(Math.sin(yw),0,Math.cos(yw)).multiplyScalar(Math.pow(1-u,2.5)*5)),fov:lerp(56,done?46:44,done?1:u),roll:0}}}
    if(this.view===2){const f=V(Math.sin(D.yaw),0,Math.cos(D.yaw)),sl=Math.tan(P.sl);const p=P.p.clone().addScaledVector(f,1.02).add(V(nx*.4,1.0+1.02*sl+P.bump+ny*.4,0));return{p,l:p.clone().addScaledVector(f,10).add(V(0,10*sl-.75,0)),fov:lerp(66,76,ss(5,44,v))+this.bz*7,roll:P.roll*.8}}
    const far=this.view===1,ds=(far?8.6:6.2)+v*.022-this.bz*.5,hh=far?3.0:1.85;const f=V(Math.sin(y),0,Math.cos(y));const sb=clamp(D.s-ds*Math.cos(ad(y,Math.atan2(tan(D.s).x,tan(D.s).z))),0,R.n);let p=V(D.x-f.x*ds,roadY(sb)+hh,D.z-f.z*ds);p=this.keepIn(p,hh);
    const sf=clamp(D.s+6,0,R.n);return{p:p.add(V(nx,ny,0)),l:V(D.x+f.x*4.5+nx,lerp(P.p.y,roadY(sf),.6)+(far?.95:1.0)+ny,D.z+f.z*4.5),fov:lerp(54,66,ss(6,44,v))+this.bz*8,roll:-clamp(D.ayS,-16,16)*.0011}}
  // never let the camera leave the road corridor (walls, tunnel, trees)
  keepIn(p,h){let s=this.D.s;for(let k=0;k<3;k++){const c=at(s),T=tan(s);s=clamp(s+(p.x-c.x)*T.x+(p.z-c.z)*T.z,0,R.n)}const c=at(s),T=tan(s);const lat=-(p.x-c.x)*T.z+(p.z-c.z)*T.x;const l=clamp(lat,-(limL(s)-.25),limR(s)-.25);p.x+=-T.z*(l-lat);p.z+=T.x*(l-lat);p.y=Math.max(p.y,roadY(s)+Math.min(h,.6));return p}
  // ---------- draw ----------
  draw(dt){const D=this.D,P=D.pose(this.t),q=this.camera(dt,P),sh=this.sh[this.state==='run'||this.state==='done'&&this.doneT<1.1?this.view:this.state==='count'?this.view:1];if(this.state==='done'&&this.doneT>=1.1&&!this.cut){this.cut=1;this.prev=null}if(this.state!=='done')this.cut=0;
    sh.water=!this.water?0:D.s>M.gas-40&&D.s<M.lake1+60?'low':D.s>M.tun1-45?'up':0;const pr=this.prev&&this.prev.sh===sh?this.prev:{P,q,sh,no:1};this.flush();const still=dt<=0;
    const r=this.A.core({t:this.t,sh,P,q,P2:pr.P,q2:pr.q,kS:pr.no||still?0:clamp((1/85)/Math.max(dt,.004),0,1.4),on:1,rf:D.rolled,rr:D.rolledR,lockR:false,fill:lerp(16,46,ss(M.lake1-20,M.lake1+50,D.s)*(1-ss(M.tun0-10,M.tun0+10,D.s)))+30*ss(M.tun1,M.dam0,D.s),spinR:D.slipR>.5&&D.v<13&&D.thr>.8,fx:(a,b,U)=>this.fx(a,b,U)});if(!still)this.prev={P,q,sh};return r}
  audio(A){const D=this.D,k=D.v*3.6*SHOW;let rpm=gearbox(k).rpm,thr=D.thr;if(this.state==='count'){thr=this.rev||0;rpm=1150+thr*5200}else if(D.drift)rpm=Math.min(8450,rpm*1.12+500);this.rpm=this.rpm?lerp(this.rpm,rpm,.25):rpm;return{t:99,s:D.s,v:D.v,a:D.a,thr:clamp(.12+thr*.88),rpm:this.rpm,dist:A.cam.position.distanceTo(V(D.x,roadY(D.s)+.6,D.z)),vr:0,pan:0,sk:clamp((D.slipR-.18)*1.3+D.slipF*.5)*ss(3,9,D.v+(D.thr>.9?4:0)),wet:A.F.AIR.wet(D.s),nb:this.bz}}
}
const E=u=>u*u*(3-2*u);
