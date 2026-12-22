import * as THREE from 'three';
// ---------- small helpers ----------
export const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x;
export const lerp=(a,b,t)=>a+(b-a)*t;
export const ss=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
export function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
const PT=new Float32Array(65536);{const r=rng(9127);for(let i=0;i<65536;i++)PT[i]=r()}
const hsh=(x,y)=>PT[((x&255)<<8)|(y&255)];
export function vnoise(x,y){const xi=Math.floor(x),yi=Math.floor(y);let fx=x-xi,fy=y-yi;fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);
  const a=hsh(xi,yi),b=hsh(xi+1,yi),c=hsh(xi,yi+1),d=hsh(xi+1,yi+1);return a+(b-a)*fx+(c-a)*fy+(a-b-c+d)*fx*fy}
export function fbm(x,y,o=4){let s=0,a=.5,n=0;for(let i=0;i<o;i++){s+=a*vnoise(x,y);n+=a;a*=.5;x=x*2.03+17.1;y=y*2.01+9.7}return s/n}
// monotone keyed curve
export function keyed(ks){return x=>{if(x<=ks[0][0])return ks[0][1];const n=ks.length;if(x>=ks[n-1][0])return ks[n-1][1];
  let i=0;while(x>ks[i+1][0])i++;return lerp(ks[i][1],ks[i+1][1],ss(ks[i][0],ks[i+1][0],x))}}
// PCHIP
export function pchip(ks){const n=ks.length,h=[],d=[],m=new Array(n).fill(0);for(let i=0;i<n-1;i++){h[i]=ks[i+1][0]-ks[i][0];d[i]=(ks[i+1][1]-ks[i][1])/h[i]}
  m[0]=d[0];m[n-1]=d[n-2];for(let i=1;i<n-1;i++){if(d[i-1]*d[i]<=0)m[i]=0;else{const a=2*h[i]+h[i-1],b=h[i]+2*h[i-1];m[i]=(a+b)/(a/d[i-1]+b/d[i])}}
  return x=>{if(x<=ks[0][0])return ks[0][1];if(x>=ks[n-1][0])return ks[n-1][1];let i=0;while(x>ks[i+1][0])i++;
    const t=(x-ks[i][0])/h[i],t2=t*t,t3=t2*t;return(2*t3-3*t2+1)*ks[i][1]+(t3-2*t2+t)*h[i]*m[i]+(-2*t3+3*t2)*ks[i+1][1]+(t3-t2)*h[i]*m[i+1]}}

// ---------- the one route ----------  [x, z, y]
const arc=(cx,cz,r,a0,a1,n,y0,y1)=>{const o=[];for(let i=0;i<=n;i++){const a=lerp(a0,a1,i/n)*Math.PI/180;o.push([cx+Math.cos(a)*r,cz+Math.sin(a)*r,lerp(y0,y1,i/n)])}return o};
const CP=[
 [640,136,6.4],[600,140,6.2],[555,147,6],[510,151,5.8],[465,152,5.6],[425,153,5.4],
 [385,157,5.2],[345,165,5],[300,176,4.6],[250,185,4.2],[195,190,4],[135,191,4],[80,190,4],[25,190,4],[-20,192,4.2],
 [-50,204,5.2],[-67,232,7.6],[-73,268,11],[-75.5,303,14.4],
 ...arc(-94,332,18,0,180,4,17.2,22),
 [-113.5,303,24.6],[-114,265,28.2],
 ...arc(-130.5,238,18,0,-180,4,30.8,35.6),
 [-150,268,38.4],[-152,305,41.8],[-155,340,45],[-164,368,47.6],[-180,387,49.6],[-201,395,51.2],
 [-224,387,52.2],[-236,362,52.6],[-233,322,52.8],[-221,278,53],[-212,232,53],[-213,192,53],
 [-221,150,53],[-233,105,53],[-241,55,53],[-244,0,53],[-241,-55,53],[-232,-108,53],[-218,-158,53],
 [-203,-193,53.2],[-178,-217,53.5],[-146,-230,53.8],[-108,-237,54],[-68,-244,54],[-30,-251,54]];
function build(){
  const c=new THREE.CatmullRomCurve3(CP.map(p=>new THREE.Vector3(p[0],0,p[1])),false,'centripetal');
  c.arcLengthDivisions=4000;const L=c.getLength(),n=Math.floor(L);const X=new Float32Array(n+1),Y=new Float32Array(n+1),Z=new Float32Array(n+1);
  const v=new THREE.Vector3();for(let i=0;i<=n;i++){c.getPointAt(i/n,v);X[i]=v.x;Z[i]=v.z}
  // light smoothing of plan
  for(let k=0;k<6;k++){const ax=X.slice(),az=Z.slice();for(let i=2;i<n-1;i++){X[i]=(ax[i-2]+ax[i-1]*2+ax[i]*3+ax[i+1]*2+ax[i+2])/9;Z[i]=(az[i-2]+az[i-1]*2+az[i]*3+az[i+1]*2+az[i+2])/9}}
  // elevation against arc length
  const ks=[];let last=-1;for(const p of CP){let bi=0,bd=1e9;for(let i=Math.max(0,last);i<=Math.min(n,Math.max(0,last)+260);i++){const d=(X[i]-p[0])**2+(Z[i]-p[1])**2;if(d<bd){bd=d;bi=i}}if(bi>last){ks.push([bi,p[2]]);last=bi}}
  const f=pchip(ks);for(let i=0;i<=n;i++)Y[i]=f(i);
  for(let k=0;k<40;k++){const a=Y.slice();for(let i=1;i<n;i++)Y[i]=(a[i-1]+2*a[i]+a[i+1])/4}
  const TX=new Float32Array(n+1),TY=new Float32Array(n+1),TZ=new Float32Array(n+1),K=new Float32Array(n+1);
  for(let i=0;i<=n;i++){const a=Math.max(0,i-2),b=Math.min(n,i+2);let x=X[b]-X[a],y=Y[b]-Y[a],z=Z[b]-Z[a];const l=Math.hypot(x,z);TX[i]=x/l;TZ[i]=z/l;TY[i]=y/l}
  for(let i=0;i<=n;i++){const a=Math.max(0,i-4),b=Math.min(n,i+4);const cr=TX[a]*TZ[b]-TZ[a]*TX[b];K[i]=Math.asin(clamp(cr,-1,1))/(b-a)} // + = right-hand turn
  return{n,X,Y,Z,TX,TY,TZ,K};
}
export const R=build();
const g=(A,s)=>{s=clamp(s,0,R.n-.001);const i=s|0,f=s-i;return A[i]+(A[i+1]-A[i])*f};
export function at(s,d=0,h=0,o=new THREE.Vector3()){const tx=g(R.TX,s),tz=g(R.TZ,s);let e=0;if(s<0)e=s;return o.set(g(R.X,s)-tz*d+tx*e,g(R.Y,s)+h,g(R.Z,s)+tx*d+tz*e)}
export const roadY=s=>g(R.Y,s), curv=s=>g(R.K,s), slope=s=>g(R.TY,s);
export const yawAt=s=>Math.atan2(g(R.TX,s),g(R.TZ,s));
export const tan=(s,o=new THREE.Vector3())=>o.set(g(R.TX,s),0,g(R.TZ,s)).normalize();
export function sNear(x,z,a=0,b=R.n){let bi=0,bd=1e18;for(let i=a|0;i<=Math.min(b,R.n);i++){const d=(R.X[i]-x)**2+(R.Z[i]-z)**2;if(d<bd){bd=d;bi=i}}return bi}
// landmarks along the route
export const M={
  start:sNear(574,143), villageEnd:sNear(432,153), gas:sNear(372,159), lake0:sNear(300,176), lake1:sNear(-25,192),
  h1:sNear(-94,350), h2:sNear(-130,220), tun0:sNear(-192,393), tun1:sNear(-214,186), dam0:sNear(-222,148), dam1:sNear(-222,-146), arch:sNear(-92,-240)};
// spatial hash of route samples (every 3 m) for terrain and planting
const CELL=20,H=new Map();for(let i=0;i<=R.n;i+=3){const k=Math.floor(R.X[i]/CELL)+','+Math.floor(R.Z[i]/CELL);if(!H.has(k))H.set(k,[]);H.get(k).push(i)}
export function nearSamples(x,z,rad,cb){const r=Math.ceil(rad/CELL),cx=Math.floor(x/CELL),cz=Math.floor(z/CELL),r2=rad*rad;for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++){const l=H.get((cx+a)+','+(cz+b));if(!l)continue;for(const i of l){const d=(R.X[i]-x)**2+(R.Z[i]-z)**2;if(d<r2)cb(i,d)}}}
export function nearest(x,z,rad=60,skip){let bi=-1,bd=1e9;nearSamples(x,z,rad,(i,d)=>{if(skip&&skip(i))return;if(d<bd){bd=d;bi=i}});if(bi<0)return null;
  // refine on segment, signed lateral (+ right)
  const tx=R.TX[bi],tz=R.TZ[bi],dx=x-R.X[bi],dz=z-R.Z[bi];const al=clamp(dx*tx+dz*tz,-2,2);const px=dx-tx*al,pz=dz-tz*al;return{s:bi+al,d:Math.hypot(px,pz),lat:-dx*tz+dz*tx}}

// ---------- terrain ----------
export const LOW=0, UP=48.2;
export const damX=z=>-216-28*(1-(z/160)**2);
function ridge(x,z){return 1-Math.abs(2*fbm(x,z,4)-1)}
function natural(x,z){
  // lower lake basin
  const pn=x>45?2+ss(45,120,x)*1.3:2,LR=(a,b)=>Math.pow(Math.pow(Math.abs((a-45)/(a>45?322:285)),pn)+Math.pow(Math.abs((b+5)/172),pn),1/pn);
  const k=LR(x,z)+1e-5,gr=Math.hypot(LR(x+1,z)-k,LR(x,z+1)-k)+1e-5;
  let dl=(k-1)/gr;dl+=(fbm(x*.02+3,z*.02,3)-.5)*16;
  const sl=lerp(.60,.20,ss(260,460,x)*(1-ss(640,980,x)))*lerp(1,.8,ss(250,500,z));
  const rug=ridge(x*.0062+5,z*.0062+2),rug2=fbm(x*.03,z*.03,4)-.5;
  let e=dl<0?Math.max(-9,dl*.4):dl<20?dl*.24:4.8+(dl-20)*sl*(.62+.62*rug);
  if(dl>20)e+=rug2*Math.min(14,(dl-20)*.16);
  e=e>95?95+(1-Math.exp(-(e-95)/95))*95*(.6+.8*rug):e;
  // upper valley, opening to the sunset
  const xw=Math.max(0,-240-x),zc=xw*.17,hw=148+xw*.17;
  let du=Math.abs(z-zc)-hw+(fbm(x*.016+9,z*.016,3)-.5)*22;
  let w=du<0?Math.max(39,UP+du*.35):du<14?UP+du*.3:UP+4.2+(du-14)*.5*(.55+.75*rug);
  if(du>14)w+=rug2*Math.min(12,(du-14)*.16);
  const cap=lerp(130,70,ss(200,1300,xw))+UP;w=w>cap?cap+(1-Math.exp(-(w-cap)/60))*60*(.5+rug):w;
  const xd=damX(clamp(z,-175,175)),bw=1.6+Math.max(0,Math.abs(z)-150)*1.3;
  const m=ss(xd+1.5-bw,xd+1.5+bw,x);
  return lerp(w,e,m);
}
// flat shelves: [half-width, blend] by s
const F0=keyed([[M.villageEnd,34],[M.villageEnd+40,26],[M.lake0-60,26],[M.lake0+30,9.6],[M.dam1+4,9.6],[M.dam1+40,14]]);
const F1=keyed([[M.villageEnd,60],[M.villageEnd+40,40],[M.lake0-60,40],[M.lake0+30,18],[M.lake1,18],[M.lake1+60,34],[M.tun0-30,34],[M.tun0,14],[M.dam1+4,14],[M.dam1+40,34]]);
const FLAT=s=>[F0(s),F1(s)];
const skipS=i=>(i>M.tun0+9&&i<M.tun1-9)||(i>M.dam0+4&&i<M.dam1-4);
export function height(x,z){
  let h=natural(x,z);
  // look-out terrace by the finish, keeps the western horizon open
  const px=(x+205)/165,pz=(z+218)/46;const pk=1-ss(.78,1.25,Math.sqrt(px*px+pz*pz));
  if(pk>0&&x<damX(clamp(z,-175,175))+190){h=lerp(h,Math.min(h,52.6),pk);if(x>-235)h=lerp(h,Math.max(h,52.4),pk*ss(-.95,-.6,pz*-1+0)*(z<-185?1:0))}
  let W=0,Y=0,bd=1e9,bi=-1;
  nearSamples(x,z,64,(i,d)=>{if(skipS(i))return;const w=1/(d*d+.5);W+=w;Y+=w*R.Y[i];if(d<bd){bd=d;bi=i}});
  if(bi>=0){const n=nearest(x,z,64,skipS),d=n.d,f=FLAT(bi);let y=Y/W;const nr=1-ss(9,20,d);y=lerp(y,roadY(n.s),nr)-.32;
    // past the portals the hillside must stay up
    let k=1-ss(f[0],f[0]+f[1],d);
    if(bi<=M.tun0+9&&bi>M.tun0-2||bi>=M.tun1-9&&bi<M.tun1+2){const p=bi<M.tun0+20?M.tun0:M.tun1,tx=R.TX[p],tz=R.TZ[p],al=((x-R.X[p])*tx+(z-R.Z[p])*tz)*(p===M.tun0?1:-1);k*=1-ss(1,4,al)}
    h=lerp(h,y,k)}
  // rock cover above the tunnel
  const t=nearest(x,z,40);if(t&&t.s>M.tun0+3&&t.s<M.tun1-3){const in_=Math.min(t.s-M.tun0,M.tun1-t.s);h=Math.max(h,roadY(t.s)+8.8+Math.min(18,in_*.55)*(1-ss(10,40,t.d))-ss(12,40,t.d)*22)}
  return h}
