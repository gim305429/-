import * as THREE from 'three';
import {R,M,at,tan,roadY,curv,slope,yawAt,keyed,pchip,clamp,lerp,ss,vnoise} from './route.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
export const T0=2.6, HOLD=4.9;
const vk=keyed([[M.start,33],[M.villageEnd-20,34],[M.gas-30,34],[M.gas+20,38],[M.lake0+60,45],[M.lake1-60,46],[M.lake1+10,36],[M.lake1+60,38],[M.tun0-60,38],[M.tun0,44],[M.tun0+90,54],[M.tun1,54],[M.dam0+40,40],[M.dam1-60,38],[M.dam1+10,30],[M.arch-90,31]]);
const DT=1/120,sT=[],vT=[],aT=[];
{const n=Math.floor(M.arch+1-M.start),lim=new Float32Array(n+1);for(let i=0;i<=n;i++){let k=0;for(let j=-6;j<=6;j++)k=Math.max(k,Math.abs(curv(M.start+i+j)));lim[i]=Math.min(vk(M.start+i),Math.sqrt(22/Math.max(k,1e-3)))}
  lim[n]=0;for(let i=n-1;i>=0;i--)lim[i]=Math.min(lim[i],Math.sqrt(lim[i+1]**2+2*(i>n-90?7.4:12.5)));
  lim[0]=0;for(let i=1;i<=n;i++)lim[i]=Math.min(lim[i],Math.sqrt(lim[i-1]**2+2*11.5*(1-lim[i-1]/110)));
  for(let k=0;k<5;k++){const a=lim.slice();for(let i=1;i<n;i++)lim[i]=(a[i-1]+a[i]*2+a[i+1])/4}
  for(let t=0;t<T0;t+=DT){sT.push(M.start);vT.push(0)}let s=0;let g=0;while(s<n-.02&&g++<20000){const i=Math.min(n-1,s|0),f=s-i;let v=lerp(lim[i],lim[i+1],f);v=Math.max(v,Math.sqrt(Math.max(.02,2*(s<4?9*Math.max(s,.02):0)*.5)));if(n-s<3)v=Math.max(.04,Math.min(v*1.02,Math.sqrt(2*7.4*(n-s))*.985));s+=v*DT;sT.push(M.start+Math.min(s,n));vT.push(v)}
  for(let k=0;k<HOLD/DT;k++){sT.push(M.start+n);vT.push(0)}
  for(let k=0;k<3;k++)for(let i=1;i<vT.length-1;i++)vT[i]=(vT[i-1]+2*vT[i]+vT[i+1])/4;
  for(let i=0;i<sT.length;i++){const a=Math.max(0,i-8),b=Math.min(sT.length-1,i+8);aT.push((vT[b]-vT[a])/((b-a)*DT))}}
export const DUR=(sT.length-1)*DT;
const smp=(A,t)=>{const x=clamp(t/DT,0,A.length-1.001),i=x|0;return lerp(A[i],A[i+1],x-i)};
export const sAt=t=>smp(sT,t),vAt=t=>smp(vT,t),accAt=t=>smp(aT,t);
export const tAt=s=>{let a=0,b=sT.length-1;while(b-a>1){const c=(a+b)>>1;if(sT[c]>=s)b=c;else a=c}return b*DT};
const lane=keyed([[M.start,1.7],[M.gas,1.6],[M.lake1-30,1.6],[M.lake1+20,-.9],[M.lake1+70,.6],[M.h1-55,-1.3],[M.h1-8,2.1],[M.h1+10,2.1],[M.h1+50,-1.2],[M.h2-45,1.4],[M.h2-8,-2.0],[M.h2+10,-2.0],[M.h2+55,1.4],[M.tun0-60,-1.4],[M.tun0-20,1.0],[M.tun0+40,.0],[M.tun1,.0],[M.dam0+30,1.0],[M.dam1-30,1.0],[M.dam1+30,1.6],[M.arch-50,0],[M.arch,0]]);
export const laneAt=lane;
const sK=s=>{let k=0;for(let j=-5;j<=5;j++)k+=curv(s+j);return k/11};
export function pose(t){const s=sAt(t),v=vAt(t),a=accAt(t),d=lane(s);const p=at(s,d,0);const q0=at(s-.8,lane(s-.8)),q1=at(s+.8,lane(s+.8));let yaw=Math.atan2(q1.x-q0.x,q1.z-q0.z);
  const k=sK(s),ay=k*v*v;const dr=clamp(ay*.0115,-.17,.17)*ss(9,14,v);yaw-=dr;const rough=ss(2,30,v);
  const sl=Math.atan(slope(s));const bump=(vnoise(s*.23,3)-.5)*.022*rough+(vnoise(s*.9,8)-.5)*.008*rough;
  const launch=t>T0&&t<T0+1.2?Math.sin((t-T0)*9)*Math.exp(-(t-T0)*3)*.006:0;
  return{t,s,v,a,d,p,yaw,sl,ay,k,drift:dr,pitch:-clamp(a,-12,11)*.0030+launch+(vnoise(s*.31,5)-.5)*.006*rough,roll:-clamp(ay,-18,18)*.0026+(vnoise(s*.27,7)-.5)*.006*rough,bump,steer:-Math.atan(2.67*k)*1.0+dr*.9,brake:t<T0-.25?.55:a<-1.6?1:(t>T0+3&&v<.3?1:0),spin:0}}
// distance rolled (for wheels)
export const rolled=t=>sAt(t)-M.start;
// ---------- shots ----------
const n1=(t,k)=>vnoise(t*k,13.7)-.5,n2=(t,k)=>vnoise(t*k,71.3)-.5;
function hand(c,t,amp,k=2.3){c.p.x+=n1(t,k)*amp;c.p.y+=n2(t,k)*amp*.7;c.l.x+=n1(t+9,k*1.3)*amp*1.6;c.l.y+=n2(t+5,k*1.3)*amp*1.6;return c}
const E=(a,b,u)=>lerp(a,b,u*u*(3-2*u));
// along-road camera : ds ahead of car, lateral, height
const rig=(P,ds,lat,h,lds,llat,lh,fov,roll=0)=>({p:at(P.s+ds,lat,h),l:at(P.s+lds,llat,lh),fov,roll});
// camera anchored beside the car in the car's smoothed frame
function local(t,fx,fy,fz,lx,ly,lz,fov,lag=.10){const P=pose(t),Q=pose(Math.max(0,t-lag)),y=Q.yaw+Q.drift,sl=Math.tan(P.sl);const f=V(Math.sin(y),0,Math.cos(y)),l=V(f.z,0,-f.x);const w=(a,b,c)=>P.p.clone().addScaledVector(l,a).addScaledVector(f,c).add(V(0,b+c*sl,0));return{p:w(fx,fy,fz),l:w(lx,ly,lz),fov,roll:0}}
const S=(s,off=0)=>tAt(s)+off;
export const SHOTS=[];
const add=(t0,name,o,f)=>SHOTS.push({t0,name,...o,f});
// 1 village, dusk : low front three-quarter, lamps come on, launch past camera
add(0,'village wait',{water:0},(t,u)=>{const P=pose(t);const k=ss(0,T0,t);return hand({p:at(M.start+lerp(8.2,6.9,k),lerp(-1.9,-1.45,k),lerp(.42,.50,k)),l:at(P.s+.4+ss(T0,T0+1,t)*2.5,1.55,.62),fov:lerp(36,33,k),roll:0},t,.010,.8)});
add(T0+.95,'village chase',{water:0},(t,u)=>{const P=pose(t);return hand(rig(P,lerp(-6.4,-7.6,u),lerp(1.0,2.2,u),lerp(.62,1.35,u),7,1.6,.95,lerp(50,56,u)),t,.06)});
add(S(156),'village head-on',{water:0},(t,u)=>{const P=pose(t);return hand(rig(P,lerp(17,11,u),lerp(-1.9,-.6,u),lerp(.9,.55,u),-1,1.6,.75,lerp(24,28,u)),t,.05)});
// 2 gas station : side tracking from the lake side
add(S(M.gas-60),'gas side',{water:0},(t,u)=>{const P=pose(t);return hand(rig(P,lerp(1.8,-1.6,u),lerp(8.2,7.4,u),lerp(.95,1.10,u),lerp(.6,-.4,u),-1.2,lerp(1.15,1.35,u),lerp(47,50,u)),t,.04)});
add(S(M.gas+34),'aerial to lake',{water:'low',high:1},(t,u)=>{const P=pose(t);const k=E(0,1,u);return{p:at(P.s+lerp(-30,-46,k),lerp(3,15,k),lerp(11,27,k)),l:at(P.s+lerp(26,58,k),lerp(2,7,k),1),fov:lerp(48,52,k),roll:0}});
// 3 lake road
add(S(M.lake0+92),'lake side',{water:'low',ex:1.35},(t,u)=>{const P=pose(t);return hand(rig(P,lerp(2.6,-2.2,u),lerp(-5.9,-5.4,u),lerp(1.9,2.3,u),lerp(1.2,-.8,u),2.4,lerp(1.05,1.0,u),lerp(52,55,u)),t,.05)});
add(S(M.lake0+206),'lake head-on',{water:'low',mk:.7},(t,u)=>{const P=pose(t);return hand(rig(P,lerp(30,19,u),lerp(3.3,2.6,u),lerp(1.25,.85,u),-2,1.7,.9,lerp(17,20,u)),t,.05)});
add(S(M.lake1-40),'forest entry',{water:0},(t,u)=>{const P=pose(t);return hand(rig(P,-7.0,lerp(.9,-.3,u),lerp(1.55,1.25,u),8,P.d*.5,.9,lerp(58,62,u)),t,.09)});
// 4 switchbacks
add(S(M.h1-52),'hairpin one, from the outside',{water:0,shake:0},(t,u)=>{const P=pose(t);const c=at(M.h1+3,-4.35,.92);return hand({p:c,l:P.p.clone().add(V(0,.72,0)),fov:lerp(24,50,ss(.0,.85,u)),roll:0},t,.04,1.4)});
add(S(M.h1+14),'switchback aerial',{water:0,high:1,ex:2.7},(t,u)=>{const P=pose(t);const k=E(0,1,u);const c=V(lerp(-52,-60,k),lerp(104,94,k),lerp(322,272,k));return{p:c,l:P.p.clone().lerp(V(-126,30,288),.28),fov:lerp(43,39,k),roll:0}});
add(S(M.h1+62),'forest side',{water:0,ex:1.35},(t,u)=>{const P=pose(t);return hand(local(t,lerp(3.6,3.3,u),lerp(.60,.75,u),lerp(-2.9,1.2,u),-.3,.62,lerp(1.4,.3,u),lerp(52,48,u)),t,.05)});
add(S(M.h2-28),'hairpin two, chase',{water:0},(t,u)=>{const P=pose(t);return hand(rig(P,-7.2,lerp(1.5,-.4,ss(0,1,u)),lerp(1.7,1.5,u),6.5,P.d*.9,.85,60,P.k*1.1),t,.09)});
add(S(M.h2+32),'forest head-on',{water:0,mk:.42},(t,u)=>{const P=pose(t);return hand(rig(P,lerp(21,12,u),lerp(-.6,.3,u),lerp(1.5,.8,u),-1.5,P.d,.75,lerp(26,31,u)),t,.07)});
add(S(M.tun0-66),'to the portal',{water:0},(t,u)=>{const P=pose(t);return hand(rig(P,lerp(-8.6,-6.6,u),lerp(1.4,.5,u),lerp(2.1,1.15,u),12,lerp(-.6,.2,u),1.5,lerp(56,64,u)),t,.09)});
// 5 tunnel
add(S(M.tun0+44),'tunnel side',{water:0},(t,u)=>{const P=pose(t);return hand(local(t,lerp(-2.75,-2.6,u),lerp(.72,.62,u),lerp(-2.4,2.1,u),.25,.62,lerp(.9,.1,u),58,.04),t,.03)});
add(S(M.tun0+108),'tunnel head-on',{water:0},(t,u)=>{const P=pose(t);return hand(rig(P,lerp(7.2,10.5,u),lerp(-1.3,1.0,u),lerp(.45,.62,u),-6,.0,1.05,lerp(50,44,u)),t,.05)});
add(S(M.tun1-70),'out onto the dam',{water:0,port:1},(t,u)=>{const P=pose(t);return hand(rig(P,-7.0,lerp(-.3,.6,u),lerp(1.05,1.65,u),10,lerp(.0,-2.6,ss(.35,1,u)),1.25,lerp(64,60,u)),t,.08)});
// 6 dam
add(S(M.dam0+42),'dam side, sunset',{water:'up'},(t,u)=>{const P=pose(t);return hand(rig(P,lerp(2.6,-2.4,u),lerp(9.4,10.4,u),lerp(1.95,2.15,u),lerp(1.0,-1.0,u),-2,lerp(1.30,1.65,u),lerp(40,37,u)),t,.045)});
add(S(M.dam0+142),'dam aerial',{water:'up',high:1},(t,u)=>{const P=pose(t);const k=E(0,1,u);const c=at((M.dam0+M.dam1)/2+18,0,0);return{p:V(c.x+lerp(92,74,k),53+lerp(24,34,k),c.z+lerp(-84,-62,k)),l:P.p.clone().lerp(V(-266,46,0),.50),fov:lerp(46,42,k),roll:0}});
add(S(M.dam1-54),'dam head-on',{water:'up'},(t,u)=>{const P=pose(t);return hand(rig(P,lerp(24,15,u),lerp(3.4,2.6,u),lerp(1.35,.95,u),-1,lerp(.2,.8,u),.85,lerp(24,27,u)),t,.05)});
// 7 finish
add(S(M.dam1+26),'finish approach',{water:0},(t,u)=>{const P=pose(t);return hand(rig(P,-7.8,lerp(-1.4,-.2,u),lerp(1.9,1.25,u),14,.2,lerp(2.0,2.6,u),lerp(54,50,u)),t,.06)});
add(S(M.arch-31),'under the arch',{water:'up'},(t,u)=>{const P=pose(t);const k=ss(0,.86,u);return hand({p:at(M.arch+lerp(7.4,11.2,k),lerp(-2.0,-2.6,k),lerp(.42,.95,k)),l:at(M.arch+lerp(-3.5,-.2,k),lerp(.0,-.1,k),lerp(1.0,2.35,k)),fov:lerp(42,45,k),roll:0},t,.018,.7)});
SHOTS.forEach((s,i)=>s.t1=i<SHOTS.length-1?SHOTS[i+1].t0:DUR);
export function shotAt(t){let i=0;while(i<SHOTS.length-1&&t>=SHOTS[i+1].t0)i++;return SHOTS[i]}
export function camAt(sh,t){return sh.f(t,clamp((t-sh.t0)/(sh.t1-sh.t0)))}
// ---------- light and air by place ----------
const K=(...a)=>keyed(a);
export const AIR={
  dusk:K([M.start,.86],[M.villageEnd,.74],[M.lake0,.56],[M.lake1-60,.46],[M.lake1+60,.60],[M.tun0,.55],[M.tun1-30,.80],[M.dam0,.92],[M.arch,.80]),
  glow:K([M.start,.62],[M.villageEnd,.52],[M.lake0,.36],[M.lake1,.22],[M.lake1+70,.07],[M.tun0,.07],[M.tun1-30,1.05],[M.dam0,1.18],[M.dam1,1.15],[M.arch,1.25]),
  fog:K([M.start,.0042],[M.lake0,.0024],[M.lake1,.0042],[M.lake1+60,.0075],[M.tun0,.0070],[M.tun0+20,.0030],[M.tun1,.0022],[M.dam0,.0021],[M.arch,.0019]),
  mist:K([M.start,.85],[M.gas,.75],[M.lake0+60,.75],[M.lake1,.85],[M.h1,1.15],[M.tun0-20,1.1],[M.tun0+20,.75],[M.tun1,.6],[M.dam0,.70],[M.dam1,.65],[M.arch,.55]),
  wet:K([M.start,.78],[M.lake0,.66],[M.lake1,.62],[M.tun0-10,.58],[M.tun0+30,.12],[M.tun1-20,.14],[M.tun1+30,.55],[M.dam1,.60],[M.arch,.74]),
  tree:K([M.start,.7],[M.villageEnd,.5],[M.lake0,.25],[M.lake1,.35],[M.lake1+50,1],[M.tun0,1],[M.tun1,.3],[M.dam0,.05],[M.dam1,.1],[M.arch,.25]),
  expo:K([M.start,1.22],[M.gas,1.10],[M.lake0,1.25],[M.lake1,1.35],[M.lake1+60,1.95],[M.tun0-12,1.85],[M.tun0+34,.92],[M.tun1-12,.90],[M.dam0+16,1.12],[M.dam1,1.12],[M.arch,1.10]),
  street:K([M.start,1],[M.villageEnd-16,1],[M.villageEnd+4,0]),
  high:K([M.start,0],[M.gas+60,0],[M.lake1-60,.25],[M.lake1+30,.85],[M.tun0-30,.85],[M.tun0,.1],[M.arch-90,.1],[M.arch,0])};
