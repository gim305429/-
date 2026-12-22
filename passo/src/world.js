import * as THREE from 'three';
import {R,M,at,tan,roadY,yawAt,height,nearest,rng,lerp,ss,clamp,LOW,UP,damX,vnoise} from './route.js';
import * as G from './glsl.js';
import {SG} from './tex.js';
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
export const LAMPS=[]; // {p,c,i,r}
export const GLOWS=[]; // {p,size,c,k}
const lin=h=>{const c=new THREE.Color(h);return[c.r,c.g,c.b]};
const TUNG=[1,.585,.27],WARM=[1,.68,.36],WHITE=[.86,.95,1],TUNC=[1,.80,.52];
export function lamp(p,c,i,r=36,glow=1.1,k=1,vol=1){LAMPS.push({p:p.clone(),c,i,r,vol});if(glow)GLOWS.push({p:p.clone(),s:glow,c,k})}
// ---------- lamp grid for baking ----------
let LG=null;const LC=24;
function lampGrid(){LG=new Map();LAMPS.forEach((l,i)=>{const r=Math.ceil(l.r/LC),cx=Math.floor(l.p.x/LC),cz=Math.floor(l.p.z/LC);for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++){const k=(cx+a)*4096+cz+b;let q=LG.get(k);if(!q)LG.set(k,q=[]);q.push(l)}})}
export function bakeE(x,y,z,nx,ny,nz,o,wrap=.06){let r=0,g=0,b=0;const q=LG.get(Math.floor(x/LC)*4096+Math.floor(z/LC));if(q)for(const l of q){const dx=l.p.x-x,dy=l.p.y-y,dz=l.p.z-z,d2=dx*dx+dy*dy+dz*dz;if(d2>l.r*l.r)continue;const d=Math.sqrt(d2)+1e-4;let nl=((dx*nx+dy*ny+dz*nz)/d+wrap)/(1+wrap);if(nl<=0)continue;let w=1-d2/(l.r*l.r);w*=w;const e=l.i*nl*w/(d2+1.4);r+=l.c[0]*e;g+=l.c[1]*e;b+=l.c[2]*e}o[0]=r;o[1]=g;o[2]=b}
// ---------- static geometry builder ----------
const TILE=84;
// cut one big mesh into square tiles so that only what is in view is sent to the GPU
export function tiles(g,mat,size){const P=g.attributes.position.array,I=g.index.array,cells=new Map();for(let i=0;i<I.length;i+=3){const x=(P[I[i]*3]+P[I[i+1]*3]+P[I[i+2]*3])/3,z=(P[I[i]*3+2]+P[I[i+1]*3+2]+P[I[i+2]*3+2])/3;const sz=Math.abs(x)>900||Math.abs(z)>700?size*5:size;const k=(sz===size?'':'f')+Math.floor(x/sz)+','+Math.floor(z/sz);let c=cells.get(k);if(!c)cells.set(k,c=[]);c.push(I[i],I[i+1],I[i+2])}
  const out=[],names=Object.keys(g.attributes);for(const list of cells.values()){const map=new Map(),ix=new Array(list.length);for(let i=0;i<list.length;i++){let j=map.get(list[i]);if(j===undefined){j=map.size;map.set(list[i],j)}ix[i]=j}const n=map.size,h=new THREE.BufferGeometry(),src=[...map.keys()];for(const nm of names){const a=g.attributes[nm],w=a.itemSize,A=a.array,o=new Float32Array(n*w);for(let i=0;i<n;i++)for(let k=0;k<w;k++)o[i*w+k]=A[src[i]*w+k];h.setAttribute(nm,new THREE.BufferAttribute(o,w))}h.setIndex(new THREE.BufferAttribute(n<65536?new Uint16Array(ix):new Uint32Array(ix),1));h.computeBoundingSphere();const m=new THREE.Mesh(h,mat);m.matrixAutoUpdate=false;out.push(m)}return out}
class GB{constructor(){this.p=[];this.n=[];this.c=[];this.u=[];this.m=[];this.i=[];this.M=new THREE.Matrix4();this.a=V(0,0,0);this.b=V(0,0,0)}
  v(x,y,z,nx,ny,nz,c,u,w,m){const a=this.a.set(x,y,z).applyMatrix4(this.M),b=this.b.set(nx,ny,nz).transformDirection(this.M);this.p.push(a.x,a.y,a.z);this.n.push(b.x,b.y,b.z);this.c.push(c[0],c[1],c[2]);this.u.push(u,w);this.m.push(m[0],m[1]||0,m[2]||0,m[3]||0);return this.p.length/3-1}
  // quad from origin o along vectors e (length W) and f (length H); uv in metres unless uv rect given
  quad(o,e,f,c,m,sub=0,uv){const W=e.length(),H=f.length(),n=V(0,0,0).crossVectors(e,f).normalize();const nx=sub?Math.max(1,Math.round(W/sub)):1,ny=sub?Math.max(1,Math.round(H/sub)):1;const b0=this.p.length/3;
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){const s=i/nx,t=j/ny;this.v(o.x+e.x*s+f.x*t,o.y+e.y*s+f.y*t,o.z+e.z*s+f.z*t,n.x,n.y,n.z,c,uv?lerp(uv[0],uv[2],s):s*W,uv?lerp(uv[1],uv[3],t):t*H,m)}
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const a=b0+j*(nx+1)+i;this.i.push(a,a+1,a+nx+2,a,a+nx+2,a+nx+1)}}
  box(x,y,z,w,h,d,c,m=[0],sub=0,skip=''){ // centre x,z ; base y
    const a=x-w/2,b=x+w/2,e=z-d/2,f=z+d/2;const q=(k,o,u,v)=>{if(!skip.includes(k))this.quad(o,u,v,c,m,sub)};
    q('f',V(a,y,f),V(w,0,0),V(0,h,0));q('b',V(b,y,e),V(-w,0,0),V(0,h,0));q('l',V(a,y,e),V(0,0,d),V(0,h,0));q('r',V(b,y,f),V(0,0,-d),V(0,h,0));q('t',V(a,y+h,f),V(w,0,0),V(0,0,-d));q('d',V(a,y,e),V(w,0,0),V(0,0,d))}
  cyl(x,y,z,r,h,c,m=[0],seg=8,r2=r){const b0=this.p.length/3;for(let j=0;j<2;j++)for(let i=0;i<=seg;i++){const a=i/seg*Math.PI*2,q=j?r2:r;this.v(x+Math.cos(a)*q,y+j*h,z+Math.sin(a)*q,Math.cos(a),0,Math.sin(a),c,a*r,j*h,m)}for(let i=0;i<seg;i++){const a=b0+i;this.i.push(a,a+seg+1,a+seg+2,a,a+seg+2,a+1)}}
  tube(pts,r,c,m=[0],seg=5){const b0=this.p.length/3,T=V(0,0,0),U=V(0,0,0),W=V(0,0,0);pts.forEach((p,k)=>{T.subVectors(pts[Math.min(k+1,pts.length-1)],pts[Math.max(k-1,0)]).normalize();U.set(0,1,0);if(Math.abs(T.y)>.95)U.set(1,0,0);W.crossVectors(T,U).normalize();U.crossVectors(W,T);for(let i=0;i<=seg;i++){const a=i/seg*6.28318,ca=Math.cos(a),sa=Math.sin(a),nx=W.x*ca+U.x*sa,ny=W.y*ca+U.y*sa,nz=W.z*ca+U.z*sa;this.v(p.x+nx*r,p.y+ny*r,p.z+nz*r,nx,ny,nz,c,k,i,m)}});for(let k=0;k<pts.length-1;k++)for(let i=0;i<seg;i++){const a=b0+k*(seg+1)+i;this.i.push(a,a+seg+1,a+seg+2,a,a+seg+2,a+1)}}
  // profile [(lat,h)...] swept along the route, normal to the left of the profile direction
  sweep(s0,s1,ds,prof,c,mf,yoff){const n=Math.max(1,Math.round((s1-s0)/ds)),np=prof.length,b0=this.p.length/3;const arc=[0];for(let i=1;i<np;i++)arc[i]=arc[i-1]+Math.hypot(prof[i][0]-prof[i-1][0],prof[i][1]-prof[i-1][1]);
    const N=prof.map((p,i)=>{const a=prof[Math.max(0,i-1)],b=prof[Math.min(np-1,i+1)];const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);return[-dy/l,dx/l]});const T=V(0,0,0),P=V(0,0,0);const sv=this.M.clone();this.M.identity();
    for(let k=0;k<=n;k++){const s=lerp(s0,s1,k/n);tan(s,T);const rx=-T.z,rz=T.x;for(let i=0;i<np;i++){at(s,prof[i][0],0,P);const h=prof[i][1]+(yoff?yoff(s):0);const m=typeof mf==='function'?mf(s,prof[i],arc[i]):mf;const cc=typeof c==='function'?c(s,T):c;this.v(P.x,P.y+h,P.z,rx*N[i][0],N[i][1],rz*N[i][0],cc,s,arc[i],m)}}
    for(let k=0;k<n;k++)for(let i=0;i<np-1;i++){const a=b0+k*np+i;this.i.push(a,a+1,a+np+1,a,a+np+1,a+np)}this.M.copy(sv)}
  build(mat){const n=this.p.length/3,g=new THREE.BufferGeometry(),bk=new Float32Array(n*3),o=[0,0,0];for(let i=0;i<n;i++){bakeE(this.p[i*3],this.p[i*3+1],this.p[i*3+2],this.n[i*3],this.n[i*3+1],this.n[i*3+2],o);bk[i*3]=o[0];bk[i*3+1]=o[1];bk[i*3+2]=o[2]}
    const A=(k,a,s)=>g.setAttribute(k,new THREE.BufferAttribute(new Float32Array(a),s));A('position',this.p,3);A('normal',this.n,3);A('aCol',this.c,3);A('aUv',this.u,2);A('aMat',this.m,4);g.setAttribute('aBake',new THREE.BufferAttribute(bk,3));g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.i),1));g.computeBoundingSphere();return tiles(g,mat,TILE)}
  take(b){const n=this.p.length/3;const A=(a,c)=>{for(let i=0;i<c.length;i++)a.push(c[i])};A(this.p,b.p);A(this.n,b.n);A(this.c,b.c);A(this.u,b.u);A(this.m,b.m);for(let i=0;i<b.i.length;i++)this.i.push(b.i[i]+n)}
}
// local frame facing the road: +Z toward the road, X along the wall
function facing(s,d,h=0,face){const side=Math.sign(d),T=tan(s),rt=V(-T.z,0,T.x),Z=rt.multiplyScalar(face!==undefined?face:-side),X=V(0,1,0).cross(Z);return new THREE.Matrix4().makeBasis(X,V(0,1,0),Z).setPosition(at(s,d,h))}
const travel=(s,d=0,h=0,rev=false)=>{const Z=tan(s);if(rev)Z.negate();const X=V(0,1,0).cross(Z);return new THREE.Matrix4().makeBasis(X,V(0,1,0),Z).setPosition(at(s,d,h))};
const h11=p=>{const f=x=>x-Math.floor(x);p=f(p*.1031);p*=p+33.33;p*=p+p;return f(p)};
const PL=['#c9a27a','#d8c3a0','#b9856a','#cdb38a','#a9a08c','#d6b7a0','#bfa98f','#c98f6e','#b7b09a'].map(lin),RF=['#5a2f22','#4b2a22','#63392a','#3f3230'].map(lin);
function house(b,Mx,W,D,H,seed,opt={}){b.M.copy(Mx);const col=PL[(seed*7)%PL.length],rf=RF[seed%RF.length],od=seed*2+1,ev=seed*2;const sub=opt.sub??1.4;
  b.quad(V(-W/2,0,0),V(W,0,0),V(0,H,0),col,[1,od+.0,W,H],sub);b.quad(V(W/2,0,0),V(0,0,-D),V(0,H,0),col,[1,ev,D,H],sub);b.quad(V(W/2,0,-D),V(-W,0,0),V(0,H,0),col,[1,ev+4,W,H],sub*2);b.quad(V(-W/2,0,-D),V(0,0,D),V(0,H,0),col,[1,ev+8,D,H],sub);
  const rh=opt.rh??W*.30,ov=.55;if(opt.gable){// gable toward street
    const sl=Math.hypot(W/2+ov,rh*(1+ov*2/W));for(const sg of[-1,1]){const o=sg<0?V(-W/2-ov,H-rh*ov*2/W,ov):V(W/2+ov,H-rh*ov*2/W,-D-ov);b.quad(o,V(0,0,sg<0?-(D+2*ov):(D+2*ov)).multiplyScalar(-1).negate(),V(-sg*(W/2+ov),rh*(1+ov*2/W),0),rf,[2],1.6)}
    for(const z of[0,-D]){const n=b.p.length/3,k=z===0?1:-1;b.v(-W/2,H,z,0,0,k,col,0,H,[0]);b.v(W/2,H,z,0,0,k,col,W,H,[0]);b.v(0,H+rh,z,0,0,k,col,W/2,H+rh,[0]);b.i.push(n,n+1,n+2)}
  }else{const r=opt.rh??D*.32;const up=V(0,r*(1+ov*2/D),-(D/2+ov));b.quad(V(-W/2-.3,H-r*ov*2/D,ov),V(W+.6,0,0),up,rf,[2],1.6);b.quad(V(W/2+.3,H-r*ov*2/D,-D-ov),V(-W-.6,0,0),V(0,up.y,-up.z),rf,[2],1.6);
    for(const x of[-W/2,W/2]){const n=b.p.length/3,k=Math.sign(x);b.v(x,H,0,k,0,0,col,0,H,[0]);b.v(x,H,-D,k,0,0,col,D,H,[0]);b.v(x,H+r,-D/2,k,0,0,col,D/2,H+r,[0]);b.i.push(n,n+1,n+2)}}
  b.box(0,H-.14,ov*.5,W+.5,.14,ov+.1,[.10,.085,.07],[0]);// eave
  if(opt.sub===undefined)b.box(W*.28,H+rh*.3,-D*.45,.8,rh*.9+.8,.8,[.16,.11,.09],[10]);
  const shop=h11(od*1.7)>.38;if(opt.front&&shop){const names=['forno','caffe','vini','fiori'],nm=names[seed%4],q=SG[nm],w=Math.min(W*.62,nm==='fiori'?2.4:4.4),hh=w*(q[3]-q[1])/(q[2]-q[0]);
      b.quad(V(-w/2,2.98,.12),V(w,0,0),V(0,hh,0),[.05,.04,.03],[7,1.7],0,q);const aw=[[.32,.05,.035],[.04,.16,.12],[.28,.20,.10],[.05,.09,.20]][(seed>>1)%4];if(seed%3)b.quad(V(-W/2+.4,2.45,1.45),V(W-.8,0,0),V(0,.62,-1.42),aw,[0],1.2);
      lamp(V(0,2.3,1.7).applyMatrix4(Mx),[1,.68,.38],8,16,0)}
  if(opt.hotel){const q=SG.hotel,hx=W/2-.6;b.quad(V(hx+.06,3.9,1.4),V(0,0,-1.1),V(0,3.8,0),[.1,.02,.02],[7,2.6],0,q);b.quad(V(hx-.06,3.9,.3),V(0,0,1.1),V(0,3.8,0),[.1,.02,.02],[7,2.6],0,q);lamp(V(hx,5.4,1.9).applyMatrix4(Mx),[1,.32,.16],7,16,.0)}
  if(opt.farm){const q=SG.farm;b.quad(V(-W/2+.6,3.7,.2),V(1.15,0,0),V(0,1.15,0),[0,0,0],[7,3],0,q);lamp(V(-W/2+1.1,4.2,1.1).applyMatrix4(Mx),[.15,1,.5],9,15,.6,.5)}
  b.M.identity()}
function lantern(b,s,d,h=4.3,i=9.5,arm=.9){const Mx=facing(s,d);b.M.copy(Mx);const ir=[.022,.024,.026];b.cyl(0,0,0,.13,.7,ir,[4],7,.10);b.cyl(0,.7,0,.055,h-.7,ir,[4],6);b.box(0,h,arm/2,.06,.06,arm+.1,ir,[4]);b.cyl(0,h-.62,arm,.20,.5,TUNG,[5,4.5],6,.13);b.cyl(0,h-.12,arm,.26,.16,ir,[4],6,.06);b.M.identity();lamp(V(0,h-.42,arm).applyMatrix4(Mx),TUNG,i,34,1.5,1.5)}
function mast(b,s,d,h=7.4,i=46,c=WARM,arm=1.9){const Mx=facing(s,d);b.M.copy(Mx);const ir=[.10,.105,.11];b.cyl(0,0,0,.11,h,ir,[4],7,.06);b.box(0,h-.03,arm/2,.07,.07,arm,ir,[4]);b.box(0,h-.08,arm,.26,.1,.7,ir,[4]);b.quad(V(-.11,h-.09,arm-.3),V(.22,0,0),V(0,0,.6),c,[5,14]);b.M.identity();lamp(V(0,h-.25,arm).applyMatrix4(Mx),c,i,42,2.0,2.4)}
const RAIL=[[0,.42],[-.05,.46],[-.02,.55],[-.05,.63],[0,.68]];
function rail(b,s0,s1,d){const g=[.30,.31,.32],sd=Math.sign(d);const pr=RAIL.map(p=>[d+(sd>0?p[0]:-p[0]),p[1]]);if(sd>0)pr.reverse();b.sweep(s0,s1,2,pr,g,[4]);b.sweep(s0,s1,2,pr.map(p=>[p[0]+sd*.03,p[1]]).reverse(),g,[4]);
  for(let s=s0;s<s1;s+=4){b.M.copy(facing(s,d+sd*.1));b.box(0,-.4,0,.12,1.05,.1,g,[4]);if(Math.round(s/4)%2===0)b.box(0,.70,.05,.10,.09,.03,[1,.25,.05],[8]);b.M.identity()}}
export function buildWorld(mats,quality=1){
  const r=rng(4242),chunks={};const B=k=>chunks[k]||(chunks[k]=new GB());
  // ===== VILLAGE =====
  {const b=B('village');let seed=3;for(const side of[1,-1]){let s=6;while(s<M.villageEnd-8){const W=7.6+r()*5,H=[6.45,9.4,9.4,6.45,12.35][(r()*5)|0],D=9+r()*3;if(r()<.10){s+=4.5;continue}const c=s+W/2;const kx=1;
        house(b,facing(c,side*(7.25+r()*.25)),W-.06,D,H,seed,{front:true,gable:r()<.32,hotel:seed===9||seed===22,farm:seed===13||seed===28,sub:1.5});seed++;s+=W}}
    // second rows and hillside houses
    for(let i=0;i<46;i++){const s=r()*(M.villageEnd+20),d=(r()<.5?-1:1)*(27+r()*46);const p=at(s,d);const y=height(p.x,p.z);const Mx=facing(s,d,0).setPosition(p.x,y-.4,p.z);house(b,Mx,8+r()*5,9,r()<.5?6.45:9.4,60+i,{gable:r()<.5,sub:5});if(r()<.4)lamp(V(p.x,y+3.5,p.z).add(tan(s).multiplyScalar(7)),TUNG,14,24,1.2)}
    // bell tower
    {const p=at(150,31),y=height(p.x,p.z);const Mx=facing(150,31).setPosition(p.x,y-.3,p.z);b.M.copy(Mx);const c=[.42,.36,.27];b.box(0,0,0,5.4,21,5.4,c,[10],2);b.box(0,21,0,6,.5,6,[.3,.27,.22],[0]);for(const[x,z]of[[-2.2,-2.2],[2.2,-2.2],[-2.2,2.2],[2.2,2.2]])b.box(x,21.5,z,1,4,1,c,[0]);b.box(0,25.5,0,6,.5,6,[.3,.27,.22],[0]);b.cyl(0,26,0,3.5,8,[.10,.16,.14],[4],8,.05);b.quad(V(-1.2,16.5,2.76),V(2.4,0,0),V(0,2.4,0),c,[7,1.5],0,SG.clock);b.M.identity();for(const o of[[0,1,7],[7,1,0],[-7,1,0]])lamp(V(...o).applyMatrix4(Mx),TUNG,75,34,0);lamp(V(0,23.4,0).applyMatrix4(Mx),TUNG,26,18,2)}
    for(let s=8,k=0;s<M.villageEnd+4;s+=17,k++)lantern(b,s,k%2?5.0:-5.0);
    // festoon lights over the street
    for(let s=20;s<M.villageEnd-14;s+=23){const pts=[];for(let i=0;i<=16;i++){const t=i/16;pts.push(at(s+Math.sin(t*3)*1.2,lerp(-7.1,7.1,t),6.1-Math.sin(t*Math.PI)*1.15))}b.tube(pts,.018,[.01,.01,.01],[0],3);for(let i=1;i<16;i++){const p=pts[i];b.cyl(p.x,p.y-.17,p.z,.055,.13,[1,.60,.24],[5,7],5,.035);GLOWS.push({p:V(p.x,p.y-.11,p.z),s:.34,c:[1,.58,.22],k:.8})}lamp(V(pts[8].x,pts[8].y,pts[8].z),[1,.6,.26],8,18,0)}
    // street furniture
    for(let s=12;s<M.villageEnd;s+=6.5+r()*5){const sd=r()<.5?-1:1;b.M.copy(facing(s,sd*6.55,.13));if(r()<.45){b.box(0,0,0,1.5,.5,.5,[.16,.09,.05],[11]);b.box(0,.5,0,1.35,.32,.36,[.03,.07,.025],[13])}else if(r()<.5){b.cyl(0,0,0,.05,.95,[.02,.02,.02],[4],6)}else{b.box(0,.40,0,1.7,.07,.45,[.14,.08,.045],[11]);b.box(-.7,0,0,.07,.42,.4,[.03,.03,.03],[4]);b.box(.7,0,0,.07,.42,.4,[.03,.03,.03],[4]);b.box(0,.55,-.2,1.7,.34,.05,[.14,.08,.045],[11])}b.M.identity()}
    b.M.copy(travel(M.villageEnd+6,5.6,0,true));b.cyl(0,0,0,.05,2.9,[.2,.2,.2],[4],6);b.quad(V(-.42,2.05,.06),V(.84,0,0),V(0,.84,0),[.3,.3,.3],[7,.12,1],0,SG.lim);b.M.identity()}
  // ===== GAS STATION (left of the road) =====
  {const b=B('gas'),s=M.gas;const Mx=facing(s,-14.5);b.M.copy(Mx);const wh=[.72,.74,.75],dk=[.05,.055,.06];const L=23,D=11,h=5.1;
    b.box(0,h,0,L,.95,D,wh,[0],2);b.box(0,h+.16,0,L+.10,.16,D+.10,[.10,.95,1],[5,3.2]);b.box(0,h+.66,0,L+.10,.10,D+.10,[1,.42,.08],[5,3.0]);
    b.quad(V(-3.2,h+.02,D/2+.09),V(2.9,0,0),V(0,.92,0),dk,[7,2.2],0,SG.luma);
    for(const x of[-8,0,8])for(const z of[-3,3]){b.quad(V(x-1.5,h-.02,z-.55),V(3,0,0),V(0,0,1.1),[.86,.96,1],[5,11]);lamp(V(x,h-.4,z).applyMatrix4(Mx),WHITE,44,32,0)}
    for(const x of[-7,7]){b.box(x,.02,0,4.6,.16,1.3,[.42,.42,.40],[3],1.5);for(const q of[-2,2])b.cyl(x+q*1.0,.0,0,.17,h,wh,[4],8);for(const q of[-.85,.85]){b.box(x+q,.18,0,.85,1.75,.62,[.62,.65,.66],[4],1);b.box(x+q,1.93,0,.87,.34,.64,[.10,.85,.95],[5,1.6]);for(const z of[.33,-.33])b.quad(z>0?V(x+q-.25,1.25,z):V(x+q+.25,1.25,z),V(z>0?.5:-.5,0,0),V(0,.4,0),[.75,.9,1],[5,1.4])}}
    b.box(0,0,-13.4,17,4.1,7,[.50,.50,.48],[0],2,'f');b.box(0,4.1,-13.2,18,.5,8,[.12,.13,.14],[0],2);b.box(0,4.22,-9.17,18.1,.18,.06,[.10,.95,1],[5,3]);
    // glazed shop front
    for(let i=0;i<7;i++){const x=-7.9+i*2.3;b.quad(V(x,.25,-9.9),V(2.12,0,0),V(0,3.2,0),[.95,.97,.92],[5,.0]);b.box(x-.09,0,-9.86,.09,3.7,.12,dk,[4])}
    b.box(0,0,-13,15.8,.12,5.8,[.55,.55,.52],[0],2);b.quad(V(-7.9,.1,-12.8),V(15.8,0,0),V(0,3.5,0),[.92,.95,.88],[5,.95]);for(let i=0;i<6;i++)for(let j=0;j<4;j++){const c=[[.9,.25,.1],[.15,.5,.8],[.95,.75,.15],[.2,.6,.25]][(i+j*2)%4];b.box(-6.6+i*2.6,.3+j*.62,-12.3,1.9,.42,.5,c.map(v=>v*.6),[5,.55])}
    lamp(V(0,3,-8.4).applyMatrix4(Mx),WHITE,30,24,0);b.M.identity();
    const T=travel(s-19,-6.6,0,true);b.M.copy(T);b.box(0,0,0,2.3,7.2,.42,[.08,.09,.10],[4],2);for(const k of[1,-1]){const z=k*.23;b.quad(V(-k*1.05,5.6,z),V(k*2.1,0,0),V(0,1.15,0),dk,[7,2.2],0,SG.luma);b.quad(V(-k*.95,2.3,z),V(k*1.9,0,0),V(0,2.95,0),dk,[7,1.7],0,SG.price)}b.M.identity();lamp(at(s-21,-5.6,4),[.6,.9,1],16,18,0);
    mast(b,s-42,11.5,6.4,30,WHITE,2.4);mast(b,s-6,11.5,6.4,30,WHITE,2.4);
    // a parked van
    b.M.copy(facing(s-7,-20.5).multiply(new THREE.Matrix4().makeRotationY(.12)));const vc=[.34,.38,.40];b.box(0,.42,0,4.9,1.0,1.9,vc,[4],1);b.box(-.25,1.42,0,4.0,.85,1.7,[.02,.025,.03],[4],1);b.box(-.3,2.22,0,3.8,.08,1.66,vc,[4],1);for(const x of[-1.55,1.5])for(const z of[-.86,.86]){for(let q=0;q<1;q++)b.box(x,.0,z,.66,.62,.22,[.01,.01,.01],[0])}b.M.identity();
    for(let q=0;q<4;q++)mast(b,s+30+q*30,-6.2,7.4,38)}
  // ===== LAKE ROAD =====
  {const b=B('lake');for(let s=M.lake0+38;s<M.lake1-10;s+=31)mast(b,s,6.3,6.6,46,WARM,1.6);rail(b,M.lake0-14,M.lake0+84,4.85);rail(b,M.lake0+212,M.lake1+36,4.85);b.sweep(M.lake0+84,M.lake0+212,2,[[4.6,0],[4.6,.16],[5.0,.16],[5.0,0]],[.12,.11,.10],[3]);for(let s=M.lake0+85;s<M.lake0+212;s+=4){b.M.copy(facing(s,4.8,.16));b.cyl(0,0,0,.075,.42,[.05,.05,.055],[4],7);b.box(0,.30,.08,.09,.06,.02,[1,.4,.1],[8]);b.M.identity()}
    b.sweep(M.lake0+6,M.lake1+20,2,[[-7.0,-.4],[-7.25,1.5],[-7.75,1.55],[-7.75,-.4]],[.20,.185,.165],[10]);
    // jetty
    const p0=at(505,13),D=V(0,0,0).subVectors(at(505,40),p0).normalize(),X=V(0,1,0).cross(D);b.M.copy(new THREE.Matrix4().makeBasis(X,V(0,1,0),D).setPosition(p0.x,1.0,p0.z));b.box(0,0,13,2.2,.14,32,[.15,.11,.075],[11],2);for(let z=0;z<30;z+=4)for(const x of[-1,1])b.cyl(x,-5,z,.12,6,[.07,.055,.04],[0],6);const jm=b.M.clone();b.box(.9,.1,28,.09,2.7,.09,[.05,.05,.05],[4]);
    for(const[z,x,a]of[[10,2.4,.05],[17,-2.5,-.04],[24,2.5,.02]]){b.box(x,-.75,z,1.7,.55,5.2,[.30,.32,.33],[4],2);b.box(x,-.2,z-.6,1.2,.5,1.9,[.05,.10,.14],[4])}b.M.identity();lamp(V(.9,2.7,28).applyMatrix4(jm),TUNG,30,30,1.7,1.6);lamp(V(-.9,1.6,2).applyMatrix4(jm),TUNG,16,20,1.2);
    b.M.copy(travel(M.lake1-22,-5.8,0,true));b.cyl(-.9,0,0,.05,2.7,[.2,.2,.2],[4],6);b.cyl(.9,0,0,.05,2.7,[.2,.2,.2],[4],6);b.quad(V(-1.15,1.75,.06),V(2.3,0,0),V(0,.85,0),[.2,.1,.05],[7,.12,1],0,SG.passo);b.M.identity();
    // hamlets round the shore
    let k=200;const ham=[[392,-60,16,60],[285,-188,16,60],[60,-205,14,80],[-60,-190,8,40],[396,50,9,40]];for(const[hx,hz,n,sp]of ham)for(let i=0;i<n;i++){const x=hx+(r()-.5)*sp*1.6,z=hz+(r()-.5)*sp;const y=height(x,z);if(y<1.4||y>45)continue;const nr=nearest(x,z,30);if(nr&&nr.d<22)continue;const a=Math.atan2(45-x,-5-z)+(r()-.5)*.5;const Mx=new THREE.Matrix4().makeRotationY(a).setPosition(x,y-1.2,z);house(b,Mx,8+r()*4,8,7.2+r()*2.4,k++,{gable:r()<.5,sub:6});if(r()<.75)lamp(V(0,4.4,5).applyMatrix4(Mx),r()<.7?TUNG:WARM,24,26,1.7,1.8)}}
  // ===== FOREST CLIMB =====
  {const b=B('forest');rail(b,M.lake1+36,M.h1-4,-4.85);rail(b,M.h1-26,M.h1+24,-4.95);rail(b,M.h1+30,M.h2-30,4.85);rail(b,M.h2-26,M.h2+26,4.95);rail(b,M.h2+30,M.tun0-16,-4.85);
    const wall=[[.20,.185,.165],[10]];b.sweep(M.lake1+44,M.h1-24,2,[[6.6,1.3],[6.3,-.4]].concat([]).reverse().map(p=>p).reverse(),...wall);b.sweep(M.h1+34,M.h2-28,2,[[-6.3,-.4],[-6.6,1.4],[-7.2,1.45]],...wall);b.sweep(M.h2+34,M.tun0-22,2,[[7.2,1.45],[6.6,1.4],[6.3,-.4]],...wall);b.sweep(M.lake1+44,M.h1-24,2,[[7.2,1.35],[6.6,1.3]],...wall);
    for(const[c,sd]of[[M.h1,-1],[M.h2,1]])for(let k=-3;k<=3;k++){const s=c+k*7.2;b.M.copy(travel(s-1,sd*5.7,0,true));b.cyl(0,-.3,0,.04,1.5,[.2,.2,.2],[4],5);const q=SG.chev,fl=sd>0?q:q;b.quad(V(-.5,.95,.05),V(1,0,0),V(0,1,0),[.35,.35,.35],[7,.03,1],0,sd<0?q:[q[2],q[1],q[0],q[3]]);b.M.identity()}
    for(let s=M.lake1+50;s<M.tun0-12;s+=18)for(const sd of[-1,1]){const rs=s<M.h1-24?-1:s<M.h1+30?-1:s<M.h2-28?1:s<M.h2+28?1:-1;if(sd===rs)continue;b.M.copy(travel(s,sd*6.15,0,true));b.box(0,-.3,0,.11,1.25,.06,[.5,.5,.48],[0]);b.box(0,.68,.035,.07,.17,.02,sd>0?[1,.30,.05]:[.8,.85,.9],[8]);b.M.identity()}}
  // ===== TUNNEL =====
  {const b=B('tunnel');const prof=[];const W=5.2,sp=2.2,Hh=4.2;prof.push([-W,.0],[-W,.42],[-W,.9],[-W,1.35],[-W,1.95],[-W,2.2]);for(let i=1;i<24;i++){const a=Math.PI*(1-i/24);prof.push([Math.cos(a)*W,sp+Math.sin(a)*Hh])}prof.push([W,2.2],[W,1.95],[W,1.35],[W,.9],[W,.42],[W,0]);
    const s0=M.tun0,s1=M.tun1;b.sweep(s0,s1,1,prof.slice().reverse(),(s,T)=>[T.x*.5+.5,.5,T.z*.5+.5],(s,p)=>[9,Math.exp(-Math.min(s-s0,s1-s)/5)*.8,p[0],p[1]]);
    for(const sd of[-1,1]){const c=[.20,.195,.18],k=sd<0?[[-W-.4,.24],[-4.06,.24],[-3.96,-.03]]:[[3.96,-.03],[4.06,.24],[W+.4,.24]];b.sweep(s0-1,s1+1,2,k.slice().reverse().reverse(),c,[3])}
    for(let q=Math.ceil(s0/7);q*7+5.2<s1;q++){const s=q*7+3.5;if(s<s0+1.6)continue;for(const x of[-3,3]){const Mx=travel(s,0);b.M.copy(Mx);b.box(-x,5.50,0,.34,.14,2.9,[.12,.12,.12],[4]);b.quad(V(-x-.12,5.485,-1.3),V(.24,0,0),V(0,0,2.6),TUNC,[5,10]);b.M.identity();lamp(V(-x,5.35,0).applyMatrix4(Mx),TUNC,11,17,.9,.5)}}
    for(let s=s0+28;s<s1-10;s+=52){b.M.copy(facing(s,5.16,1.9,-1));b.box(0,0,0,1.3,.7,.10,[.01,.05,.03],[4]);b.quad(V(-.62,.03,.06),V(1.24,0,0),V(0,.64,0),[0,.1,.04],[7,1.5],0,SG.exit);b.M.identity();lamp(at(s,4.6,2.2),[.12,1,.45],1.0,6,0)}
    for(const[s,rev]of[[s0,true],[s1,false]]){const Mx=travel(s,0,0,rev);b.M.copy(Mx);const OW=9.2,OH=10.2,st=[.27,.25,.22];const P=prof.map(p=>[p[0],p[1]]);const out=P.map(([x,y])=>{if(y<=2.2)return[Math.sign(x)*OW,y*OH/6.4];const a=Math.atan2(y-2.2,x);const k=Math.min(OW/Math.max(1e-4,Math.abs(Math.cos(a))),(OH-3.45)/Math.max(1e-4,Math.sin(a)));return[Math.cos(a)*k,3.45+Math.sin(a)*k]});
      const z=.9;for(let i=0;i<P.length-1;i++){const q=[P[i],P[i+1],out[i+1],out[i]];const n0=b.p.length/3;const K=6;for(let j=0;j<=K;j++)for(const e of[0,1]){const t=j/K,x=lerp(q[e][0],q[3-e][0],t),y=lerp(q[e][1],q[3-e][1],t);b.v(x,y,z,0,0,1,st,x+20,y,[10])}for(let j=0;j<K;j++){const a=n0+j*2;b.i.push(a,a+2,a+1,a+1,a+2,a+3)}
        // reveal + voussoir ring
        const e=V(P[i+1][0]-P[i][0],P[i+1][1]-P[i][1],0);b.quad(V(P[i][0],P[i][1],z),V(0,0,-1.1),e,[.34,.32,.28],[0]);
        const R1=1.12;b.quad(V(P[i][0],P[i][1],z+.18),e,V(P[i][0]*(R1-1),(P[i][1]>2.2?(P[i][1]-2.2)*.14:0)+.0001,0),[.42,.39,.34],[10])}
      b.box(0,OH-.05,z-.4,OW*2+.6,.55,1.7,[.36,.33,.29],[10],2);for(let k=0;k<2;k++)b.quad(V(-17,k?17:OH-.2,k?-9.5:z-.6),V(34,0,0),V(0,k?9:7.3,k?-16:-8.9),[.05,.05,.04],[13,.25],2.5);b.quad(V(-2.1,7.35,z+.08),V(4.2,0,0),V(0,.82,0),[.05,.1,.2],[7,.9],0,SG.gall);
      for(const x of[-1,1]){b.quad(V(x*OW+(x<0?-11:0),-1,z+(x<0?7:0)),V(11,0,x<0?-7:7),V(0,OH*.62+1,0),st,[10],2)}
      b.M.identity();for(const x of[-6.4,6.4])lamp(V(x,7.6,3.2).applyMatrix4(Mx),TUNC,34,26,1.3,1.4)}}
  // ===== DAM =====
  {const b=B('dam');const s0=M.dam0-19,s1=M.dam1+17,cc=[.36,.345,.32];const face=[[5.75,.0],[5.75,-1.3],[5.2,-2.2],[5.1,-5],[5.4,-9],[6.2,-14],[7.4,-19],[9,-25],[11.2,-31],[13.8,-37],[16.8,-43],[20.4,-49],[24.5,-55],[27,-60]];
    b.sweep(s0,s1,2.5,face,cc,[3]);b.sweep(s0,s1,3,[[-5.75,-16],[-5.3,-4],[-5.3,-2.1],[-5.75,-1.3],[-5.75,0]],cc,[3]);
    for(const sd of[-1,1]){const p=sd>0?[[5.32,0],[5.32,.48],[5.75,.48],[5.75,0]]:[[-5.75,0],[-5.75,.48],[-5.32,.48],[-5.32,0]];b.sweep(s0,s1,2,p,[.40,.385,.355],[3]);
      for(const h of[.64,.82]){const pts=[];for(let s=s0;s<=s1;s+=3)pts.push(at(s,sd*5.54,h));b.tube(pts,h>.7?.030:.014,[.12,.125,.13],[4],5)}for(let s=s0;s<s1;s+=3)b.cyl(...at(s,sd*5.54,.48).toArray(),.022,.34,[.12,.125,.13],[4],5)}
    for(let s=s0+4;s<s1;s+=5.5){b.M.copy(facing(s,5.3,-3.1,1));b.box(0,0,.25,.7,1.8,.7,cc,[3]);b.M.identity()}
    const mid=(M.dam0+M.dam1)/2;for(let k=0,s=s0+16;s<s1-6;s+=27,k++)mast(b,s,5.45,6.4,36,WARM,1.5);
    // spillway piers and gates
    for(let k=-3;k<=3;k++){const s=mid+k*9.5;b.M.copy(facing(s,5.2,0,1));b.box(0,-26,3.6,1.3,24.4,9.5,cc,[3],3);b.M.identity();if(k<3){b.M.copy(facing(s+4.75,5.2,0,1));b.box(0,-8.2,.7,8.1,5.4,.5,[.09,.13,.13],[4],2);b.quad(V(-4,-2.75,1.05),V(8,0,0),V(0,.10,0),[1,.7,.35],[5,2.5]);b.M.identity();lamp(at(s+4.75,8,-3.2),WARM,46,26,0)}}
    for(let s=s0+30;s<s1-24;s+=24){if(Math.abs(s-mid)<20)continue;lamp(at(s,27.5,-45),TUNG,430,58,0)}lamp(at(mid,36,-36),TUNG,460,60,0);
    // power house at the foot
    {const Mx=facing(mid,42,-52.4,1);b.M.copy(Mx);b.box(0,0,0,46,11,13,[.40,.37,.32],[1,501,46,11],3);b.box(0,11,0,47,.8,14,[.2,.2,.19],[3],4);b.M.identity();for(const x of[-18,0,18])lamp(V(x,6,10).applyMatrix4(Mx),TUNG,60,34,1.8,2)}
    // intake tower on the reservoir side
    for(const q of[-46,46]){b.M.copy(facing(mid+q,-8.6,0,1));b.box(0,-14,0,5.6,14.0,5.6,cc,[3],2);b.box(0,0,0,5.2,4.6,4.9,[.44,.41,.35],[1,301,5.2,4.6],1.5);b.box(0,4.6,0,6.2,.35,6,[.10,.10,.10],[4]);b.cyl(1.6,4.9,0,.04,4,[.1,.1,.1],[4],5);b.M.identity();const p=at(mid+q-1.6,-8.6,9.0);GLOWS.push({p,s:1.2,c:[1,.06,.03],k:3,blink:1});lamp(at(mid+q,-5.4,3.4),WARM,12,14,.8)}}
  // ===== FINISH =====
  {const b=B('finish'),s=M.arch;const Mx=travel(s,0,0,false);b.M.copy(Mx);const pts=[],N=30,rx=5.9,ry=5.75;for(let i=0;i<=N;i++){const a=Math.PI*i/N;pts.push([Math.cos(a)*rx,Math.sin(a)*ry])}
    for(let i=0;i<N;i++){const a=pts[i],c=pts[i+1];const e=V(c[0]-a[0],c[1]-a[1],0),n=V(e.y,-e.x,0).normalize();const T=.80,W=1.15,dk=[.045,.047,.055];const A=V(a[0],a[1],0),k=(p,o,z)=>V(p.x+n.x*o,p.y+n.y*o,z);
      b.quad(k(A,0,W/2),e,n.clone().multiplyScalar(-T),dk,[4]);b.quad(k(A,-T,-W/2),e,n.clone().multiplyScalar(T),dk,[4]);b.quad(k(A,0,-W/2),e,V(0,0,W),dk,[4]);b.quad(k(A,-T,W/2),e,V(0,0,-W),dk,[4]);
      for(const z of[1,-1])for(const[o,cl,st]of[[-.10,[1,.82,.58],5.5],[-T+.06,[1,.34,.06],4.5]]){const w=n.clone().multiplyScalar(-.09);if(z>0)b.quad(k(A,o,W/2+.012),e,w,cl,[5,st]);else b.quad(k(A,o,-W/2-.012).add(w),e,w.clone().negate(),cl,[5,st])}
      if(i%5===2)lamp(V((a[0]+c[0])/2*.8,(a[1]+c[1])/2*.82,0).applyMatrix4(Mx),WARM,15,24,0,1,.12)}
    const w=7.0,h=1.3,y=4.62;for(const z of[1,-1])b.box(0,y-.1,z*.66,w+.24,h+.2,.10,[.03,.03,.035],[4]);for(const z of[1,-1])b.quad(V(-z*w/2,y,z*.72),V(z*w,0,0),V(0,h,0),[.05,.05,.05],[7,2.9],0,SG.finish);b.M.identity();
    for(const z of[-3.2,3.2])lamp(at(s+z,0,4.6),[1,.92,.8],13,18,0,1,.10);
    for(const sd of[-1,1]){for(let k=-9;k<6;k++){const q=SG.board,f=(k+9)%3/3;b.M.copy(facing(s+k*4.1+2,sd*5.5));const u0=lerp(q[0],q[2],f),u1=u0+(q[2]-q[0])/3;b.box(0,0,-.06,4.0,.95,.08,[.05,.05,.06],[4]);b.quad(V(-1.98,.1,0),V(3.96,0,0),V(0,.8,0),[.05,.05,.05],[7,.42],0,[u0,q[1],u1,q[3]]);b.M.identity()}
      for(const o of[-34,-22,-10,12]){b.M.copy(facing(s+o,sd*6.4));b.cyl(0,0,0,.05,5.4,[.2,.2,.2],[4],6);b.quad(V(.05,3.3,0),V(1.0,0,0),V(0,2.0,0),[.75,.30,.06],[0],.6);b.quad(V(1.05,3.3,-.01),V(-1.0,0,0),V(0,2.0,0),[.75,.30,.06],[0],.6);b.M.identity();lamp(at(s+o,sd*5.9,.5),WARM,7,10,.55,.7,.25)}}
    for(let k=0;k<3;k++)mast(b,M.dam1+36+k*30,-6,6.8,34);rail(b,M.dam1+20,R.n-2,6.9);
    // timing cabin
    b.M.copy(facing(s-5,-10.5));b.box(0,0,0,6,2.9,2.8,[.30,.31,.33],[1,601,6,2.9],1);b.box(0,2.9,.3,6.6,.16,3.6,[.08,.08,.09],[4]);b.M.identity();lamp(at(s-5,-8.2,2.5),WARM,12,16,.7)}
  // verge both sides
  {const b=B('verge');const seg=(a,z,l,rr)=>{if(l)b.sweep(a,z,2.5,[[-9.6,-.95],[-7.4,-.18],[-6,-.09],[-4,-.02]],[.1,.1,.1],s=>[13,.4]);if(rr)b.sweep(a,z,2.5,[[4,-.02],[6,-.09],[7.4,-.18],[9.6,-.95]],[.1,.1,.1],s=>[13,.4])};
    seg(M.villageEnd,M.gas-24,1,0);seg(M.gas+24,M.gas+36,1,0);seg(M.gas+36,M.tun0+2,1,1);seg(M.tun1-2,M.dam0-18,1,1);seg(M.dam1+16,R.n,1,1)}
  lampGrid();
  const group=new THREE.Group();let tris=0;const all=new GB();for(const k in chunks)all.take(chunks[k]);for(const m of all.build(mats.stat)){m.name='static';m.renderOrder=1;tris+=m.geometry.index.count/3;group.add(m)}
  for(const m of wetMesh(mats.wet)){m.name='wet';m.renderOrder=0;group.add(m)}
  return{group,tris}}

function wetMesh(mat){const p=[],n=[],b=[],u=[],k=[],ix=[],o=[0,0,0],P=V(0,0,0);
  const strip=(s0,s1,ds,lats,hf,kind,skyf)=>{const N=Math.max(1,Math.round((s1-s0)/ds)),L=lats.length,b0=p.length/3;for(let i=0;i<=N;i++){const s=lerp(s0,s1,i/N);const sl=-(roadY(Math.min(R.n,s+1))-roadY(Math.max(0,s-1)))/2,T=tan(s);const nl=Math.hypot(sl,1);for(let j=0;j<L;j++){at(s,lats[j],hf(lats[j]),P);const nx=T.x*sl/nl,ny=1/nl,nz=T.z*sl/nl;p.push(P.x,P.y,P.z);n.push(nx,ny,nz);bakeE(P.x,P.y,P.z,nx,ny,nz,o);b.push(...o);u.push(lats[j],s);k.push(kind,skyf(s))}}for(let i=0;i<N;i++)for(let j=0;j<L-1;j++){const a=b0+i*L+j;ix.push(a,a+L+1,a+L,a,a+1,a+L+1)}};
  const sk=s=>s>M.tun0&&s<M.tun1?Math.exp(-Math.min(s-M.tun0,M.tun1-s)/7):1;const lat=[-4,-3,-2,-1,0,1,2,3,4];
  strip(0,M.dam0-19,1.5,lat,x=>.0,0,sk);strip(M.dam0-19,M.dam1+17,1.5,[-5.35,-4.6,-3,-1.5,0,1.5,3,4.6,5.35],x=>0,3,sk);strip(M.dam1+17,R.n,1.5,lat,x=>0,0,sk);
  for(const sd of[1,-1]){const l=[3.98,4.0,4.02,5,6,7.6];const a=sd>0?l:l.map(x=>-x).reverse();strip(0,M.villageEnd+3,1.5,a,x=>Math.abs(x)<3.99?0:.13,1,sk)}
  strip(M.gas-62,M.gas+36,1.5,[4,5,6.5,8,9.4],x=>.004,0.2,sk);
  strip(M.gas-24,M.gas+24,2,[-31,-28,-25,-22,-19,-16,-13,-10,-7,-3.99],x=>.015,2,sk);
  strip(M.arch-22,M.arch+16,2,[4,5,6.8],x=>.0,1,sk);strip(M.arch-22,M.arch+16,2,[-14,-12,-10,-8,-6,-5,-4],x=>.0,1,sk);
  const g=new THREE.BufferGeometry();const A=(q,a,s)=>g.setAttribute(q,new THREE.BufferAttribute(new Float32Array(a),s));A('position',p,3);A('normal',n,3);A('aBake',b,3);A('aUv',u,2);A('aKind',k,2);g.setIndex(new THREE.BufferAttribute(new Uint32Array(ix),1));return tiles(g,mat,96)}

export function buildTerrain(mat){const ax=(c0,c1,d,far)=>{const a=[];for(let v=c0;v<=c1;v+=d)a.push(v);let s=d,v=a[a.length-1];while(v<c1+far){s*=1.13;v+=s;a.push(v)}s=d;v=c0;const l=[];while(v>c0-far){s*=1.13;v-=s;l.push(v)}return l.reverse().concat(a)};
  const X=ax(-330,650,3.6,1500),Z=ax(-300,440,3.6,1100),nx=X.length,nz=Z.length,p=new Float32Array(nx*nz*3),h=new Float32Array(nx*nz);
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const k=j*nx+i;h[k]=height(X[i],Z[j]);p[k*3]=X[i];p[k*3+1]=h[k];p[k*3+2]=Z[j]}
  const n=new Float32Array(nx*nz*3),b=new Float32Array(nx*nz*3),o=[0,0,0];for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const k=j*nx+i,i0=Math.max(0,i-1),i1=Math.min(nx-1,i+1),j0=Math.max(0,j-1),j1=Math.min(nz-1,j+1);let a=-(h[j*nx+i1]-h[j*nx+i0])/(X[i1]-X[i0]),c=-(h[j1*nx+i]-h[j0*nx+i])/(Z[j1]-Z[j0]);const l=Math.hypot(a,1,c);n[k*3]=a/l;n[k*3+1]=1/l;n[k*3+2]=c/l;bakeE(X[i],h[k],Z[j],a/l,1/l,c/l,o,.2);b[k*3]=o[0];b[k*3+1]=o[1];b[k*3+2]=o[2]}
  const ix=new Uint32Array((nx-1)*(nz-1)*6);let q=0;for(let j=0;j<nz-1;j++)for(let i=0;i<nx-1;i++){const a=j*nx+i;ix[q++]=a;ix[q++]=a+nx;ix[q++]=a+1;ix[q++]=a+1;ix[q++]=a+nx;ix[q++]=a+nx+1}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('normal',new THREE.BufferAttribute(n,3));g.setAttribute('aBake',new THREE.BufferAttribute(b,3));g.setIndex(new THREE.BufferAttribute(ix,1));const mesh=tiles(g,mat,120);for(const m of mesh){m.name='terrain';m.renderOrder=4}
  const look=(x,z)=>{const f=(A,v)=>{let a=0,b=A.length-1;while(b-a>1){const c=(a+b)>>1;if(A[c]>v)b=c;else a=c}return a};const i=f(X,x),j=f(Z,z),u=clamp((x-X[i])/(X[i+1]-X[i])),w=clamp((z-Z[j])/(Z[j+1]-Z[j]));return lerp(lerp(h[j*nx+i],h[j*nx+i+1],u),lerp(h[(j+1)*nx+i],h[(j+1)*nx+i+1],u),w)};
  return{mesh,look}}

// ---------- planting ----------
function firGeo(){const p=[],n=[],u=[],ix=[];const cone=(y0,r,y1,seg,off,r1=.02)=>{const b=p.length/3;for(let i=0;i<=seg;i++){const a=i/seg*6.28318+off,c=Math.cos(a),s=Math.sin(a);p.push(c*r,y0+(i%2?.012:-.012),s*r,c*r1,y1,s*r1);n.push(c*.75,.55,s*.75,c*.3,.95,s*.3);u.push(i/seg,0,i/seg,1)}for(let i=0;i<seg;i++){const a=b+i*2;ix.push(a,a+1,a+2,a+2,a+1,a+3)}};
  const T=9;for(let k=0;k<T;k++){const t=k/(T-1);cone(.10+t*.74,.215*(1-t*.86),.10+t*.74+.17-.045*t,10,k*1.7,.02*(1-t*.6))}cone(.885,.034,1.02,6,.4,.001);
  const b=p.length/3;for(let i=0;i<=5;i++){const a=i/5*6.283,c=Math.cos(a),s=Math.sin(a);p.push(c*.014,-.05,s*.014,c*.004,.7,s*.004);n.push(c,0,s,c,0,s);u.push(.045,.99,.045,.9)}for(let i=0;i<5;i++){const a=b+i*2;ix.push(a,a+1,a+2,a+2,a+1,a+3)}
  return{p,n,u,ix}}
function cross(w,h,k=2){const p=[],n=[],u=[],ix=[];for(let i=0;i<k;i++){const a=i/k*Math.PI,c=Math.cos(a)*w/2,s=Math.sin(a)*w/2,b=p.length/3;p.push(-c,0,-s,c,0,s,c,h,s,-c,h,-s);const nx=-Math.sin(a)*.4,nz=Math.cos(a)*.4;n.push(nx-c/w,.6,nz-s/w,nx+c/w,.6,nz+s/w,nx+c/w,.9,nz+s/w,nx-c/w,.9,nz-s/w);u.push(0,0,1,0,1,1,0,1);ix.push(b,b+1,b+2,b,b+2,b+3)}return{p,n,u,ix}}
function inst(geo,list,mat,cell,name){const out=[];const cells=new Map();for(const t of list){const k=Math.floor(t[0]/cell)+','+Math.floor(t[2]/cell);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(t)}
  for(const l of cells.values()){const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(geo.p),3));g.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(geo.n),3));g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(geo.u),2));g.setIndex(geo.ix);
    const A=new Float32Array(l.length*4),J=new Float32Array(l.length*4),Bk=new Float32Array(l.length*3),o=[0,0,0],bb=new THREE.Box3();l.forEach((t,i)=>{A.set([t[0],t[1],t[2],t[3]],i*4);J.set([t[4],t[5],t[6],0],i*4);const hh=name==='grass'?.4:t[3]*.35;bakeE(t[0],t[1]+hh,t[2],0,1,0,o,1);const q=.8;Bk.set([o[0]*q,o[1]*q,o[2]*q],i*3);bb.expandByPoint(V(t[0],t[1],t[2]));bb.expandByPoint(V(t[0],t[1]+(name==='grass'?1:t[3]),t[2]))});
    g.setAttribute('aI',new THREE.InstancedBufferAttribute(A,4));g.setAttribute('aJ',new THREE.InstancedBufferAttribute(J,4));g.setAttribute('aIB',new THREE.InstancedBufferAttribute(Bk,3));g.instanceCount=l.length;g.boundingSphere=bb.getBoundingSphere(new THREE.Sphere());g.boundingSphere.radius+=5;const m=new THREE.Mesh(g,mat);m.name=name;m.matrixAutoUpdate=false;out.push(m)}return out}
export function buildPlants(mats,look){const r=rng(808),near=[],far=[],grass=[];
  const blocked=(x,z,n)=>{if(n){const s=n.s,L=n.lat,d=n.d;if(s<M.villageEnd+10&&d<82)return d<24||r()<.75;if(s>M.gas-30&&s<M.gas+34&&L<0&&d<36)return true;if(d<8.2)return true;if(L>0&&s>M.gas-10&&s<M.lake1-30&&d<70)return r()<.93;if(s>M.lake0+60&&s<M.lake0+230&&L>0)return true;if(s>M.dam0-16&&s<M.dam1+14&&d<30)return true;if(s>M.dam1+4&&L<0&&d<30&&r()<.5)return true;if(s>M.dam1+4&&L>0&&d<70)return true}return false};
  const add=(x,z,dens)=>{const n=nearest(x,z,82);if(blocked(x,z,n))return;const y=look(x,z);if(y<1.6||(x<-235&&y<UP+1.5))return;if(x<-180&&x>-420&&z<-160&&z>-275)return; // open terrace
    const den=vnoise(x*.018+40,z*.018)*.75+vnoise(x*.06,z*.06)*.25;if(den<dens)return;const h=(9+r()*11)*(1-ss(90,190,y)*.35);const t=[x,y-.35,z,h,r()*6.28,.85+r()*.35,r()];const isNear=n&&n.d<44&&!(n.s>M.tun0+14&&n.s<M.tun1-14);(isNear?near:far).push(t)};
  for(let z=185;z<440;z+=6.2)for(let x=-215;x<0;x+=6.2)add(x+(r()-.5)*5.4,z+(r()-.5)*5.4,.20);
  for(let z=-330;z<470;z+=11)for(let x=-560;x<700;x+=11){if(x>-218&&x<3&&z>182&&z<443)continue;add(x+(r()-.5)*10,z+(r()-.5)*10,.36)}
  for(let z=-620;z<760;z+=26)for(let x=-1000;x<1000;x+=26){if(x>-560&&x<700&&z>-330&&z<470)continue;const xx=x+(r()-.5)*24,zz=z+(r()-.5)*24;const y=look(xx,zz);if(y<2||(xx<-235&&y<UP+2))continue;far.push([xx,y-.5,zz,16+r()*12,r()*6,1.5,r()])}
  const gs=(a,b,l,h,st)=>{for(let s=a;s<b;s+=st){const side=r()<.5?-1:1,d=side*(l+Math.pow(r(),1.6)*(h-l));const p=at(s,d),y=Math.max(look(p.x,p.z),roadY(s)-(Math.abs(d)<7.4?.05+(Math.abs(d)-4)*.04:.5));grass.push([p.x,y-.06,p.z,1,r()*3.14,.8+r()*.8,r()])}};
  gs(M.gas+38,M.lake0+80,4.7,11,.16);gs(M.lake0+214,M.lake1+30,4.7,11,.16);gs(M.lake1+30,M.tun0-6,4.5,10.5,.13);gs(M.dam1+22,R.n,7.2,14,.2);
  const g=new THREE.Group();const F=firGeo(),C=cross(.52,1,2),K=cross(1.15,.62,2);
  for(const m of inst(F,near,mats.fir,72,'fir')){m.renderOrder=2;g.add(m)};for(const m of inst(C,far,mats.far,150,'far')){m.renderOrder=3;g.add(m)};for(const m of inst(K,grass,mats.grass,64,'grass')){m.renderOrder=2;g.add(m)};
  return{group:g,n:[near.length,far.length,grass.length]}}
