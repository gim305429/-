import * as THREE from 'three';
import {rng,clamp,lerp} from './route.js';
export function noiseTex(){const N=256,o=new Uint8Array(N*N*4);
  for(let ch=0;ch<4;ch++){const base=[4,8,16,32][ch],f=new Float32Array(N*N);let amp=1;
    for(let oc=0;oc<4;oc++){const p=Math.min(128,base<<oc),r=rng(31+ch*17+oc*5),g=new Float32Array(p*p);for(let i=0;i<p*p;i++)g[i]=r();
      for(let y=0;y<N;y++)for(let x=0;x<N;x++){const u=x/N*p,v=y/N*p,xi=u|0,yi=v|0;let fx=u-xi,fy=v-yi;fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);const x1=(xi+1)%p,y1=(yi+1)%p;
        const a=g[yi*p+xi],b=g[yi*p+x1],c=g[y1*p+xi],d=g[y1*p+x1];f[y*N+x]+=amp*(a+(b-a)*fx+(c-a)*fy+(a-b-c+d)*fx*fy)}amp*=.52}
    let m=0;for(const v of f)m+=v;m/=f.length;let sd=0;for(const v of f)sd+=(v-m)**2;sd=Math.sqrt(sd/f.length);
    for(let i=0;i<N*N;i++)o[i*4+ch]=clamp(.5+(f[i]-m)/sd*.17)*255}
  const t=new THREE.DataTexture(o,N,N,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;return t}
const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')]};
function ctex(c,srgb=true){const t=new THREE.CanvasTexture(c);t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;t.anisotropy=8;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;return t}
// signs : name -> [u0,v0,u1,v1]
export const SG={};
export function signTex(){const[c,x]=cv(1024,1024);x.clearRect(0,0,1024,1024);x.textAlign='center';x.textBaseline='middle';
  const put=(n,X,Y,W,H,fn)=>{x.save();x.beginPath();x.rect(X,Y,W,H);x.clip();x.translate(X,Y);fn(W,H);x.restore();SG[n]=[(X+1)/1024,1-(Y+H-1)/1024,(X+W-1)/1024,1-(Y+1)/1024]};
  const txt=(t,font,col,bg,ls='0px')=>(W,H)=>{if(bg){x.fillStyle=bg;x.fillRect(0,0,W,H)}x.fillStyle=col;x.font=font;x.letterSpacing=ls;x.fillText(t,W/2,H/2+2,W*.94)};
  put('finish',0,0,1024,190,(W,H)=>{x.fillStyle='#0a0a0c';x.fillRect(0,0,W,H);for(let i=0;i<4;i++)for(let j=0;j<6;j++){if((i+j)&1){x.fillStyle='#f4f1ea';x.fillRect(i*32,j*32,32,32);x.fillRect(W-128+i*32,j*32,32,32)}}
    x.fillStyle='#fffaf0';x.font='900 172px "Arial Black","Helvetica Neue",Arial,sans-serif';x.letterSpacing='14px';x.fillText('FINISH',W/2+6,H/2+10,740)});
  put('hotel',0,200,120,420,(W,H)=>{x.fillStyle='#200807';x.fillRect(0,0,W,H);x.fillStyle='#ff8a5c';x.font='700 78px Georgia,serif';'HOTEL'.split('').forEach((q,i)=>x.fillText(q,W/2,48+i*81))});
  put('forno',130,200,420,90,txt('PANIFICIO','700 62px Georgia,serif','#ffe2a8','#2b1408','4px'));
  put('caffe',130,300,420,90,txt('Caffè del Lago','italic 700 58px Georgia,serif','#ffd9a0','#0d231d'));
  put('vini',130,400,300,90,txt('VINI & OLIO','700 48px Georgia,serif','#f7d7a0','#2a0a12','2px'));
  put('fiori',440,400,200,90,txt('Fiori','italic 700 60px Georgia,serif','#ffd6e0','#1d2410'));
  put('farm',560,200,110,110,(W,H)=>{x.fillStyle='#02160c';x.fillRect(0,0,W,H);x.fillStyle='#38ff9a';x.fillRect(W*.38,W*.12,W*.24,W*.76);x.fillRect(W*.12,W*.38,W*.76,W*.24)});
  put('luma',680,200,340,110,txt('LUMA','900 104px "Arial Black",Arial,sans-serif','#eafcff','#04343c','10px'));
  put('price',680,320,200,300,(W,H)=>{x.fillStyle='#050708';x.fillRect(0,0,W,H);x.font='700 50px "Courier New",monospace';[['95','1.879','#ff5a3c'],['98','1.964','#ff5a3c'],['D','1.742','#ffc23c'],['E','0.590','#5cffb0']].forEach((r,i)=>{x.fillStyle='#e8eef0';x.textAlign='left';x.font='700 34px Arial';x.fillText(r[0],12,42+i*72);x.fillStyle=r[2];x.textAlign='right';x.font='700 50px "Courier New",monospace';x.fillText(r[1],W-10,42+i*72)});x.textAlign='center'});
  put('chev',890,320,120,120,(W,H)=>{x.fillStyle='#090909';x.fillRect(0,0,W,H);x.fillStyle='#fff';x.beginPath();x.moveTo(20,10);x.lineTo(62,10);x.lineTo(100,60);x.lineTo(62,110);x.lineTo(20,110);x.lineTo(58,60);x.fill()});
  put('gall',0,630,460,90,txt('GALLERIA  240 m','700 52px Arial,sans-serif','#f2f5f8','#0c2a5a','2px'));
  put('passo',0,730,300,110,(W,H)=>{x.fillStyle='#4a2b12';x.fillRect(0,0,W,H);x.strokeStyle='#f0ece0';x.lineWidth=5;x.strokeRect(6,6,W-12,H-12);x.fillStyle='#f0ece0';x.font='700 38px Arial';x.fillText('PASSO  1042 m',W/2,H/2+2,W-30)});
  put('lim',310,730,110,110,(W,H)=>{x.beginPath();x.arc(55,55,53,0,7);x.fillStyle='#c4161c';x.fill();x.beginPath();x.arc(55,55,40,0,7);x.fillStyle='#fff';x.fill();x.fillStyle='#111';x.font='700 48px Arial';x.fillText('50',55,58)});
  put('exit',430,730,150,80,txt('⇠ 120','700 44px Arial','#eafff2','#0a7a3c'));
  put('clock',600,640,200,200,(W,H)=>{x.beginPath();x.arc(100,100,98,0,7);x.fillStyle='#ffeccc';x.fill();x.fillStyle='#20160c';for(let i=0;i<12;i++){x.save();x.translate(100,100);x.rotate(i*Math.PI/6);x.fillRect(-4,-92,8,20);x.restore()}x.lineCap='round';x.strokeStyle='#20160c';x.lineWidth=9;x.beginPath();x.moveTo(100,100);x.lineTo(62,82);x.stroke();x.lineWidth=6;x.beginPath();x.moveTo(100,100);x.lineTo(118,34);x.stroke()});
  put('board',0,860,1024,80,(W,H)=>{x.fillStyle='#0b0c10';x.fillRect(0,0,W,H);x.fillStyle='#e9762b';x.fillRect(0,0,W,6);x.fillStyle='#efe9df';x.font='900 44px "Arial Black",Arial';x.letterSpacing='8px';for(let i=0;i<3;i++)x.fillText('PASSO DEL LAGO',W*(.17+i*.333),H/2+4,W*.29)});
  return ctex(c)}
// a whole fir seen from the side, for distant trees
export function firTex(){const[c,x]=cv(256,512),r=rng(77);x.lineCap='round';
  x.strokeStyle='#2a2018';x.lineWidth=7;x.beginPath();x.moveTo(128,512);x.lineTo(128,60);x.stroke();
  for(let k=0;k<900;k++){const t=Math.pow(k/900,.9),y=18+t*468,w=(8+t*108)*(.65+.45*r()),sd=r()<.5?-1:1,x0=128+sd*r()*w*.35,x1=128+sd*w,dp=10+t*30*r()+w*.16;const l=16+r()*26;
    x.strokeStyle=`rgb(${20+l*.55},${32+l*1.1},${20+l*.45})`;x.lineWidth=2.2+r()*2.6;x.beginPath();x.moveTo(x0,y);x.quadraticCurveTo((x0+x1)/2,y+dp*.35,x1,y+dp);x.stroke();
    for(let j=0;j<4;j++){const f=.3+.7*r(),px=lerp(x0,x1,f),py=y+dp*f*f;x.lineWidth=1.6;x.beginPath();x.moveTo(px,py);x.lineTo(px+sd*(2+r()*6),py+5+r()*10);x.stroke()}}
  return ctex(c)}
// one branch skirt, unrolled : u around, v from hub (1) to tips (0)
export function frondTex(){const[c,x]=cv(256,256),r=rng(5);x.lineCap='round';for(let b=0;b<11;b++){const cx=(b+.5+(r()-.5)*.5)*256/11,len=170+r()*80;x.strokeStyle='#33271b';x.lineWidth=4;x.beginPath();x.moveTo(cx,0);x.lineTo(cx,len*.8);x.stroke();
    for(let i=0;i<120;i++){const t=r(),y=t*len,w=(1-t*.72)*21*(.55+.6*r())*Math.min(1,.35+t*4),s=r()<.5?-1:1,l=18+r()*30;for(const o of[-256,0,256]){x.strokeStyle=`rgb(${22+l*.6},${36+l*1.15},${22+l*.5})`;x.lineWidth=2+r()*2.4;x.beginPath();x.moveTo(cx+o,y);x.lineTo(cx+o+s*w,y+7+r()*12);x.stroke()}}}
  const t=ctex(c);t.wrapS=THREE.RepeatWrapping;return t}
export function grassTex(){const[c,x]=cv(256,128),r=rng(15);for(let i=0;i<150;i++){const bx=10+r()*236,h=30+r()*92*(1-Math.abs(bx-128)/170),b=(r()-.5)*50,l=r();x.strokeStyle=l<.25?`rgb(${120+l*90},${108+l*80},60)`:`rgb(${40+l*50},${62+l*60},${26+l*22})`;x.lineWidth=1.6+r()*2.2;x.beginPath();x.moveTo(bx,128);x.quadraticCurveTo(bx+b*.2,128-h*.6,bx+b,128-h);x.stroke()}return ctex(c)}
