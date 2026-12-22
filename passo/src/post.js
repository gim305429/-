import * as THREE from 'three';
import {COMMON} from './glsl.js';
export const FS_V=`varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
export const VOL_F=COMMON+/*glsl*/`
varying vec2 vUv; uniform sampler2D tD; uniform mat4 uIVP; uniform vec4 uVL[12]; uniform vec3 uVC[12]; uniform vec4 uMist; uniform vec2 uVR; uniform float uVG; // amount, base y, height, seed
float hSh1(vec3 P){ vec4 q=uHM*vec4(P,1.); if(q.w<=.2)return 0.; vec3 p=q.xyz/q.w*.5+.5; if(p.x<0.||p.x>1.||p.y<0.||p.y>1.||p.z>1.)return 1.; float an=ign(gl_FragCoord.xy+P.xz)*6.2832; return step(p.z-.0011/max(q.w*.12,.35),textureLod(uHS,p.xy+vec2(cos(an),sin(an))*.8/uHSz,0.).r); }
void main(){ float z=texture2D(tD,vUv).r; vec4 h=uIVP*vec4(vUv*2.-1.,z*2.-1.,1.); vec3 P=h.xyz/h.w; vec3 ro=cameraPosition,rd=P-ro; float L=length(rd); rd/=L; float T=min(L,uVR.x>0.?uVR.y:130.);
  vec3 acc=vec3(0.); float tr=1.; const int N=16; float dth=ign(gl_FragCoord.xy); vec3 amb=fogCol(rd)*1.35+uAmbU*.5; float prev=0.;
  for(int i=0;i<N;i++){ float f=(float(i)+dth)/float(N); float t=uVR.x>0.?mix(min(uVR.x,T),min(T,uVR.y),f):T*f*f; if(i==0)prev=uVR.x>0.?min(uVR.x,T):0.; float dt=max(t-prev,0.); prev=t; vec3 p=ro+rd*t;
    float hh=max(p.y-uMist.y,0.); vec2 q=p.xz*.018+vec2(uT*.006,-uT*.004); float n=nz(q).r*.6+nz(q*3.1+p.y*.03).g*.4; float bank=smoothstep(.44,.72,n);
    float d=uMist.x*(.0035+.030*bank*exp(-hh/uMist.z)+.0045*exp(-hh/(uMist.z*3.)));
    vec3 li=amb*.55; vec3 a=p-uHP0; float ca=dot(normalize(a),-rd); float ph=.34+1.15*pow(sat(ca*.5+.5),6.); 
    if(uHI>0.){ float fa=dot(a,uHF); if(fa>.0&&fa*fa>.09*dot(a,a)){ vec3 bb=p-uHP1; float e=beam(a)*sat((40.-a.y*inversesqrt(dot(a,a)))/41.)/(dot(a,a)+3.)+beam(bb)*sat((40.-bb.y*inversesqrt(dot(bb,bb)))/41.)/(dot(bb,bb)+3.); if(e>1e-6)li+=vec3(1.,.955,.88)*e*uHI*hSh1(p)*ph*uVG; } }
    vec3 tv=p-uTP; float td=dot(tv,tv); li+=vec3(1.,.045,.018)*uTI*.32/(td+.8)*smoothstep(-.3,.4,dot(normalize(tv),uTF));
    float a_=1.-exp(-d*dt); acc+=tr*a_*li; tr*=1.-a_; }
  for(int i=0;i<12;i++){ if(uVC[i].x+uVC[i].z<1e-5)break; vec3 c=uVL[i].xyz-ro; float b=dot(c,rd),h2=max(dot(c,c)-b*b,.02),hh=sqrt(h2); float I=(atan((T-b)/hh)+atan(b/hh))/hh; float hgt=exp(-max(uVL[i].y-uMist.y,0.)/18.); acc+=uVC[i]*I*.0012*uMist.x*(.4+.6*hgt); }
  acc=clamp(acc,vec3(0.),vec3(60.)); if(!(acc.r+acc.g+acc.b<1e4))acc=vec3(0.); gl_FragColor=vec4(acc,clamp(1.-tr,0.,1.)); }`;
const LIN=`float lin(float z){return .15*3200./(3200.-z*(3200.-.15));}`;
// scene + fog, keeps the car flag in alpha
export const MIX_F=/*glsl*/`precision highp float; varying vec2 vUv; uniform sampler2D tC,tD,tV; uniform vec2 uRes; ${LIN}
void main(){ vec4 c=texture2D(tC,vUv); float zc=lin(texture2D(tD,vUv).r); vec2 t=2./uRes; vec4 v=texture2D(tV,vUv)*(4./.03); float vw=4./.03;
  for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.)*t; float zz=lin(texture2D(tD,vUv+o).r); float k=2.5/(.03+abs(zz-zc)/zc); v+=texture2D(tV,vUv+o)*k; vw+=k; } v/=vw;
  gl_FragColor=vec4(min(c.rgb*(1.-v.a)+v.rgb,vec3(60.)),c.a<.5?-zc:zc); }`;
// temporal anti-aliasing: jittered frames are lined up by true motion and averaged
export const TAA_F=/*glsl*/`precision highp float; varying vec2 vUv; uniform sampler2D tC,tH; uniform mat4 uIVP,uCVP,uPVP,uCar; uniform vec3 uEye; uniform vec2 uRes; uniform float uA,uStill;
vec3 tm(vec3 c){return c/(1.+max(c.r,max(c.g,c.b)));} vec3 itm(vec3 c){return c/max(1.-max(c.r,max(c.g,c.b)),.004);}
vec3 hist(vec2 uv){ vec2 p=uv*uRes,c=floor(p-.5)+.5,f=p-c; vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2; vec2 a=(c-1.)/uRes,b=(c+w2/w12)/uRes,d=(c+2.)/uRes;
  vec3 r=texture2D(tH,vec2(b.x,a.y)).rgb*w12.x*w0.y+texture2D(tH,vec2(a.x,b.y)).rgb*w0.x*w12.y+texture2D(tH,b).rgb*w12.x*w12.y+texture2D(tH,vec2(d.x,b.y)).rgb*w3.x*w12.y+texture2D(tH,vec2(b.x,d.y)).rgb*w12.x*w3.y;
  float w=w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y; return max(r/w,vec3(0.)); }
void main(){ vec2 t=1./uRes; vec4 c0=texture2D(tC,vUv); vec3 m1=vec3(0.),m2=vec3(0.),mn=vec3(9.),mx=vec3(-9.); float zb=1e9; vec2 uo=vUv; float car=c0.a;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 u=vUv+vec2(float(x),float(y))*t; vec4 s=texture2D(tC,u); vec3 q=tm(s.rgb); m1+=q; m2+=q*q; mn=min(mn,q); mx=max(mx,q); float z=abs(s.a); if(z<zb){zb=z;uo=u;car=s.a;} }
  m1/=9.; vec3 sd=sqrt(max(m2/9.-m1*m1,0.)); vec3 cur=tm(c0.rgb); if(uA>.999){gl_FragColor=c0;return;}
  vec4 h=uIVP*vec4(uo*2.-1.,1.,1.); vec3 P=uEye+(h.xyz/h.w-uEye)*(zb/3200.); vec4 a=uCVP*vec4(P,1.); vec3 Q=car<0.?(uCar*vec4(P,1.)).xyz:P; vec4 b=uPVP*vec4(Q,1.); vec2 ve=(a.xy/a.w-b.xy/b.w)*.5; vec2 hu=vUv-ve;
  if(hu.x<0.||hu.y<0.||hu.x>1.||hu.y>1.){gl_FragColor=c0;return;}
  vec3 H=tm(hist(hu)); if(uStill<.5){ vec3 lo=max(mn,m1-sd*1.25),hi=min(mx,m1+sd*1.25); vec3 ce=.5*(lo+hi),ex=.5*(hi-lo)+1e-4,d=(H-ce)/ex; float k=max(abs(d.x),max(abs(d.y),abs(d.z))); if(k>1.)H=ce+(H-ce)/k; }
  float al=uA; if(uStill<.5)al=mix(al,.22,clamp(length(ve*uRes)*.012,0.,1.)); gl_FragColor=vec4(itm(mix(H,cur,al)),c0.a); }`;
// motion blur, run twice: the second pass fills the gaps of the first, so no dither is needed
export const MB_F=/*glsl*/`precision highp float; varying vec2 vUv; uniform sampler2D tC; uniform mat4 uIVP,uCVP,uPVP,uCar; uniform vec3 uEye; uniform vec2 uRes; uniform float uShut;
void main(){ vec4 c0=texture2D(tC,vUv); float zc=abs(c0.a); vec4 h=uIVP*vec4(vUv*2.-1.,1.,1.); vec3 P=uEye+(h.xyz/h.w-uEye)*(zc/3200.); vec4 a=uCVP*vec4(P,1.); if(c0.a<0.)P=(uCar*vec4(P,1.)).xyz; vec4 q=uPVP*vec4(P,1.); vec2 ve=(a.xy/a.w-q.xy/q.w)*.5*uShut; float l=length(ve); ve*=min(1.,.040/max(l,1e-5));
  vec3 col=c0.rgb; float w=1.; if(length(ve*uRes)>.6){ for(int i=-5;i<=5;i++){ if(i==0)continue; vec4 s=texture2D(tC,vUv+ve*float(i)/11.); float k=c0.a<0.?(s.a<0.?1.:.15):(s.a<0.?0.:mix(1.,.35,step(s.a*1.6,zc))); col+=min(s.rgb,vec3(24.))*k; w+=k; } }
  gl_FragColor=vec4(col/w,c0.a); }`;
// native-size output: bicubic reconstruction, gentle sharpening, one-step dither against banding
export const OUT_F=/*glsl*/`precision highp float; varying vec2 vUv; uniform sampler2D tC; uniform vec2 uIn,uOut; uniform float uSh,uFr;
vec3 cub(vec2 uv){ vec2 p=uv*uIn,c=floor(p-.5)+.5,f=p-c; vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2; vec2 a=(c-1.)/uIn,b=(c+w2/w12)/uIn,d=(c+2.)/uIn;
  vec3 r=texture2D(tC,vec2(b.x,a.y)).rgb*w12.x*w0.y+texture2D(tC,vec2(a.x,b.y)).rgb*w0.x*w12.y+texture2D(tC,b).rgb*w12.x*w12.y+texture2D(tC,vec2(d.x,b.y)).rgb*w3.x*w12.y+texture2D(tC,vec2(b.x,d.y)).rgb*w12.x*w3.y; float w=w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y; return r/w; }
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){ vec3 c=cub(vUv); vec2 t=1./uIn; vec3 n=texture2D(tC,vUv+vec2(0.,t.y)).rgb,s=texture2D(tC,vUv-vec2(0.,t.y)).rgb,e=texture2D(tC,vUv+vec2(t.x,0.)).rgb,w=texture2D(tC,vUv-vec2(t.x,0.)).rgb; vec3 mn=min(c,min(min(n,s),min(e,w))),mx=max(c,max(max(n,s),max(e,w))); vec3 am=sqrt(clamp(min(mn,1.-mx)/max(mx,1e-3),0.,1.)); vec3 k=-am*uSh; c=clamp((c+(n+s+e+w)*k)/(1.+4.*k),mn,mx);
  float g=h(gl_FragCoord.xy)+h(gl_FragCoord.xy+37.7)-1.; gl_FragColor=vec4(c+g/255.,1.); }`;
export const DOWN_F=/*glsl*/`precision highp float; varying vec2 vUv; uniform sampler2D tC; uniform vec2 uPx; uniform float uFirst;
vec3 s(vec2 o){vec3 c=texture2D(tC,vUv+o*uPx).rgb; if(uFirst>.5){c=min(c,vec3(40.));float l=max(c.r,max(c.g,c.b));c*=smoothstep(.55,2.2,l)/(1.+l*.06);}return c;}
void main(){ vec3 a=s(vec2(-2.,2.)),b=s(vec2(0.,2.)),c=s(vec2(2.,2.)),d=s(vec2(-2.,0.)),e=s(vec2(0.)),f=s(vec2(2.,0.)),g=s(vec2(-2.,-2.)),h=s(vec2(0.,-2.)),i=s(vec2(2.,-2.)),j=s(vec2(-1.,1.)),k=s(vec2(1.,1.)),l=s(vec2(-1.,-1.)),m=s(vec2(1.,-1.));
  gl_FragColor=vec4(e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125,1.); }`;
export const UP_F=/*glsl*/`precision highp float; varying vec2 vUv; uniform sampler2D tC,tB; uniform vec2 uPx; uniform float uK;
void main(){ vec3 c=vec3(0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ float w=(x==0?2.:1.)*(y==0?2.:1.); c+=texture2D(tC,vUv+vec2(float(x),float(y))*uPx).rgb*w; } gl_FragColor=vec4(texture2D(tB,vUv).rgb+c/16.*uK,1.); }`;
export const FIN_F=/*glsl*/`precision highp float; varying vec2 vUv; uniform sampler2D tC,tB,tS; uniform float uExpo,uFade,uTm,uAsp; uniform vec2 uRes;
vec3 aces(vec3 v){ v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081; v=a/b; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){ vec2 d=vUv-.5; float r2=dot(d*vec2(uAsp/1.78,1.),d*vec2(uAsp/1.78,1.)); vec2 ca=d*r2*.0045; vec3 c=vec3(texture2D(tC,vUv+ca).r,texture2D(tC,vUv).g,texture2D(tC,vUv-ca).b);
  vec3 b=texture2D(tB,vUv).rgb; vec3 st=texture2D(tS,vUv).rgb;
  c=c+b*.060+st*vec3(.85,.62,.50)*.050; c*=uExpo*(1.-r2*.62); c=aces(c*1.55); 
  c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.07); c=pow(max(c,0.),vec3(1./2.2)); gl_FragColor=vec4(c*uFade,1.); }`;
export const SPRAY_V=/*glsl*/`attribute vec4 aP; attribute vec4 aC; varying vec2 vQ; varying vec4 vC; void main(){ vec4 v=viewMatrix*vec4(aP.xyz,1.); v.xy+=position.xy*aP.w; vQ=position.xy; vC=aC; gl_Position=projectionMatrix*v; }`;
export const SPRAY_F=/*glsl*/`precision highp float; varying vec2 vQ; varying vec4 vC; uniform sampler2D uNoise; void main(){ float r=length(vQ); if(r>1.)discard; float n=texture2D(uNoise,vQ*.13+vC.xy*3.7+vC.a*9.).r; float a=vC.a*pow(1.-r,1.4)*smoothstep(.2,.75,n+.35*(1.-r)); gl_FragColor=vec4(vC.rgb*a,a); }`;

export const STR_F=/*glsl*/`precision highp float; varying vec2 vUv; uniform sampler2D tC; uniform float uAsp; void main(){ vec3 st=vec3(0.); for(int i=-12;i<=12;i++){ float f=float(i)/12.; st+=texture2D(tC,vUv+vec2(f*.30*(1.78/uAsp),0.)).rgb*exp(-f*f*5.); } gl_FragColor=vec4(st/11.,1.); }`;
