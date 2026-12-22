import * as THREE from 'three';
import {pchip,clamp,lerp,ss} from './route.js';
import {COMMON,LAMPU} from './glsl.js';
const V3=(x,y,z)=>new THREE.Vector3(x,y,z);
// local frame : +Z forward, +Y up, +X left
export const WF=1.33,WR=-1.34,RF=.345,RR=.362,TF=.835,TR=.825;
const k=(...a)=>pchip(a);
const F={
 wm:k([-2.27,.80],[-2.18,.90],[-1.95,.965],[-1.34,1.015],[-.85,.985],[-.3,.935],[.25,.925],[.7,.945],[1.33,.985],[1.75,.955],[2.02,.915],[2.18,.82],[2.29,.64]),
 yb:k([-2.27,.40],[-2.1,.33],[-1.75,.19],[-1.34,.135],[-.8,.115],[1.3,.115],[1.8,.125],[2.1,.15],[2.24,.20],[2.29,.27]),
 yl:k([-2.27,.50],[-1.9,.42],[-1.34,.37],[-.3,.33],[.8,.33],[1.33,.35],[1.8,.32],[2.1,.27],[2.29,.30]),
 yu:k([-2.27,.70],[-1.9,.68],[-1.34,.67],[-.6,.63],[.2,.58],[.8,.57],[1.33,.55],[1.8,.44],[2.1,.345],[2.29,.335]),
 ys:k([-2.27,.845],[-2.05,.875],[-1.7,.90],[-1.34,.905],[-.9,.865],[-.4,.80],[.1,.757],[.6,.752],[1.0,.788],[1.33,.796],[1.66,.722],[2.0,.555],[2.2,.425],[2.29,.37]),
 ws:k([-2.27,.70],[-2.05,.80],[-1.34,.855],[-.85,.86],[-.3,.85],[.3,.845],[.8,.835],[1.33,.83],[1.7,.80],[2.0,.72],[2.2,.60],[2.29,.46]),
 yg:k([-2.27,.862],[-2.05,.885],[-1.7,.885],[-1.34,.885],[-.8,.87],[-.3,.822],[.2,.785],[.7,.752],[1.0,.712],[1.33,.655],[1.7,.565],[2.0,.455],[2.2,.385],[2.29,.352]),
 wg:k([-2.27,.50],[-1.7,.60],[-1.2,.66],[-.6,.715],[0,.745],[.5,.735],[.9,.68],[1.15,.60],[1.5,.52],[2.0,.42],[2.29,.24]),
 yr:k([-2.27,.868],[-2.05,.895],[-1.75,.915],[-1.34,.965],[-.9,1.045],[-.45,1.115],[-.1,1.138],[.15,1.128],[.45,1.055],[.75,.925],[1.0,.80],[1.18,.722],[1.45,.638],[1.75,.553],[2.02,.448],[2.2,.383],[2.29,.35]),
 wr:k([-2.27,.30],[-1.7,.36],[-1.1,.44],[-.5,.515],[0,.535],[.4,.515],[.8,.46],[1.15,.40],[1.6,.34],[2.29,.14]),
 re:k([-2.27,0],[-1.6,.012],[-.9,.035],[-.2,.05],[.4,.045],[.9,.018],[1.3,.006],[2.29,0])};
function section(z){const wm=F.wm(z),yb=F.yb(z),yl=F.yl(z),yu=F.yu(z),ys=F.ys(z),ws=F.ws(z),yg=F.yg(z),wg=Math.min(F.wg(z),ws-.03),yr=F.yr(z),wr=Math.min(F.wr(z),wg-.05),re=F.re(z);
  return[[wm-.075,yb],[wm-.012,yl],[wm,yu],[ws,ys],[wg,yg],[wr,yr-re],[wr*.52,yr-re*.22],[0,yr]]}
function cr(a,b,c,d,t){const t2=t*t,t3=t2*t;return .5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3)}
function sect(z,m){const p=section(z),o=[];const n=p.length;for(let i=0;i<=m;i++){const v=i/m*(n-1),j=Math.min(n-2,v|0),t=v-j;const g=i=>i<0?[2*p[0][0]-p[1][0],2*p[0][1]-p[1][1]]:i>=n?[-p[2*(n-1)-i][0],p[2*(n-1)-i][1]]:p[i];const a=g(j-1),b=g(j),c=g(j+1),d=g(j+2);
    // blend spline with chord a little for tauter panels
    const x=lerp(cr(a[0],b[0],c[0],d[0],t),lerp(b[0],c[0],t),.18),y=lerp(cr(a[1],b[1],c[1],d[1],t),lerp(b[1],c[1],t),.18);o.push([x,y,v])}return o}
class PB{constructor(){this.p=[];this.n=[];this.a=[];this.i=[]}
  v(x,y,z,nx,ny,nz,id,v=0,w=0){this.p.push(x,y,z);this.n.push(nx,ny,nz);this.a.push(id,v,w);return this.p.length/3-1}
  geo(g,m,id,v=0){g=g.index?g:g;const P=g.attributes.position,N=g.attributes.normal,q=V3(0,0,0),b0=this.p.length/3,nm=new THREE.Matrix3().getNormalMatrix(m);for(let i=0;i<P.count;i++){q.fromBufferAttribute(P,i).applyMatrix4(m);const x=q.x,y=q.y,z=q.z;q.fromBufferAttribute(N,i).applyMatrix3(nm).normalize();this.v(x,y,z,q.x,q.y,q.z,id,v)}if(g.index)for(let i=0;i<g.index.count;i++)this.i.push(b0+g.index.getX(i));else for(let i=0;i<P.count;i++)this.i.push(b0+i)}
  box(x,y,z,w,h,d,id,rx=0,ry=0,rz=0,v=0){this.geo(new THREE.BoxGeometry(w,h,d),new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz)).setPosition(x,y,z),id,v)}
  build(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(this.p),3));g.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(this.n),3));g.setAttribute('aA',new THREE.BufferAttribute(new Float32Array(this.a),3));g.setIndex(this.i);return g}}
function bodyGeo(){const NZ=230,M=77,pb=new PB();const P=[];
  for(let j=0;j<=NZ;j++){let t=j/NZ;t=lerp(t,.5-.5*Math.cos(t*Math.PI),.45);const z=lerp(-2.27,2.29,t),s=sect(z,M),row=[];
    for(let i=0;i<=2*M;i++){const h=i<=M?s[i]:s[2*M-i],sg=i<=M?1:-1;let x=h[0]*sg,y=h[1],zz=z;const ax=Math.abs(x),v=h[2];
      zz-=.25*ax*ax*ss(1.35,2.29,z);zz+=.13*ax*ax*ss(-1.7,-2.27,z);
      // side scoop behind the door
      if(v>1.0&&v<3.2){const q=ss(-1.02,-.94,z)*(1-ss(-.86,-.30,z))*ss(1.05,1.6,v)*(1-ss(2.6,3.15,v));x-=sg*.105*q}
      // bonnet channels
      if(v>3.6&&z>1.0){const q=ss(1.15,1.45,z)*(1-ss(1.75,2.05,z))*ss(3.9,4.8,v)*(1-ss(5.6,6.6,v));y-=.030*q}
      row.push([x,y,zz,v])}P.push(row)}
  const W=2*M+1;for(const row of P)for(const q of row)pb.v(q[0],q[1],q[2],0,1,0,0,q[3],0);
  for(let j=0;j<NZ;j++)for(let i=0;i<2*M;i++){const a=j*W+i;pb.i.push(a,a+W,a+W+1,a,a+W+1,a+1)}
  const g=pb.build();g.computeVertexNormals();return g}
export function buildCar(){
  const body=bodyGeo();const pb=new PB();const I=new THREE.Matrix4();
  // rear and nose caps
  for(const[z,s]of[[-2.27,-1],[2.29,1]]){const o=sect(z,40),pts=[];for(const q of o)pts.push([q[0],q[1]]);for(let i=o.length-2;i>=0;i--)pts.push([-o[i][0],o[i][1]]);const yb=o[0][1];for(let i=0;i<pts.length-1;i++){const n0=pb.p.length/3;const dz=x=>z+(s<0?.13*x*x-.02*0:-.25*x*x);const f=s<0?.05:0;const A=pts[i],B=pts[i+1];pb.v(A[0],A[1],dz(A[0]),0,0,s,9);pb.v(B[0],B[1],dz(B[0]),0,0,s,9);pb.v(B[0],yb,dz(B[0])+f,0,-.1,s,9);pb.v(A[0],yb,dz(A[0])+f,0,-.1,s,9);pb.i.push(n0,n0+1,n0+2,n0,n0+2,n0+3)}}
  // floor
  pb.box(0,.16,0,1.7,.05,4.2,1);
  // splitter, skirts, diffuser
  {const n0=pb.p.length/3,N=24;for(let k=0;k<2;k++)for(let i=0;i<=N;i++){const x=lerp(-.915,.915,i/N),zf=2.335-.25*x*x-.34*Math.pow(Math.abs(x),6);for(const z of[zf,1.72])pb.v(x,k?.125:.098,z,0,k?1:-1,0,1)}const W=2*(N+1);for(let i=0;i<N;i++){const a=n0+i*2;pb.i.push(a,a+1,a+3,a,a+3,a+2,a+W,a+W+1,a+W+3,a+W,a+W+3,a+W+2,a,a+2,a+W+2,a,a+W+2,a+W)}}
  for(const s of[-1,1]){pb.box(s*.90,.125,0,.14,.03,1.9,1,0,s*.01,0);pb.box(s*.955,.19,-.55,.02,.13,.7,1);pb.box(s*.90,.30,2.0-.22,.012,.16,.30,1,0,s*.35,0)}
  pb.box(0,.235,-2.02,1.5,.02,.62,1,.30);for(const x of[-.6,-.36,-.12,.12,.36,.6])pb.box(x,.235,-2.08,.014,.19,.56,1,.12);
  // wing
  {const n0=pb.p.length/3,N=20,sec=[];for(let i=0;i<=14;i++){const a=i/14*Math.PI*2,c=.5+.5*Math.cos(a);const th=.040*Math.sin(a)*(1-.55*(1-c))*1.0;sec.push([(c-.5)*.25,th*.7+.035*Math.sin(c*Math.PI)*-1])}
    for(let j=0;j<=N;j++){const x=lerp(-.80,.80,j/N);for(let i=0;i<=14;i++){const q=sec[i],a=i/14*Math.PI*2;pb.v(x,1.065+q[1]-.02*x*x+q[0]*-.13,-2.10+q[0]-.05*Math.abs(x),0,Math.sin(a),Math.cos(a)*.6,1)}}for(let j=0;j<N;j++)for(let i=0;i<14;i++){const a=n0+j*15+i;pb.i.push(a,a+1,a+16,a,a+16,a+15)}
    for(const s of[-1,1]){pb.box(s*.805,1.035,-2.15,.012,.12,.28,1,-.1);pb.box(s*.46,.965,-2.05,.014,.19,.12,1,-.35)}}
  // mirrors
  for(const s of[-1,1]){pb.box(s*.93,.865,.62,.22,.018,.05,1,0,s*.35,s*.25);const g=new THREE.SphereGeometry(1,14,10);pb.geo(g,new THREE.Matrix4().makeScale(.088,.044,.060).setPosition(s*1.035,.895,.60),0,9.)}
  // exhausts
  for(const s of[-1,1]){const g=new THREE.CylinderGeometry(.066,.060,.20,20,1,true);const m=new THREE.Matrix4().makeRotationX(Math.PI/2).setPosition(s*.135,.575,-2.30);pb.geo(g,m,7);pb.geo(new THREE.CircleGeometry(.058,18),new THREE.Matrix4().makeRotationY(Math.PI).setPosition(s*.135,.575,-2.27),10)}
  const parts=pb.build();
  // wheel
  const wheel=(R,w)=>{const q=new PB();const pr=[[R*.70,-w/2+.012],[R*.93,-w/2],[R*.985,-w/2+.02],[R,-w/2+.05],[R,w/2-.05],[R*.985,w/2-.02],[R*.93,w/2],[R*.70,w/2-.012]].map(p=>new THREE.Vector2(p[0],p[1]));
      const lz=new THREE.LatheGeometry(pr,44);const rot=new THREE.Matrix4().makeRotationZ(-Math.PI/2);q.geo(lz,rot,2);
      const rim=[[R*.72,w/2-.008],[R*.70,w/2-.0],[R*.665,w/2-.02],[R*.64,w/2-.07],[R*.62,-w/2+.03]].map(p=>new THREE.Vector2(p[0],p[1]));q.geo(new THREE.LatheGeometry(rim,44),rot,3,1);
      q.geo(new THREE.CylinderGeometry(R*.52,R*.52,.02,36),new THREE.Matrix4().makeRotationZ(Math.PI/2).setPosition(w/2-.15,0,0),4);
      return q.build()};
  const spokes=(R,w)=>{const q=new PB();const NS=10;for(let i=0;i<NS;i++){const a0=i/NS*6.28318;for(const sg of[-1,1]){const r0=.05,r1=R*.69,a1=a0+sg*.17;const p0=[Math.sin(a0+sg*.10)*r0,Math.cos(a0+sg*.10)*r0],p1=[Math.sin(a1)*r1,Math.cos(a1)*r1];const dx=p1[0]-p0[0],dy=p1[1]-p0[1],l=Math.hypot(dx,dy);const px=-dy/l*.0125,py=dx/l*.0125;const x0=w/2-.075,x1=w/2-.012,b=q.p.length/3;
        const c=[[x0+.0,p0[0]-px*1.5,p0[1]-py*1.5],[x0,p0[0]+px*1.5,p0[1]+py*1.5],[x1,p1[0]+px,p1[1]+py],[x1,p1[0]-px,p1[1]-py]];c.forEach(e=>q.v(e[0],e[2],e[1],1,0,0,3,0));q.i.push(b,b+1,b+2,b,b+2,b+3);
        for(const g of[0,1]){const e=g?[1,2]:[0,3],bb=q.p.length/3,ns=g?1:-1;for(const t of e){q.v(c[t][0],c[t][2],c[t][1],.2,py*80*ns,px*80*ns,3,1);q.v(c[t][0]-.05,c[t][2],c[t][1],.2,py*80*ns,px*80*ns,3,1)}q.i.push(bb,bb+1,bb+3,bb,bb+3,bb+2)}}}
      q.geo(new THREE.CylinderGeometry(.052,.058,.05,18),new THREE.Matrix4().makeRotationZ(-Math.PI/2).setPosition(w/2-.06,0,0),3);return q.build()};
  const blur=(R,w)=>{const q=new PB();const g=new THREE.RingGeometry(.001,R*.70,40,4);q.geo(g,new THREE.Matrix4().makeRotationY(Math.PI/2).setPosition(w/2-.03,0,0),8);return q.build()};
  return{body,parts,wheel,spokes,blur}}
export const CAR_V=/*glsl*/`attribute vec3 aA; varying vec3 vP,vN,vL,vA,vLN; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=mat3(modelMatrix)*normal; vL=position; vLN=normal; vA=aA; gl_Position=projectionMatrix*viewMatrix*w; }`;
export const CAR_F=COMMON+LAMPU+/*glsl*/`
uniform vec3 uPaint; uniform float uStreet; uniform float uTunC; uniform float uBrake,uHead,uSkyV,uTree,uSpin,uRoadS,uExpG; uniform vec3 uGnd; uniform mat3 uC2W; uniform vec3 uCarP; uniform float uIsWheel;
varying vec3 vP,vN,vL,vA,vLN;
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,e=b-a;return length(q-e*clamp(dot(q,e)/dot(e,e),0.,1.));}
vec3 env(vec3 P,vec3 R,float rough){
  float hz=.05+.16*uTree+.10*uTree*(nz(vec2(atan(R.z,R.x)*1.4,uRoadS*.012)).r-.5)*2.; vec3 c=sky(R)*uSkyV*smoothstep(hz-.03-rough*.4,hz+.03+rough*.4,R.y);
  if(uStreet>.01){ float sd=dot(R,uHR),fw=dot(R,uHF); float t=7.2/max(abs(sd),.05); vec3 q0=P-uCarP; float al=uRoadS+dot(q0,uHF)+fw*t,hy=q0.y+R.y*t; float bay=al*.36+step(0.,sd)*17.3; float k=h11(floor(bay)); float wx=smoothstep(.04,.04+rough*.3+.02,.42-abs(fract(bay)-.5)); float fade=exp(-t*.030);
    float shop=smoothstep(.4,.7,hy)*smoothstep(2.95,2.6,hy)*wx*step(.30,k); float up=smoothstep(.0,.1,.72-abs(mod(hy-3.6,2.95)-1.5))*step(3.6,hy)*step(hy,9.5)*smoothstep(.02,.1,.20-abs(fract(bay)-.5))*step(.55,h21(vec2(floor(bay),floor(hy*.34))));
    float wall=step(0.,hy)*smoothstep(10.,8.,hy); c=mix(c,vec3(.050,.036,.026)*1.3,wall*fade*.9*uStreet); c+=vec3(1.05,.66,.34)*(shop*.95+up*.55)*fade*uStreet; }
  c+=uGnd*smoothstep(.10,-.25,R.y);
  float K0=mix(1500.,55.,rough);
  for(int i=0;i<10;i++){ if(uLC[i].x+uLC[i].z<1e-5)break; vec3 L=uLP[i].xyz-P; float d2=dot(L,L),d=sqrt(d2); float K=min(K0,1.2*d2/(.06+uLP[i].w)); float a=1.-dot(R,L)/d; c+=uLC[i]*exp(-a*K)*mix(1.5,.045,rough)*(6./(6.+d*.35)); }
  if(uTunC>.01){ vec3 r=vec3(dot(R,uHF),R.y,dot(R,uHR)); vec3 q0=P-uCarP; float al=uRoadS+dot(q0,uHF); vec2 p=vec2(dot(q0,uHR),q0.y);
    for(int k=0;k<2;k++){ vec2 q=vec2(k==0?-3.:3.,5.5)-p,dr=vec2(r.z,r.y); float L=dot(dr,dr)+1e-4,t=dot(q,dr)/L; if(t>0.){ float ds=length(q-dr*t),a=al+r.x*t; float on=smoothstep(1.9,1.2,abs(mod(a,7.)-3.5)); float w=.17+.03*t+rough*2.2; c+=vec3(1.,.82,.56)*(on*17.+.6)*exp(-ds*ds/(w*w))*(.17/w)*uTunC; } }
    { float tx=(sign(r.z)*5.2-p.x)/(abs(r.z)<.03?.03*sign(r.z+1e-5):r.z); float hh=p.y+r.y*tx; vec3 tw=mix(vec3(.60,.50,.33),vec3(.05,.24,.24),smoothstep(1.3,1.36,hh)*smoothstep(2.,1.94,hh)); c+=tw*smoothstep(4.5,4.1,hh)*smoothstep(-.1,.25,hh)*.62*exp(-abs(tx)*.012)*uTunC; }
    c+=vec3(.40,.33,.22)*.6*(.18+.42*smoothstep(-.1,.45,R.y)*smoothstep(1.,.75,R.y))*uTunC; }
  return c;}
vec3 lampsD(vec3 P,vec3 N){vec3 e=vec3(0.);for(int i=0;i<10;i++){if(uLC[i].x+uLC[i].z<1e-5)break;vec3 L=uLP[i].xyz-P;float d2=dot(L,L);e+=uLC[i]*sat((dot(N,L)*inversesqrt(d2)+.05)/1.05)/(d2+1.4)*9.;}return e*mix(1.,.55,uTunC);}
void main(){
  vec3 N=normalize(vN),V=normalize(cameraPosition-vP); if(dot(N,V)<0.)N=-N; int id=int(vA.x+.5); float v=vA.y; vec3 L=vL; float ax=abs(L.x);
  if(id==0||id==9){ vec2 a=vec2(L.z-${WF.toFixed(3)},L.y-${RF.toFixed(3)}),b=vec2(L.z-(${WR.toFixed(3)}),L.y-${RR.toFixed(3)}); if((length(a)<${(RF+.030).toFixed(3)}||length(b)<${(RR+.034).toFixed(3)})&&ax>.60&&v<3.04)discard; }
  vec3 base=uPaint,em=vec3(0.); float coat=1.25,metal=.80,rough=.34,cr=.0; float ao=smoothstep(.05,.45,L.y)*.6+.4;
  if(uIsWheel>.5)ao=.75;
  if(id==0){
    float black=0.,glass=0.;
    // canopy
    float zf=1.10-.42*ax*ax/.5, zb=-.72; float side=smoothstep(4.16,4.19,v); glass=side*step(L.z,zf)*step(zb+.25*(v-5.),L.z)*step(v,8.);
    float pil=min(abs(L.z-(-.42+(v-4.)*-.10)),1.); if(v<5.02&&pil<.018)glass=0.; 
    float apil=abs(v-(5.0+.55*smoothstep(.95,.35,L.z)*0.)); if(glass>.5&&apil<.035&&L.z<.98){glass=0.;black=1.;}
    // engine cover louvres
    if(v>5.15&&v<8.&&L.z<zb+.02&&L.z>-1.86){ float l=fract((L.z+.02*ax)*8.5); black=max(black,smoothstep(.10,.18,l)*smoothstep(.96,.88,l)*step(ax,.40)); if(ax<.018)black=0.; }
    // carbon lower body, scoop
    float sill=smoothstep(.255,.250,L.y-.10*smoothstep(-.2,-1.0,L.z)*step(-1.05,L.z)); if(v<8.)black=max(black,sill);
    float sc=smoothstep(1.35,1.5,v)*smoothstep(2.95,2.8,v)*step(L.z,-.60-.10*(v-2.)*(v-2.))*step(-.985,L.z); black=max(black,sc);
    // panel gaps
    float pw=max(.0032,length(fwidth(L))*.75),pa=min(1.,.0045/pw); float g=1.; float dl=abs(L.z-(.74-.16*(L.y-.35))); if(v<4.1&&v>.9)g=min(g,smoothstep(pw*.6,pw*1.6,dl)); float dr=abs(L.z-(-.47+.10*(L.y-.35))); if(v<4.1&&v>.9)g=min(g,smoothstep(pw*.6,pw*1.6,dr)); if(L.z>-.47&&L.z<.74&&v<2.)g=min(g,smoothstep(pw*.6,pw*1.6,abs(L.y-.285)));
    float hl=abs(ax-(.60-.12*smoothstep(1.1,2.1,L.z))); if(L.z>1.12&&L.z<1.98&&v>3.)g=min(g,smoothstep(pw*.5,pw*1.4,hl)); if(ax<.55&&v>3.)g=min(g,smoothstep(pw*.5,pw*1.4,abs(L.z-1.98+.25*ax*ax)));
    if(L.z<-.80&&v>3.05&&L.z>-1.95)g=min(g,smoothstep(pw*.5,pw*1.4,abs(ax-.70)));
    g=mix(1.,g,sqrt(pa)); base*=mix(.05,1.,g); coat*=mix(.2,1.,g);
    // nose intakes
    if(L.z>1.55&&L.y<.36&&v<8.){ float q=smoothstep(.0,.012,.052-abs(L.y-.235-.05*ax))*step(.34,ax)*step(ax,.76)*step(1.95,L.z); black=max(black,q); }
    // lamps
    vec2 tp=vec2(ax,L.z); if(L.z>1.3&&v>1.8&&v<8.){ float d1=seg(tp,vec2(.50,1.985),vec2(.80,1.56)),d2=seg(tp,vec2(.80,1.56),vec2(.845,1.70)); float hous=smoothstep(.070,.062,seg(tp,vec2(.54,1.955),vec2(.795,1.62))); if(hous>.0){base=mix(base,vec3(.010),hous);metal*=1.-hous;}
      float drl=smoothstep(.013,.006,min(seg(tp,vec2(.505,1.995),vec2(.815,1.56)),seg(tp,vec2(.815,1.56),vec2(.855,1.70)))); em+=vec3(1.,.96,.90)*drl*(3.5+uHead*7.)*step(.01,uHead+.3); 
      for(int i=0;i<3;i++){ vec2 c=mix(vec2(.585,1.865),vec2(.755,1.655),float(i)*.5); float r=length((tp-c)*vec2(1.,.8)); em+=vec3(1.,.95,.86)*uHead*smoothstep(.026,.012,r)*26.; base=mix(base,vec3(.3),smoothstep(.034,.028,r)*smoothstep(.022,.027,r)*(1.-uHead)); } }
    // rear lamps wrapping the tail
    if(L.z<-1.72&&v<8.){ float y0=.735; float t=smoothstep(.011,.006,abs(L.y-y0+.02*0.)) * step(L.z,-1.86); em+=vec3(1.,.028,.010)*t*(3.2+9.*uBrake); black=max(black,smoothstep(.034,.030,abs(L.y-y0))*step(L.z,-1.82)); }
    // sparkle
    vec3 fl=floor(L*420.); float sp=h21(fl.xy+fl.z*7.3); N=normalize(N+(vec3(sp,h21(fl.yz),h21(fl.zx))-.5)*.05*(1.-glass)*(1.-black)*smoothstep(9.,2.,length(cameraPosition-vP)));
    if(glass>.5){base=vec3(.004,.005,.006);metal=0.;rough=.02;coat=1.35;}
    else if(black>.01){ float w=step(.5,fract((L.x+L.y)*38.))*.5+step(.5,fract((L.z+L.y)*38.))*.5; base=mix(base,vec3(.012)*(.7+.6*w),black);metal*=1.-black;coat=mix(coat,.45,black);rough=mix(rough,.5,black);
      if(sc>.5||(black>.9&&v>5.1&&L.z<zb))coat*=.35; }
  } else if(id==9){ // end caps
    metal=0.;coat=.3;rough=.6;
    if(L.z<0.){ float mesh=step(.35,fract((L.x+L.y)*22.))*step(.35,fract((L.x-L.y)*22.)); base=vec3(.020)*(1.-.8*mesh); if(L.y>.775){base=uPaint;metal=.75;coat=1.;} float t=smoothstep(.013,.007,abs(L.y-.735)); em+=vec3(1.,.028,.010)*t*(3.2+9.*uBrake); if(abs(L.y-.735)<.034)base=vec3(.008);
      if(L.y<.44)base=vec3(.008); float pl=step(abs(L.x),.26)*step(abs(L.y-.655),.055)*0.; base=mix(base,vec3(.5),pl); if(ax<.012&&abs(L.y-.40)<.05)em+=vec3(1.,.03,.01)*(1.+8.*uBrake); }
    else { base=vec3(.010); if(L.y>.325){base=uPaint;metal=.75;coat=1.;} }
  } else if(id==1){ float w=step(.5,fract((L.x+L.y)*38.))*.5+step(.5,fract((L.z+L.y)*38.))*.5; base=vec3(.014)*(.7+.6*w);metal=0.;coat=N.y>.8?.07:.30;rough=.5;
  } else if(id==2){ base=vec3(.011);metal=0.;coat=.10;rough=.9; 
  } else if(id==3){ base=v>.5?vec3(.035,.036,.04):vec3(.23,.215,.19);metal=.9;coat=.35;rough=.45;
  } else if(id==4){ base=vec3(.22,.215,.21);metal=.8;rough=.6;coat=0.;ao=.5; float an=atan(L.y,L.z); em+=vec3(1.,.16,.02)*uBrake*.16*smoothstep(.09,.13,length(L.yz));
  } else if(id==7){ base=vec3(.34,.27,.22);metal=1.;rough=.35;coat=.2; em+=vec3(.9,.25,.06)*.10;
  } else if(id==10){ base=vec3(0.);metal=0.;coat=0.; em=vec3(1.,.30,.06)*.35*uExpG;
  } else if(id==8){ float r=length(L.yz); float a=.42+.25*smoothstep(.10,.22,r); if(h21(gl_FragCoord.xy)>a*0.+.0&&uSpin<.5)discard; if(r<.055)base=vec3(.05);else base=mix(vec3(.07),vec3(.21,.20,.18),.5+.5*sin(r*70.)*.3);metal=.6;rough=.7;coat=.1; }
  vec3 R=reflect(-V,N); float ndv=sat(dot(N,V)); float F=(.060+.94*pow(1.-ndv,4.5))*coat; F=min(F,1.);
  vec3 E=hemi(N)*uSkyV+vec3(.74,.86,1.)*uFL.w*.012*(N.y*.6+.4)+lampsD(vP,N)+uGnd*sat(.45-N.y*.55)*1.6+vec3(.38,.31,.20)*uTunC*.75; vec3 col=base*E*ao*mix(1.,.40,metal);
  if(metal>.01)col+=base*env(vP,normalize(mix(R,N,.25)),rough)*metal*1.15*ao;
  if(F>.002)col+=env(vP,R,.03)*F*mix(.35,1.,ao);
  col+=em;
  gl_FragColor=vec4(mix(col,fogCol(-V),fogAmt(cameraPosition,vP)),0.);
}`;
