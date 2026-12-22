import {R,M,at,tan,roadY,slope,curv,clamp,lerp,ss,vnoise} from './route.js';
import * as THREE from 'three';
// ---------- free driving on the same road ----------
const pl=ks=>x=>{if(x<=ks[0][0])return ks[0][1];const n=ks.length;if(x>=ks[n-1][0])return ks[n-1][1];let i=0;while(x>ks[i+1][0])i++;return lerp(ks[i][1],ks[i+1][1],(x-ks[i][0])/(ks[i+1][0]-ks[i][0]))};
const {villageEnd:ve,gas,lake0:l0,lake1:l1,h1,h2,tun0:t0,tun1:t1,dam0:d0,dam1:d1,arch}=M;
// how far a corner of the car may go to the right / left of the centre line
export const limR=pl([[0,4.85],[ve,4.85],[ve+18,8.7],[gas+16,8.7],[l0-18,4.7],[l0+78,4.7],[l0+86,4.45],[l0+210,4.45],[l0+218,4.7],[l1+34,4.7],[l1+48,5.9],[h1+22,6.0],[h1+31,4.7],[h2-28,4.7],[h2+25,4.8],[h2+36,5.9],[t0-28,5.9],[t0-5,3.93],[t1+2,3.93],[t1+14,5.3],[d0-19,5.15],[d1+17,5.15],[d1+25,6.2],[arch-38,6.2],[arch-26,4.95],[R.n,4.95]]);
export const limL=pl([[0,4.85],[ve,4.85],[ve+14,5.5],[gas+140,5.6],[gas+155,6.0],[l1-62,6.0],[l1-38,4.6],[h1+22,4.75],[h1+33,5.9],[h2-24,5.9],[h2+22,6.0],[h2+32,4.7],[t0-16,4.7],[t0-5,3.93],[t1+2,3.93],[t1+14,5.3],[d0-19,5.15],[d1+17,5.15],[d1+25,5.5],[arch-38,5.5],[arch-26,4.95],[R.n,4.95]]);
const paved=(s,lat)=>{const a=Math.abs(lat);if(a<4.05)return true;if(s<ve+3)return true;if(s>gas-62&&s<gas+36&&lat>0)return true;if(s>d0-19&&s<d1+17)return true;return s>arch-22&&s<arch+16};
export const HX=2.12,HW=.98,TOPV=41,BOOSTV=54,SHOW=1.3; // SHOW: speedometer reads a little quicker than the wheels, as kart games do
const v3=new THREE.Vector3(),v4=new THREE.Vector3();
// how fast the kart can turn (rad/s) at a given speed: with grip, and while drifting
export const turnG=pl([[0,0],[3,.75],[8,1.22],[14,1.06],[20,.88],[30,.72],[41,.62],[54,.52]]);
export const turnD=pl([[0,.4],[8,1.45],[14,1.36],[20,1.20],[30,1.00],[41,.86],[54,.74]]);
export class Drive{
  constructor(){this.assist=1;this.reset()}
  reset(s=M.start){const p=at(s,1.7,0);const T=tan(s);Object.assign(this,{x:p.x,z:p.z,yaw:Math.atan2(T.x,T.z),vx:0,vz:0,w:0,s,lat:1.7,st:0,thr:0,brk:0,drift:0,dT:0,off:0,beta:0,v:0,vf:0,a:0,rolled:0,rolledR:0,steerVis:0,hit:0,hitSide:0,grass:0,slipF:0,slipR:0,susp:0,suspV:0,ayS:0,axS:0,grab:1,boost:0,mini:0,chance:0,gauge:0,stock:0,lastD:0,gasWas:0,th:0});return this}
  // inp: {steer -1..1 (right +), gas 0..1, brake 0..1, hand (drift key), boost (key)}
  step(dt,inp,lock=false){
    // steering answers at once: about a tenth of a second from key to full lock
    const rate=inp.digital?(Math.abs(inp.steer)<.05||inp.steer*this.st<0?16:11):20;this.st+=clamp(inp.steer-this.st,-rate*dt,rate*dt);
    this.thr+=clamp((lock?0:inp.gas)-this.thr,-12*dt,10*dt);this.brk+=clamp((lock?1:inp.brake)-this.brk,-14*dt,12*dt);const key=!lock&&inp.hand,st=this.st;
    let sy=Math.sin(this.yaw),cy=Math.cos(this.yaw);let vf=this.vx*sy+this.vz*cy,vr=-this.vx*cy+this.vz*sy;let sp=Math.hypot(this.vx,this.vz);
    const T=tan(this.s,v3),rx=-T.z,rz=T.x;let th=Math.atan2(sy*rx+cy*rz,sy*T.x+cy*T.z); // heading relative to the road, + = right
    const off=!paved(this.s,Math.abs(this.lat)+.8>4.05?this.lat+Math.sign(this.lat)*.8:this.lat);this.grass+=((off?1:0)-this.grass)*Math.min(1,dt*9);
    const grip=lerp(1,.72,this.grass);let beta=Math.atan2(-vr,Math.max(Math.abs(vf),.5));const grade=-9.81*slope(this.s)*Math.cos(th)*.35;
    // ----- boosters -----
    if(!lock&&inp.boost&&!this.bWas&&this.stock>0&&this.boost<.25){this.stock--;this.boost=2.7;this.evB=2}this.bWas=inp.boost;
    if(this.chance>0){this.chance-=dt;const tap=inp.gas>.5&&this.gasWas<=.5;if(!lock&&(tap||inp.auto)){this.chance=0;this.mini=.75;this.evB=1}}this.gasWas=inp.gas;
    this.boost=Math.max(0,this.boost-dt);this.mini=Math.max(0,this.mini-dt);const bo=this.boost>0?1:0,mi=this.mini>0?1:0;
    const top=bo?BOOSTV:mi?48:TOPV,pull=bo?24:mi?21:13.5;let pow=vf<top?pull*(1-Math.pow(clamp(vf/top),2.4)):-Math.min(5.5,(vf-top)*1.6+.6);const gas=Math.max(this.thr,bo,mi);
    // ----- drift: hold the key with a direction; the angle grows while you hold it -----
    if(!this.drift&&key&&Math.abs(st)>.3&&vf>7.5){this.drift=Math.sign(st);this.dT=0;this.off=0}
    let acc;
    if(this.drift){
      this.dT+=dt;let D=this.drift,rel=clamp(st*D,-1,1),b=beta*D;this.off=key?0:this.off+dt;
      if(key&&rel<-.5&&b<.10&&this.dT>.25){this.drift=D=-D;rel=-rel;b=-b;this.dT=Math.max(0,this.dT*.0)}                         // swing over to the other side
      // wanted slide angle: up to about 38 degrees held, half that once the key is released, zero when you steer out
      const hold=key?1:clamp(1-this.off/.55);let bt=rel>=0?lerp(.10,lerp(.26,.56+.10*clamp(this.dT/1.2),rel),.35+.65*hold)*(.30+.70*Math.max(hold,rel*.55)):.20*(1+rel*1.9);if(!key&&rel<.15)bt=0;
      const wp=turnD(sp)*grip*(rel>=0?.66+.34*rel:.66+.52*rel)*(.70+.30*clamp(b/.32));                                         // how the path bends
      const k=bt>b?2.1:rel<-.2?4.4:2.9;let ww=D*(wp+clamp((bt-b)*k,-2.2,.95));this.w+=(ww-this.w)*Math.min(1,dt*9);
      acc=gas*pow*.86-(.8+9.5*Math.sin(clamp(b,0,1.1)))*grip*(bo?.45:1)-this.brk*10+grade;sp=Math.max(0,sp+acc*dt);
      let dir=Math.atan2(this.vx,this.vz)-D*wp*dt;this.vx=Math.sin(dir)*sp;this.vz=Math.cos(dir)*sp;this.yaw-=this.w*dt;
      if(!key)this.gauge+=0;this.gauge+=Math.max(0,b-.08)*sp*dt*.052;if(this.gauge>=1){if(this.stock<2){this.stock++;this.gauge-=1;this.evB=3}else this.gauge=1}
      this.slipR=clamp(b/.34)*ss(5,9,sp);this.slipF=clamp(b/.5)*.35;this.grab=0;
      if(sp<5.5||!key&&(b<.085||this.off>.9)&&this.dT>.12){if(this.dT>.40&&sp>9)this.chance=.55;this.drift=0;this.lastD=this.dT}
    }else{
      // plain driving: the nose turns at once and the kart follows it
      this.grab=Math.min(1,this.grab+dt*4.5);let wk=st*turnG(Math.abs(vf))*grip*Math.sign(vf||1);const free=1-clamp(Math.abs(st)*1.6);
      if(Math.abs(th)<.6&&vf>6&&free>0&&!lock){const q=this.assist;wk+=free*(-th*(.35+1.25*q)+q*.55*curv(Math.min(R.n-1,this.s+vf*.10))*vf);if(q){const lo=-(limL(this.s)-1.15),hi=limR(this.s)-1.15,pr=this.lat+vf*Math.sin(th)*.35,ov=pr>hi?pr-hi:pr<lo?pr-lo:0;wk-=clamp(ov*.35,-.30,.30)*q*free}}
      this.w+=(wk-this.w)*Math.min(1,dt*15);this.yaw-=this.w*dt;
      const rev=this.brk>.1&&vf<.8&&!lock;
      acc=rev?-8*this.brk*(vf>-9?1:0):gas*pow-this.brk*22*Math.sign(vf)*(Math.abs(vf)>.05?1:0)-(gas<.05&&!rev?3.2*Math.sign(vf)*(Math.abs(vf)>.1?1:0):0)-(key&&!rev?5*Math.sign(vf)*(Math.abs(vf)>.2?1:0):0);
      acc+=(Math.abs(vf)>.6||gas>.1?grade:0)-this.grass*vf*.14;sy=Math.sin(this.yaw);cy=Math.cos(this.yaw);vf=this.vx*sy+this.vz*cy;vr=-this.vx*cy+this.vz*sy;
      let nf=vf+acc*dt;if(!rev&&gas<.05&&Math.abs(vf)<.35)nf=vf*Math.max(0,1-8*dt);if(lock)nf=0;
      // sideways speed is turned back into forward speed rather than scrubbed off
      const k=lerp(3.2,12,this.grab)*grip,nr=vr*Math.exp(-k*dt);if(!lock&&nf>1)nf=Math.sign(nf)*Math.sqrt(nf*nf+Math.max(0,vr*vr-nr*nr)*.7);vf=nf;vr=lock?0:nr;
      this.vx=sy*vf-cy*vr;this.vz=cy*vf+sy*vr;sp=Math.hypot(this.vx,this.vz);const ab=Math.abs(Math.atan2(vr,Math.max(1,Math.abs(vf))));
      this.slipR=Math.max(ss(.10,.26,ab)*ss(5,10,sp),this.brk>.75&&sp>9?.62:0,gas>.9&&vf<11&&vf>.4?.55*(1-vf/11):0,mi&&this.mini>.45?.5:0);this.slipF=this.brk>.8&&sp>12?.55:0}
    this.x+=this.vx*dt;this.z+=this.vz*dt;
    // ----- where on the road -----
    let s=this.s;for(let k=0;k<2;k++){at(s,0,0,v4);tan(s,v3);s=clamp(s+(this.x-v4.x)*v3.x+(this.z-v4.z)*v3.z,1,R.n-1)}at(s,0,0,v4);tan(s,v3);this.s=s;let lat=(this.x-v4.x)*-v3.z+(this.z-v4.z)*v3.x;
    sy=Math.sin(this.yaw);cy=Math.cos(this.yaw);const lr=[-v3.z,v3.x];th=Math.atan2(sy*lr[0]+cy*lr[1],sy*v3.x+cy*v3.z);const ext=Math.abs(Math.sin(th))*HX+Math.abs(Math.cos(th))*HW;
    this.hit*=Math.exp(-dt*7);const LR=limR(s)-ext,LL=-(limL(s)-ext);let pen=this.noWall?0:lat>LR?lat-LR:lat<LL?lat-LL:0;
    if(pen){const n=Math.sign(pen);this.x-=lr[0]*pen;this.z-=lr[1]*pen;lat-=pen;const vn=(this.vx*lr[0]+this.vz*lr[1])*n;if(vn>0){const j=vn*1.28;this.vx-=lr[0]*n*j;this.vz-=lr[1]*n*j;const f=1-clamp(vn*.024,0,.34)*(vn>.6?1:.1);this.vx*=f;this.vz*=f;if(vn>.9){this.hit=Math.max(this.hit,clamp(vn/9,.15,1));this.hitSide=n;this.hitN=(this.hitN||0)+1;if(vn>5){this.drift=0;this.boost*=.4;this.mini=0}}}
      const nose=th*n;if(nose>0||Math.abs(th)>1.6)this.yaw+=clamp(th,-1,1)*Math.min(1,dt*(2.2+sp*.09));this.w*=.90}
    if(s<8){this.vx*=.8;this.vz*=.8;if(this.vx*v3.x+this.vz*v3.z<0){this.vx=this.vz=0}}
    this.lat=lat;sy=Math.sin(this.yaw);cy=Math.cos(this.yaw);vf=this.vx*sy+this.vz*cy;vr=-this.vx*cy+this.vz*sy;this.beta=sp>1.5?Math.atan2(-vr,Math.abs(vf)):0;this.vf=vf;this.v=sp;this.a=acc;this.th=th;
    // ----- body feel -----
    const ay=this.w*vf;this.ayS+=(ay-this.ayS)*Math.min(1,dt*7);this.axS+=(clamp(acc,-20,12)-this.axS)*Math.min(1,dt*8);this.suspV+=(-this.susp*190-this.suspV*15+(vnoise(s*.9,8)-.5)*ss(3,30,sp)*18*(1+this.grass*5)+(Math.random()-.5)*this.hit*60)*dt;this.susp+=this.suspV*dt;
    this.rolled+=vf*dt;this.rolledR+=(this.drift?vf*1.35+3*this.thr:gas>.9&&vf<11?Math.max(vf,9*gas):vf)*dt;const cs=this.drift?-this.drift*clamp(Math.abs(this.beta)*.95-Math.max(0,st*this.drift)*.22,-.2,.62):lerp(.52,.16,clamp(sp/40))*st;this.steerVis+=(cs-this.steerVis)*Math.min(1,dt*12);return this}
  pose(t){const s=this.s,y=roadY(s)-(Math.abs(this.lat)>4.2&&!paved(s,this.lat)?.05:0)+(s<ve+3?.13*ss(4.0,4.5,Math.abs(this.lat)+.6):0);const sl=Math.atan(slope(s)*Math.cos(this.th||0));
    return{t,s,v:this.v,a:this.a,d:this.lat,p:new THREE.Vector3(this.x,y,this.z),yaw:this.yaw,sl,k:0,drift:0,pitch:-clamp(this.axS,-20,12)*.0024+(vnoise(s*.31,5)-.5)*.005*ss(2,30,this.v),roll:-clamp(this.ayS,-18,18)*.0030+(vnoise(s*.27,7)-.5)*.006*ss(2,30,this.v)*(1+this.grass*2),bump:clamp(this.susp,-.05,.05),steer:-this.steerVis,brake:this.brk>.15?1:0}}
}
// ---------- simple driver, used for testing ----------
export function autopilot(D,o={}){const s=D.s,v=Math.max(D.v,1);let kmax=99;for(let i=0;i<80;i+=2){const k=Math.abs(curv(Math.min(R.n-1,s+i)));const va=Math.sqrt((o.ay||12)/Math.max(k,.0012)),need=Math.sqrt(va*va+2*11*Math.max(0,i-3));if(need<kmax)kmax=need}
  // follow the centre line: road curvature ahead + heading error + offset error
  const kn=curv(Math.min(R.n-1,s+v*.16)),mid=(limR(s+6)-limL(s+6))/2*.6,vy=D.v>4?Math.atan2(D.vx,D.vz):D.yaw,T=tan(Math.min(R.n-1,s+v*.10),new THREE.Vector3());let he=Math.atan2(T.x,T.z)-vy;he=-Math.atan2(Math.sin(he),Math.cos(he)); // + = need to go right
  const off=(o.line??mid)-D.lat,dg=o.digital;const want=kn*v+(he+clamp(off*(dg?.045:.07),-.16,.16)-(dg?(D.w-kn*v)*.24:0))*(dg?3.0:4.0);
  const full=turnG(v),fd=turnD(v);let st=D.drift?clamp((want*D.drift/fd-.66)/.40,-1,1)*D.drift:clamp(want/full,-1,1);
  const ka=curv(Math.min(R.n-1,s+v*.30)),kb=curv(Math.min(R.n-1,s+v*.42));let hand=false;if(o.drift){if(!D.drift)hand=Math.abs(ka)>.034&&v>9;else hand=Math.abs(kb)>.030&&Math.abs(D.beta)<.52}if(hand&&!D.drift)st=Math.sign(ka);if(D.drift&&!hand&&Math.abs(kb)<.012)st=Math.abs(D.beta)>.12?-D.drift*.6:0;
  const gas=v<kmax?1:0,brake=v>kmax*1.05&&!D.drift?1:0;const boost=!!o.boost&&D.stock>0&&Math.abs(kb)<.012&&Math.abs(curv(Math.min(R.n-1,s+70)))<.012&&!D.drift;let out={steer:st,gas:D.chance>0&&D.chance<.45&&o.boost?(D.chance>.38?0:1):gas,brake,hand,boost,digital:!!o.digital};
  if(o.digital){ // a person on a keyboard: looks 8 times a second, reacts 0.16 s late, three positions only
    o.n=(o.n||0)+1;o.q=o.q||[];if(o.n%15===1){out.steer=Math.abs(st)<(o.dz||.34)?0:Math.sign(st);o.q.push([o.n+19,out])}while(o.q.length&&o.q[0][0]<=o.n)o.cur=o.q.shift()[1];out=o.cur||{steer:0,gas:1,brake:0,hand:false,boost:false,digital:true};out={...out,gas:D.chance>0&&o.boost?(D.chance>.40?0:1):out.gas}}
  return out}
