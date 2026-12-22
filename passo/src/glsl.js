export const COMMON=/*glsl*/`
precision highp float; precision highp sampler2D;
uniform float uFr,uHSz; uniform vec4 uFL; uniform float uT,uDusk,uGlow,uTun,uWet,uStars;
uniform vec3 uSun,uAmbU,uAmbD; uniform vec4 uFog; uniform sampler2D uNoise;
uniform mat4 uHM; uniform sampler2D uHS; uniform vec3 uHP0,uHP1,uHF,uHR,uHU; uniform float uHI,uHB;
uniform vec3 uTP,uTF,uTR; uniform float uTI;
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ign(vec2 p){p+=5.588238*mod(uFr,64.);return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float sq(float x){return x*x;}
float sat(float x){return clamp(x,0.,1.);}
vec4 nz(vec2 p){return texture2D(uNoise,p);}
vec3 sky(vec3 d){
  float e=max(d.y,0.); vec2 a=normalize(d.xz+vec2(1e-5)); float s=dot(a,uSun.xz),w=clamp(.5+.5*s,0.,1.);
  vec3 zen=mix(vec3(.0035,.0065,.017),vec3(.017,.045,.125),uDusk);
  vec3 hor=mix(vec3(.009,.016,.034),vec3(.055,.118,.235),uDusk);
  vec3 c=mix(hor,zen,1.-exp(-e*3.4));
  float g=pow(w,3.2);
  c+=(vec3(1.15,.36,.055)*exp(-e*17.)+vec3(.50,.200,.075)*exp(-e*7.5)*.55+vec3(.050,.062,.072)*exp(-e*2.8)*.4)*g*uGlow;
  c+=vec3(1.5,.62,.16)*exp(-e*26.)*pow(w,18.)*uGlow;
  return c;}
vec3 fogCol(vec3 d){ vec3 s=sky(normalize(vec3(d.x,max(d.y,0.)*.5+.055,d.z)))*.40; return mix(s,vec3(.30,.235,.15)*.5,uTun);}
float fogAmt(vec3 ro,vec3 P){ vec3 v=P-ro; float L=length(v),t=clamp(v.y*uFog.y,-12.,40.);
  float a=uFog.x*exp(-uFog.y*max(ro.y-uFog.z,-2.)); float f=abs(t)<1e-3?1.:(1.-exp(-t))/t; return 1.-exp(-a*L*f);}
vec3 fogIt(vec3 c,vec3 P){ vec3 v=P-cameraPosition; return mix(c,fogCol(normalize(v)),fogAmt(cameraPosition,P)); }
float unpackD(vec4 c){return c.r;}
float hShadow(vec3 P){ vec4 q=uHM*vec4(P,1.); if(q.w<=.2)return 0.; vec3 p=q.xyz/q.w*.5+.5; if(p.x<0.||p.x>1.||p.y<0.||p.y>1.||p.z>1.)return 1.;
  float b=.0011/max(q.w*.12,.35),s=0.; float an=ign(gl_FragCoord.xy)*6.2832; vec2 cs=vec2(cos(an),sin(an))*1.15/uHSz; mat2 t=mat2(cs.x,cs.y,-cs.y,cs.x);
  s+=step(p.z-b,texture2D(uHS,p.xy+t*vec2(-.6,-.4)).r);s+=step(p.z-b,texture2D(uHS,p.xy+t*vec2(.6,-.6)).r);
  s+=step(p.z-b,texture2D(uHS,p.xy+t*vec2(-.4,.7)).r);s+=step(p.z-b,texture2D(uHS,p.xy+t*vec2(.7,.5)).r); return s*.25;}
float beam(vec3 v){ float f=dot(v,uHF); if(f<.05)return 0.; float x=dot(v,uHR)/f,y=dot(v,uHU)/f;
  float cut=smoothstep(.035,-.02,y-abs(x)*.02);
  float low=(1.6*exp(-x*x*9.-(y+.045)*(y+.045)*150.)+.62*exp(-x*x*2.0-(y+.10)*(y+.10)*34.)+.16*exp(-x*x*.9)*smoothstep(-1.2,-.1,y))*cut;
  float hi=1.9*exp(-x*x*14.-y*y*50.)+.75*exp(-x*x*2.2-(y-.03)*(y-.03)*7.)+.20*exp(-x*x*.7-y*y*1.6);
  return (low+hi*uHB)*smoothstep(.05,.5,f/length(v));}
// irradiance x direction from the two lamps
vec3 gP=vec3(1e9),gA,gB; float gEa=0.,gEb=0.,gS=-1.;
void headInit(vec3 P){ gP=P; gS=-1.; gEa=gEb=0.; if(uHI<=0.)return; vec3 a=P-uHP0,b=P-uHP1; float da=dot(a,a),db=dot(b,b); if(dot(a,uHF)<-.2||da>30000.)return; gA=-a*inversesqrt(da); gB=-b*inversesqrt(db); gEa=beam(a)/(da+3.); gEb=beam(b)/(db+3.); }
vec3 headE(vec3 P,vec3 N,float wrap){ if(P!=gP)headInit(P); if(gEa+gEb<1e-6)return vec3(0.);
  float e=gEa*sat((dot(N,gA)+wrap)/(1.+wrap))+gEb*sat((dot(N,gB)+wrap)/(1.+wrap));
  if(e<1e-6)return vec3(0.); if(gS<0.)gS=hShadow(P); return vec3(1.,.955,.88)*e*uHI*gS; }
vec3 tailE(vec3 P,vec3 N,float wrap){ vec3 v=uTP-P; float d=dot(v,v); vec3 l=v*inversesqrt(d); return vec3(1.,.045,.018)*uTI*sat((dot(N,l)+wrap)/(1.+wrap))*smoothstep(-.35,.5,dot(-l,uTF))/(d+1.2);}
// soft fill that travels with the car (game only)
vec3 fillE(vec3 P){ if(uFL.w<=0.)return vec3(0.); vec3 v=uFL.xyz-P; float d=dot(v,v); return vec3(.74,.86,1.)*uFL.w/(d+9.)*smoothstep(900.,60.,d); }
vec3 hemi(vec3 N){ vec3 w=uSun; float g=pow(sat(dot(N,w)*.5+.5),2.); return mix(uAmbD,uAmbU,N.y*.5+.5)+vec3(.34,.115,.05)*g*uGlow*.30; }
`;
const lampU=/*glsl*/`uniform vec4 uLP[10]; uniform vec3 uLC[10];`;
export const LAMPU=lampU;

// ---------------- static world ----------------
export const STATIC_V=/*glsl*/`
attribute vec3 aCol,aBake; attribute vec2 aUv; attribute vec4 aMat;
varying vec3 vP,vN,vC,vB; varying vec2 vUv; varying vec4 vM;
void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; vN=mat3(modelMatrix)*normal; vC=aCol; vB=aBake; vUv=aUv; vM=aMat; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
export const STATIC_F=COMMON+/*glsl*/`
uniform sampler2D uSigns;
varying vec3 vP,vN,vC,vB; varying vec2 vUv; varying vec4 vM;
vec3 roomLight(float r){ return r<.55?vec3(1.,.56,.22):r<.8?vec3(1.,.70,.38):r<.92?vec3(.95,.86,.70):vec3(.45,.62,1.); }
void main(){
  vec3 N=normalize(vN); vec3 V=normalize(cameraPosition-vP); if(dot(N,V)<0.)N=-N; int id=int(vM.x+.5);
  vec3 alb=vC,em=vec3(0.); float spec=.0,gl=24.,skyv=1.; vec2 u=vUv; vec4 n=nz(u*.11),n2=nz(u*.47);
  float retro=0.;
  if(id==1){ // plaster facade with windows : aMat = 1, seed, W, H
    float sd=vM.y,W=vM.z,Hh=vM.w; sd=floor(sd+.5); float front=step(.25,fract(sd*.5));
    alb*=.72+.5*n.r; alb*=mix(.62,1.,smoothstep(0.,1.1+n.g*.6,u.y)); alb*=1.-.25*smoothstep(.55,.8,nz(vec2(u.x*.23,u.y*.02)).b)*smoothstep(Hh*.2,Hh,u.y);
    float cols=max(1.,floor(W/2.7)),cw=W/cols,c=floor(u.x/cw),x=(fract(u.x/cw)-.5)*cw,fl,y,fh=2.95,g0=3.5;
    if(u.y<g0){fl=0.;y=u.y;}else{fl=1.+floor((u.y-g0)/fh);y=mod(u.y-g0,fh);}
    float r=h21(vec2(c+sd*7.31,fl*3.7+sd)); bool top=g0+fl*fh>Hh+.25;
    bool shop=fl<.5&&front>.5&&h11(sd*1.7)>.38;
    vec2 hs=vec2(.52,.76); float cy=1.55; if(shop){hs=vec2(cw*.5-.18,1.12);cy=1.62;} else if(fl<.5){ if(mod(c+sd,3.)<.5){hs=vec2(.55,1.12);cy=1.12;} }
    vec2 q=vec2(x,y-cy); vec2 a=abs(q)-hs;
    if(!top&&W>2.6){
      if(max(a.x,a.y)<0.){ // glazing
        vec2 g=vec2(q.x/hs.x,q.y/hs.y); bool door=!shop&&fl<.5&&mod(c+sd,3.)<.5;
        float mull=min(abs(q.x),min(-a.x,-a.y)); if(shop)mull=min(min(abs(abs(q.x)-hs.x*.42),-a.x),min(-a.y,abs(q.y-hs.y*.62)));
        else mull=min(mull,abs(q.y-hs.y*.28));
        float fr=smoothstep(.035,.05,mull);
        float rs=shop?h11(sd*2.3):r; bool lit=shop?true:r>.50; vec3 rl=roomLight(fract(rs*17.3)); 
        vec3 in_; if(door){in_=vec3(.05,.032,.02)*(.5+n2.r);lit=false;fr=mix(.6,1.,step(.12,-a.x));}
        else if(lit){ // look into the room behind the pane
          vec3 Tn=normalize(cross(vec3(0.,1.,0.),N)); vec3 rd=vec3(dot(-V,Tn),-V.y,max(dot(V,N),.02)); float dp=shop?3.4:2.6; vec3 ro=vec3(x,y,0.);
          if(shop)ro.x=u.x; vec3 lo=vec3(shop?0.:-cw*.5,.05,0.),hi=vec3(shop?W:cw*.5,shop?3.25:2.75,dp); vec3 tt=(mix(lo,hi,step(0.,rd))-ro)/(rd+sign(rd)*1e-4+step(abs(rd),vec3(0.))*1e-4); float tm=min(tt.x,min(tt.y,tt.z)); vec3 h=ro+rd*tm;
          vec3 wl=mix(vec3(.62,.50,.36),vec3(.50,.42,.36),fract(r*9.)); vec3 lp=vec3(shop?(floor(h.x/2.2)+.5)*2.2:(fract(r*5.)-.5)*cw*.5,shop?2.9:2.1,dp*.55); float at_=1./(.35+dot(h-lp,h-lp)*.55);
          vec3 sf=wl; if(tm==tt.z){ // back wall
             if(shop){ vec2 g=vec2((h.x+9.)*2.9,(h.y)*2.2); vec2 gi=floor(g),gf=fract(g); float k=h21(gi+sd); vec3 pc=.5+.5*cos(6.28*(k*1.7+vec3(.0,.18,.42))); float bx=step(.10,gf.x)*step(gf.x,.55+.35*h11(k*37.))*step(gf.y,.40+.45*h11(k*71.))*step(h.y,2.5); pc=mix(vec3(dot(pc,vec3(.33))),pc,.45); sf=mix(vec3(.16,.10,.06),pc*vec3(.62,.44,.28),bx); sf*=step(.07,gf.y)*.7+.3; }
             else { vec2 pq=abs(vec2(h.x-(fract(r*13.)-.5)*.9,h.y-1.65)); float fr2=step(max(pq.x-.28,pq.y-.36),0.); sf=mix(wl,vec3(.12,.10,.08),fr2); sf=mix(sf,vec3(.10,.055,.03),step(h.y,.95)*step(abs(h.x+.4),.55)); } }
          else if(tm==tt.y)sf=rd.y>0.?vec3(.75,.68,.58):vec3(.20,.12,.07);
          else if(shop)sf=vec3(.30,.22,.15);
          in_=rl*sf*at_*(shop?5.2:2.1); vec3 lv=lp-ro; float lb=dot(lv,rd)/max(dot(rd,rd),1e-3); vec3 lw=lv-rd*lb; float b2=clamp(dot(lw,lw),0.,4.); in_+=rl*exp(-b2*60.)*3.0*step(0.,tm-length(lv)*.8); in_=clamp(in_,vec3(0.),vec3(12.));
          if(!shop){ float cur=smoothstep(.50,.72,abs(g.x))*step(fract(r*7.),.75); in_=mix(in_,rl*vec3(.55,.42,.30)*(.55+.25*sin(q.x*75.))*(.5+.6*exp(-sq(g.y-.2)*2.)),cur); if(fract(r*23.)>.72)in_=rl*vec3(.50,.40,.28)*(.55+.12*sin(q.x*60.))*(.7+.4*exp(-dot(g,g)*1.5)); }
          else { float cn=step(y,.86+.16*h21(vec2(floor(u.x*1.9),sd))); in_=mix(in_,vec3(.05,.03,.02)+rl*.09,cn*.8); }
        }
        else in_=vec3(.006,.007,.010);
        float F=.05+.7*pow(1.-sat(dot(N,V)),4.); vec3 rf=sky(reflect(-V,N))*.8; em=in_*fr*.9+rf*F*fr; alb=mix(vec3(.32,.27,.21)*(door?.25:1.),vec3(.0),fr);
        alb*=.5; }
      else if(max(a.x,a.y)<.10){alb=vec3(.42,.39,.34)*(.8+.4*n2.g);}
      else if(!shop&&fl>.5&&a.x>.0&&a.x<.52&&a.y<.03&&h11(sd*3.3)>.3){ // shutters
        vec3 sc=h11(sd*5.1)>.5?vec3(.05,.12,.09):vec3(.13,.055,.035); alb=sc*(.55+.45*step(.35,fract(q.y*13.)));alb*=step(.03,abs(a.x-.26)-.0)*.25+.75; }
      else if(!shop&&a.y<.17&&a.y>.0&&q.y<0.&&a.x<.12)alb=vec3(.38,.36,.33);
    }
    if(shop&&y>2.86&&y<3.4)alb*=.45;
    spec=.03;
  } else if(id==2){ // roof tiles
    float row=u.y*3.3,co=u.x*4.+step(.5,fract(row*.5))*.5; float t=fract(row); alb*=(.5+.6*h21(floor(vec2(co,row))))*(.55+.45*smoothstep(0.,.25,t)); N=normalize(N+vec3(0.,.25,0.)*(t-.5)); spec=.12;gl=18.;
  } else if(id==3){ // cast concrete, dam scale
    float ln=smoothstep(.0,.035,abs(fract(u.y/3.)-.5)*3.*.33); float vj=smoothstep(0.,.05,abs(fract(u.x/12.)-.5)*12.*.2);
    float st=nz(vec2(u.x*.09,u.y*.004)).g*nz(vec2(u.x*.31+.3,u.y*.011)).r; alb*=(.62+.5*n.r)*(.75+.25*vj)*(.80+.20*ln)*mix(1.,.55,smoothstep(.24,.50,st)); alb*=.85+.3*n2.g; spec=.05;
  } else if(id==4){ spec=.55;gl=60.; alb*=.8+.3*n2.r;
  } else if(id==5){ em=alb*vM.y; alb=vec3(0.); float pul=vM.z; if(pul>.5)em*=.72+.28*sin(uT*7.+vP.x*9.); 
  } else if(id==7){ vec4 t=texture2D(uSigns,u); em=t.rgb*t.a*vM.y; alb=mix(vC,t.rgb,t.a)*.6; spec=.05; retro=vM.z*1.; if(vM.z>.5)retro=t.a*dot(t.rgb,vec3(.4))*3.;
  } else if(id==8){ retro=6.; alb*=.5;
  } else if(id==9){ // glazed tunnel lining : u=(s, arc) aMat=(9, sky, lateral, height)
    skyv=vM.y; float lat=vM.z,ht=vM.w; vec2 tl=vec2(.30,.15); vec2 g=u/tl; g.x+=step(.5,fract(g.y*.5))*.5; vec2 f=abs(fract(g)-.5),fw=fwidth(g); float far=sat(max(fw.x,fw.y)*1.4);
    float grout=1.-smoothstep(.5-.045-fw.x,.5-.03,f.x); float gr2=1.-smoothstep(.5-.09-fw.y,.5-.05,f.y); float til=mix(grout*gr2,.86,far); float rnd=mix(h21(floor(g)),.5,far);
    float tiled=1.-smoothstep(4.28,4.32,ht); vec3 tc=mix(vec3(.60,.57,.47),vec3(.72,.70,.62),rnd);
    float band=step(1.35,ht)*step(ht,1.95); tc=mix(tc,vec3(.035,.20,.22)*(.8+.5*rnd),band); tc=mix(tc,vec3(.08,.085,.085),step(ht,.42));
    vec3 cc=vec3(.17,.16,.145)*(.55+.8*n.r)*(.8+.4*n2.g); alb=mix(cc,tc*mix(.25,1.,til),tiled); alb*=.82+.3*n.g; alb*=mix(.6,1.,smoothstep(.0,.9,ht));
    vec2 jit=(vec2(h21(floor(g)+3.),h21(floor(g)+7.))-.5)*.030*(1.-far); N=normalize(N+vec3(jit.x,jit.y,-jit.x));
  } else if(id==10){ // rough stone
    vec2 g=vec2(u.x*1.1,u.y*2.1); g.x+=h11(floor(g.y))*3.; vec2 f=fract(g)-.5; float e=max(abs(f.x)*.95,abs(f.y)); alb*=(.45+.8*h21(floor(g)))*(1.-.75*smoothstep(.38,.5,e))*(.6+.7*n2.r); N=normalize(N+(vec3(n2.g,n2.b,n2.r)-.5)*.5); spec=.10;gl=14.;
  } else if(id==11){ alb*=.6+.5*nz(vec2(u.x*.05,u.y*1.3)).r; alb*=.7+.3*step(.06,fract(u.y*4.)); spec=.06;
  } else if(id==13){ // verge
    float gr=smoothstep(.42,.6,nz(vP.xz*.09).r+vM.y*.25); alb=mix(vec3(.085,.075,.062),vec3(.030,.045,.018),gr)*(.65+.6*nz(vP.xz*.55).g); N=normalize(N+(vec3(nz(vP.xz*.7).r,.5,nz(vP.xz*.7).b)-.5)*.5); spec=.05;gl=12.;
  } else { alb*=.8+.35*n.r; spec=.04; }
  vec3 E=hemi(N)*skyv*(id==9?1.:1.)+vB+headE(vP,N,.0)+tailE(vP,N,.1)*2.;
  vec3 c=alb*E+em;
  if(retro>0.){ vec3 hv=vP-uHP0; float al=pow(sat(dot(normalize(hv),-V)),90.); c+=vC*retro*headE(vP,-normalize(hv),0.)*(.25+3.*al)*(id==7?texture2D(uSigns,u).rgb:vec3(1.)); }
  vec3 Rf=reflect(-V,N); if(spec>0.&&id!=9){ float F=spec*(.25+.75*pow(1.-sat(dot(N,V)),4.)); c+=sky(Rf)*F*skyv*step(0.,Rf.y); vec3 hv=normalize(uHP0-vP); c+=headE(vP,N,.2)*pow(sat(dot(Rf,hv)),gl)*spec*3.; c+=vB*F*.5; }
  if(id==9){ // glaze: light rows + car lamps
    float ht=vM.w; float tiled=1.-smoothstep(4.28,4.32,ht); float ndv=sat(dot(N,V)); float F=(.055+.80*pow(1.-ndv,4.))*tiled;
    vec3 A=vC*2.-1.; A=normalize(vec3(A.x,0.,A.z)); vec3 S=vec3(-A.z,0.,A.x); // axis, right
    vec3 r=vec3(dot(Rf,A),Rf.y,dot(Rf,S)); vec2 p=vec2(vM.z,ht); vec3 acc=vec3(0.);
    for(int k=0;k<2;k++){ vec2 q=vec2(k==0?-3.0:3.0,5.55)-p; vec2 dr=vec2(r.z,r.y); float L=length(dr)+1e-4; float t=dot(q,dr)/(L*L); if(t>0.){ float ds=length(q-dr*t); float al=u.x+r.x*t; float on=smoothstep(2.0,1.2,abs(mod(al,7.)-3.5)); float w=.13+.012*t; acc+=vec3(1.,.80,.52)*(on*7.5+.35)*exp(-ds*ds/(w*w))*(.13/w); } }
    acc+=vec3(.42,.33,.20)*.55*(1.-uDusk*0.); c+=acc*F;
    vec3 hv=normalize(uHP0-vP); c+=headE(vP,N,.3)*pow(sat(dot(Rf,hv)),60.)*.8*tiled; vec3 tv=normalize(uTP-vP); c+=vec3(1.,.05,.02)*uTI*pow(sat(dot(Rf,tv)),40.)*F*.5/(1.+.05*dot(uTP-vP,uTP-vP)); }
  gl_FragColor=vec4(min(max(fogIt(c,vP),vec3(0.)),vec3(60.)),1.);
}`;

// ---------------- wet surfaces ----------------
export const WET_V=/*glsl*/`
attribute vec3 aBake; attribute vec2 aUv; attribute vec2 aKind; uniform mat4 uRM;
varying vec3 vP,vN,vB; varying vec2 vUv,vK; varying vec4 vR;
void main(){ vP=position; vN=normal; vB=aBake; vUv=aUv; vK=aKind; vR=uRM*vec4(position,1.); gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
export const WET_F=COMMON+/*glsl*/`
uniform sampler2D uRefl; uniform float uReflOn,uFin;
varying vec3 vP,vN,vB; varying vec2 vUv,vK; varying vec4 vR;
float line(float x,float c,float w){float f=fwidth(x);return smoothstep(w+f,w,abs(x-c))*min(1.,w*2./max(f,w*2.));}
void main(){
  vec3 V=cameraPosition-vP; float dist=length(V); V/=dist; float kind=vK.x,skyv=vK.y; vec2 u=vUv; vec2 w=vP.xz;
  vec4 a=nz(w*.021),b=nz(w*.13),c=nz(w*.83+.2),d=nz(w*2.7);
  vec3 alb=vec3(.040,.041,.044)*(.6+.75*c.r)*(.75+.5*b.g); float joint=0.;
  float rut=exp(-sq(abs(abs(u.x)-1.05)-.55)*5.)*.10; float edge=smoothstep(2.9,3.9,abs(u.x))*.16;
  float pn=a.r*.62+b.g*.30+c.b*.08+rut+edge;
  if(kind>.5&&kind<1.5){ // paving
    vec2 g=vec2(u.x*2.2,u.y*1.5); g.x+=step(.5,fract(g.y*.5))*.5; vec2 f=abs(fract(g)-.5); float far=sat(max(fwidth(g).x,fwidth(g).y)*1.5); joint=mix(smoothstep(.43,.49,max(f.x,f.y)),.12,far);
    alb=vec3(.105,.098,.088)*(.6+.7*mix(h21(floor(g)),.5,far))*(1.-.6*joint); pn-=.10; pn+=joint*.1;
  } else if(kind>1.5&&kind<2.5){ vec2 f=abs(fract(w/5.)-.5); joint=smoothstep(.494,.499,max(f.x,f.y)); alb=vec3(.16,.158,.15)*(.6+.6*b.r)*(.8+.4*c.r)*(1.-.5*joint); alb*=1.-.35*smoothstep(.55,.75,a.g); pn-=.02; }
  if(kind<.5||kind>2.5){ float wear=.55+.6*c.g*b.r*2.; float ln=line(u.x,3.55,.06)+line(u.x,-3.55,.06);
    float dash=smoothstep(.0,.06,fract(u.y/9.))*smoothstep(.42,.36,fract(u.y/9.)); ln+=line(u.x,0.,.06)*(kind>2.5?1.:dash); alb=mix(alb,vec3(.42,.42,.39)*wear,sat(ln)*.85); }
  if(abs(u.y-uFin)<.9&&abs(u.x)<4.){ vec2 q=floor(vec2(u.x*2.2222+20.,(u.y-uFin+.9)*2.2222)); alb=mix(vec3(.02),vec3(.52),mod(q.x+q.y,2.)); }
  float pud=smoothstep(.565,.635,pn+(uWet-.6)*.30)*step(.02,uWet); float damp=sat(uWet*1.2)*(.55+.45*smoothstep(.40,.60,pn));
  alb*=mix(1.,.55,damp); alb*=mix(1.,.45,pud);
  float rough=mix(mix(.62,.30,damp),.035,pud)+joint*.1; rough=mix(rough,.30,skyv<.5?.7:0.);
  vec2 rip=(vec2(d.r,d.g)-.5)*.9+(vec2(c.g,c.b)-.5)*.6; vec3 N=normalize(vN+vec3(rip.x,0.,rip.y)*rough*.42);
  vec3 Nd=normalize(vN+vec3(rip.x,0.,rip.y)*rough*.10); vec3 E=hemi(Nd)*skyv+vB+headE(vP,Nd,.0)+tailE(vP,Nd,.15)*1.6+fillE(vP); vec3 col=alb*E;
  float ndv=sat(dot(normalize(vN),V)); float F=.03+.97*pow(1.-ndv,5.); F*=mix(mix(.30,.80,damp),1.,pud); F=min(F,.9);
  vec3 R=reflect(-V,normalize(vN)); vec3 rf;
  if(uReflOn>.5&&vR.w>0.){ vec2 uv=vR.xy/vR.w; vec3 s=vec3(0.); float tw=0.; float str=rough*.20*(.35+.65*smoothstep(60.,6.,dist)); vec2 wob=rip*rough*vec2(.05,.09)*smoothstep(90.,4.,dist)+rip*.0025;
    for(int i=0;i<9;i++){ float o=(float(i)-4.+ (ign(gl_FragCoord.xy)-.5))/4.; float wt=exp(-o*o*1.6); vec2 q=uv+wob*(1.+.4*o)+vec2(0.,o*str); s+=min(textureLod(uRefl,clamp(q,.002,.998),rough*4.6).rgb,vec3(14.))*wt; tw+=wt; } rf=s/tw; }
  else rf=sky(vec3(R.x,abs(R.y)*.7+.05,R.z))*skyv;
  col=mix(col,rf,F);
  // oncoming glare on wet film
  vec3 hv=uHP0-vP; float hl=length(hv); hv/=hl; vec3 H=normalize(hv+V); float sp=pow(sat(dot(H,normalize(vec3(rip.x*rough*.5,1.,rip.y*rough*.5)))),mix(60.,900.,pud)); col+=headE(vP,vec3(0.,1.,0.),.4)*sp*mix(.5,2.,pud)*uWet;
  gl_FragColor=vec4(fogIt(col,vP),1.);
}`;

// ---------------- terrain ----------------
export const TERR_V=/*glsl*/`
attribute vec3 aBake; uniform vec4 uPort[2]; varying vec3 vP,vN,vB; varying float vCut; void main(){vP=position;vN=normal;vB=aBake;vCut=min(distance(position,uPort[0].xyz),distance(position,uPort[1].xyz))<44.?1.:0.;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;
export const TERR_F=COMMON+/*glsl*/`
uniform vec4 uPort[2]; uniform vec2 uPortD[2];
varying vec3 vP,vN,vB; varying float vCut;
void main(){
  if(vCut>.5)for(int i=0;i<2;i++){ vec3 r=vP-uPort[i].xyz; float al=dot(r.xz,uPortD[i]),la=abs(r.x*uPortD[i].y-r.z*uPortD[i].x); if(al>-9.&&al<.3&&la<9.1&&r.y>.9&&r.y<10.5)discard; if(al>-3.&&al<26.&&la<5.9&&r.y<7.4&&r.y>-.5)discard; }
  vec3 N=normalize(vN); vec4 a=nz(vP.xz*.013),b=nz(vP.xz*.09),c=nz(vP.xz*.51+vP.y*.13),e=nz(vec2(vP.x+vP.z,vP.y*2.)*.045);
  float slope=1.-N.y; float rock=smoothstep(.22,.42,slope+(b.r-.5)*.25);
  vec3 g=mix(vec3(.018,.026,.012),vec3(.045,.043,.022),a.g)*(.45+1.1*c.r); vec3 rk=vec3(.10,.095,.088)*(.35+.9*e.r)*(.55+.8*c.g);
  vec3 alb=mix(g,rk,rock); N=normalize(N+(vec3(c.r,.5,c.b)-.5)*vec3(.9,0.,.9)+(vec3(e.g,e.r,e.b)-.5)*rock*.9);
  vec3 E=hemi(N)+vB+headE(vP,N,.05)+tailE(vP,N,.1); vec3 col=alb*E; 
  gl_FragColor=vec4(fogIt(col,vP),1.);
}`;

// ---------------- foliage ----------------
export const TREE_V=/*glsl*/`
attribute vec4 aI; attribute vec4 aJ; attribute vec3 aIB; uniform float uTm; uniform float uKind;
varying vec3 vP,vN,vB; varying vec2 vUv; varying float vH,vT;
void main(){ float s=aI.w,cr=cos(aJ.x),sr=sin(aJ.x); vec3 p=position; p.xz*=aJ.y; p.xz=mat2(cr,-sr,sr,cr)*p.xz; p*=s; 
  float sway=sin(uTm*1.1+aI.x*.3+aI.z*.2)*.012*p.y*p.y/max(s*(uKind<1.5?1.:.1),.3); if(uKind>1.5)sway*=.25; p.x+=sway; p.z+=sway*.6;
  vec3 n=normal; n.xz=mat2(cr,-sr,sr,cr)*n.xz; vN=n; vP=aI.xyz+p; vB=aIB; vUv=uv; vH=position.y; vT=aJ.z; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
export const TREE_F=COMMON+/*glsl*/`
uniform sampler2D uMap; uniform float uKind;
varying vec3 vP,vN,vB; varying vec2 vUv; varying float vH,vT;
void main(){ vec4 t=texture2D(uMap,vUv); vec2 dx=fwidth(vUv)*256.; float cut=mix(.42,.18,sat(max(dx.x,dx.y)*.35-.2)); if(t.a<cut)discard;
  vec3 N=normalize(vN); vec3 alb=t.rgb*mix(vec3(.75,.85,.8),vec3(1.15,1.05,.8),vT); alb=mix(vec3(dot(alb,vec3(.33))),alb,uKind>1.5?.60:.72)*(uKind>1.5?.34:1.);
  float ao=uKind<.5?mix(.35,1.,sat(vH*1.1)):1.;
  vec3 E=hemi(N)*ao+vB+headE(vP,N,.75)*1.15+tailE(vP,N,.6);
  gl_FragColor=vec4(fogIt(alb*E,vP),1.); }`;
export const DEPTH_F=/*glsl*/`precision highp float; void main(){gl_FragColor=vec4(1.);}`;
export const TREE_DEPTH_F=/*glsl*/`precision highp float; uniform sampler2D uMap; varying vec2 vUv; void main(){ if(texture2D(uMap,vUv).a<.4)discard; gl_FragColor=vec4(1.);}`;

// ---------------- water ----------------
export const WATER_V=/*glsl*/`uniform mat4 uWM; varying vec3 vP; varying vec4 vR; void main(){vP=(modelMatrix*vec4(position,1.)).xyz; vR=uWM*vec4(vP,1.); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
export const WATER_F=COMMON+/*glsl*/`
uniform sampler2D uWR; uniform float uWOn,uTm; varying vec3 vP; varying vec4 vR;
void main(){ vec3 V=cameraPosition-vP; float d=length(V); V/=d; vec2 p=vP.xz; 
  vec2 n=(nz(p*.045+uTm*vec2(.006,.003)).rg-.5)*.9+(nz(p*.15-uTm*vec2(.011,.016)).gb-.5)*.7+(nz(p*.52+uTm*vec2(.03,-.02)).rb-.5)*.5;
  float calm=.55+.6*nz(p*.004).r; float amp=.055*calm*mix(1.,.45,smoothstep(30.,400.,d)); vec3 N=normalize(vec3(n.x*amp,1.,n.y*amp));
  float ndv=sat(dot(N,V)); float F=.02+.98*pow(1.-ndv,5.); vec3 R=reflect(-V,N); R.y=abs(R.y)+.004; vec3 rf;
  if(uWOn>.5&&vR.w>0.){ vec2 uv=vR.xy/vR.w; vec3 s=vec3(0.); for(int i=0;i<7;i++){ float o=(float(i)-3.+ign(gl_FragCoord.xy)-.5)/3.; vec2 q=uv+n*vec2(.020,.055)*calm*(1.+o)*smoothstep(0.,40.,d)+vec2(0.,o*.026); s+=min(textureLod(uWR,clamp(q,.002,.998),1.5).rgb,vec3(16.)); } rf=s/7.; }
  else rf=sky(R);
  vec3 col=mix(vec3(.0035,.007,.010)*(.3+uDusk),rf,F);
  gl_FragColor=vec4(fogIt(col,vP),1.); }`;

// ---------------- sky dome ----------------
export const SKY_V=/*glsl*/`varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*viewMatrix*vec4(position*900.+cameraPosition,1.); gl_Position=p.xyww*vec4(1.,1.,.99999,1.); }`;
export const SKY_F=COMMON+/*glsl*/`
varying vec3 vD;
float rdg(float a,float f,float o){ return nz(vec2(a*f,o)).r*.6+nz(vec2(a*f*2.3,o+.3)).g*.28+nz(vec2(a*f*6.,o+.6)).b*.12; }
void main(){ vec3 d=normalize(vD); vec3 c=sky(d); float e=d.y; vec2 a=normalize(d.xz); float w=clamp(.5+.5*dot(a,uSun.xz),0.,1.);
  if(e>0.){ // cloud deck, lit from beneath
    vec2 p=d.xz/(e+.10); p=mat2(.98,.17,-.17,.98)*p; float q=nz(p*vec2(.020,.060)+.1).r*.55+nz(p*vec2(.05,.16)+.4).g*.28+nz(p*vec2(.13,.38)).b*.17; float cl=smoothstep(.47,.70,q)*smoothstep(.0,.08,e);
    vec3 dk=mix(vec3(.004,.006,.013),vec3(.022,.028,.052),uDusk); float g=pow(w,4.); vec3 lit=(vec3(1.35,.40,.075)*exp(-e*8.)+vec3(.40,.145,.085)*exp(-e*2.8)*.6)*g*uGlow;
    float rim=smoothstep(.70,.47,q); c=mix(c,dk+lit*(.35+1.0*rim),cl*.80);
    vec2 sp=d.xz/(1.+e)*220.; vec2 si=floor(sp); float sr=h21(si); vec2 sf=fract(sp)-.5; float st=step(.985,sr)*exp(-dot(sf,sf)*40.)*(h11(sr*91.)*.9+.1); c+=vec3(.75,.85,1.)*st*.55*uStars*(1.-cl)*smoothstep(.08,.5,e); }
  if(e<.135){ float an=atan(d.z,d.x)*.1591549+.5; vec3 fb=fogCol(vec3(d.x,0.,d.z));
  for(int i=0;i<3;i++){ float fi=float(i); float hgt=.128-fi*.030; float open=mix(1.,.30,smoothstep(.90,.995,w)); float r=(rdg(an,1.+fi,.13+fi*.27))*hgt*open; float m=smoothstep(r+.0016,r-.0016,e); c=mix(c,mix(fb*(.95-.12*fi),vec3(.006,.009,.016),.42+.20*fi),m); } }
  gl_FragColor=vec4(c,1.); }`;

// ---------------- glow sprites ----------------
export const GLOW_V=/*glsl*/`
attribute vec4 aP; attribute vec4 aC; uniform vec2 uAsp; varying vec2 vQ; varying vec3 vCo; varying vec3 vW;
void main(){ vec4 v=viewMatrix*vec4(aP.xyz,1.); float z=-v.z; float r=aP.w*(1.+z*.012); v.xyz*=1.-min(.45,z*.2)/max(z,.5); v.xy+=position.xy*r; vQ=position.xy; vCo=aC.rgb*aC.a; vW=aP.xyz; gl_Position=projectionMatrix*v; }`;
export const GLOW_F=COMMON+/*glsl*/`varying vec2 vQ; varying vec3 vCo; varying vec3 vW; void main(){ float r=length(vQ); if(r>1.)discard; float g=exp(-r*r*55.)*1.6+exp(-r*r*9.)*.16+exp(-r*3.2)*.05*(1.-r); float f=1.-fogAmt(cameraPosition,vW); gl_FragColor=vec4(vCo*g*(1.-r)*f,1.); }`;

// ---------------- tyre marks ---------------- aM = (across -1..1, distance, strength)
export const MARK_V=/*glsl*/`attribute vec3 aM; varying vec3 vP,vM; void main(){ vP=position; vM=aM; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
export const MARK_F=COMMON+/*glsl*/`varying vec3 vP,vM;
void main(){ float x=vM.x,fw=max(fwidth(x),.02); float body=1.-smoothstep(1.-.16-fw,1.,abs(x)); float gr=abs(fract(x*1.75+.5)-.5)*2.; float tread=mix(.62,1.,smoothstep(.0,.22+fw*2.,gr)); float edge=mix(1.,1.18,smoothstep(.45,.85,abs(x)));
  vec4 n=nz(vP.xz*.9),n2=nz(vec2(vM.y*.35,x*.05)); float k=vM.z*body*tread*edge*(.72+.5*n.r)*(.80+.4*n2.g); k=clamp(k*1.12,0.,.95); float f=fogAmt(cameraPosition,vP); k*=1.-f;
  // rubber: hides the wet shine, keeps a little light of its own
  vec3 N=vec3(0.,1.,0.); vec3 c=vec3(.0058,.0055,.0054)*(hemi(N)+headE(vP,N,0.)+tailE(vP,N,.15)*2.+fillE(vP))*k; gl_FragColor=vec4(c,1.-k); }`;
