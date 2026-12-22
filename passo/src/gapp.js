import {boot} from './main.js';
import {Game,SPLITS} from './game.js';
import {Sound} from './sound.js';
import {R,M,clamp,lerp} from './route.js';
import {autopilot,SHOW} from './drive.js';
const $=id=>document.getElementById(id),B=document.body,load=$('load'),bar=$('lb');
const fail=m=>{load.classList.add('err');load.classList.remove('gone');$('lt').textContent=m};
const fmt=t=>`${t/60|0}:${(t%60).toFixed(2).padStart(5,'0')}`,num=n=>Math.round(n).toLocaleString('ko-KR');
const KEY='passo-del-lago-v2';let rec={t:null,sp:null,sc:0};try{rec=Object.assign(rec,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
const keep=()=>{try{localStorage.setItem(KEY,JSON.stringify(rec))}catch(e){}};
let opt={assist:true,sound:true,q:0};try{opt=Object.assign(opt,JSON.parse(localStorage.getItem(KEY+'-opt')||'{}'))}catch(e){}
const keepO=()=>{try{localStorage.setItem(KEY+'-opt',JSON.stringify(opt))}catch(e){}};
boot(p=>{bar.style.transform=`scaleX(${p*.8})`}).then(async A=>{
  const {frame,resize,rn,F}=A,c=$('c'),gl=rn.getContext(),g=new Game(A);window.__g=g;let mode='menu',film=4.2,px=9e5,native=1,last=0,acc=[],lastFit=0,snd=null,raf=0;
  // ---------- picture size ----------
  const dims=()=>{const w=innerWidth,h=innerHeight,d=Math.min(devicePixelRatio||1,2),k=Math.min(1,Math.sqrt(5.2e6/(w*h*d*d)));return[w,h,w*d*k,h*d*k]};
  const fit=()=>{const[w,h,ow,oh]=dims();c.style.width=w+'px';c.style.height=h+'px';native=ow*oh;resize(ow,oh,Math.sqrt((opt.q===2?Math.min(native*1.8,7e6):opt.q===1?native:Math.min(px,native))/native))};
  const buf=new Uint8Array(4),sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,buf),FLOOR=6.2e5,drawn=()=>A.size().w*A.size().h;
  A.RS.msaa=0;fit();const probe=[.5,.18,.34,.66,.95];for(let i=0;i<probe.length;i++){frame(F.DUR*probe[i]);sync();bar.style.transform=`scaleX(${.8+.2*(i+1)/6})`;await new Promise(r=>setTimeout(r,8))}
  g.restart(3);g.draw(1/60);A.warm();sync();{const best=[1e9,1e9];for(let j=0;j<2;j++){g.restart(0);g.D.reset([120,560][j]);g.state='run';g.draw(1/60);sync();for(let k=0;k<4;k++){g.t+=1/60;const q=performance.now();g.draw(1/60);sync();best[j]=Math.min(best[j],performance.now()-q)}}const q=Math.max(...best)*1.1,p60=drawn()*13/q;px=Math.max(FLOOR,p60);if(p60>native*1.7&&p60>2.4e6)A.RS.msaa=4}g.restart(3)
  const soft=(()=>{const x=gl.getExtension('WEBGL_debug_renderer_info');return/swiftshader|llvmpipe|softpipe|software|basic render/i.test(x?String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)):'')})();
  const say=m=>{$('nt').textContent=m;$('nt').hidden=!m};if(soft)say('이 브라우저에서 그래픽 가속이 꺼져 있어 게임이 많이 끊깁니다. 브라우저 설정에서 하드웨어(그래픽) 가속을 켠 뒤 다시 열어 주세요.');
  fit();
  // ---------- map ----------
  {const xs=[],zs=[];for(let i=0;i<=M.arch+20;i+=10){xs.push(R.X[i]);zs.push(R.Z[i])}const x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs),k=150/(x1-x0);const pt=(x,z)=>[(x-x0)*k+8,(z-z0)*k+8];$('map').setAttribute('viewBox',`0 0 166 ${((z1-z0)*k+16).toFixed(0)}`);const d='M'+xs.map((x,i)=>pt(x,zs[i]).map(v=>v.toFixed(1)).join(' ')).join('L');$('m0').setAttribute('d',d);$('mm').setAttribute('d',d);$('m1').setAttribute('d',d);const L=$('m1').getTotalLength();$('m1').style.strokeDasharray=L;A.map=(s,x,z)=>{$('m1').style.strokeDashoffset=L*(1-clamp(s/(M.arch+20)));const p=pt(x,z);$('m2').setAttribute('cx',p[0].toFixed(1));$('m2').setAttribute('cy',p[1].toFixed(1))}
    for(const[n,s]of SPLITS.slice(0,5)){const e=document.createElementNS('http://www.w3.org/2000/svg','circle');const p=pt(R.X[s],R.Z[s]);e.setAttribute('cx',p[0]);e.setAttribute('cy',p[1]);e.setAttribute('r',1.8);$('mt').appendChild(e)}}
  // ---------- input ----------
  const K=new Set(),T={l:0,r:0,b:0,d:0,n:0};let touch=matchMedia('(pointer:coarse)').matches;B.classList.toggle('touch',touch);
  function input(){let st=(K.has('KeyD')||K.has('ArrowRight')||T.r?1:0)-(K.has('KeyA')||K.has('ArrowLeft')||T.l?1:0),gas=K.has('KeyW')||K.has('ArrowUp')?1:0,br=K.has('KeyS')||K.has('ArrowDown')||T.b?1:0,hand=K.has('Space')||K.has('ShiftLeft')||K.has('ShiftRight')||!!T.d,digital=true;
    let bs=K.has('ControlLeft')||K.has('ControlRight')||K.has('KeyX')||!!T.n;if(touch&&!br)gas=1;const gp=navigator.getGamepads?[...navigator.getGamepads()].find(p=>p&&p.connected&&p.axes.length>1):null;if(gp){const a=gp.axes[0],v=i=>gp.buttons[i]?gp.buttons[i].value||(gp.buttons[i].pressed?1:0):0;if(Math.abs(a)>.12){st=Math.sign(a)*Math.pow((Math.abs(a)-.12)/.88,1.25);digital=false}gas=Math.max(gas,v(7));br=Math.max(br,v(6));hand=hand||v(0)>.5||v(5)>.5;bs=bs||v(1)>.5||v(2)>.5;const s=v(9)>.5;if(s&&!input.s){if(mode==='game')pause();else if(mode==='pause')resume();else start()}input.s=s}
    if(window.__auto)return autopilot(g.D,window.__auto);return{steer:clamp(st,-1,1),gas,brake:br,hand,digital,boost:bs,auto:touch&&!br}}
  addEventListener('keydown',e=>{const k=e.code;if(mode==='game'&&e.ctrlKey&&!e.altKey&&!e.metaKey)e.preventDefault();if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(k)&&(mode==='game'||e.target===B))e.preventDefault();if(e.repeat){return}if(mode==='game'||mode==='result')K.add(k);
    if(k==='Escape'||k==='KeyP'){if(mode==='game')pause();else if(mode==='pause')resume()}else if(k==='KeyR'&&(mode==='game'||mode==='result'||mode==='pause'))start(true);else if(k==='KeyC'&&mode==='game')view();else if(k==='KeyT'&&mode==='game'&&g.state==='run')g.recover();else if(k==='KeyM')sound(!opt.sound);else if(k==='Enter'&&(mode==='menu'||mode==='result')&&e.target.tagName!=='BUTTON')start(mode==='result');if(touch&&/Key|Arrow/.test(k)){touch=false;B.classList.remove('touch')}});
  addEventListener('keyup',e=>K.delete(e.code));addEventListener('beforeunload',e=>{if(mode==='game'&&g.state==='run'&&(K.has('ControlLeft')||K.has('ControlRight')))e.preventDefault()});addEventListener('blur',()=>{K.clear();T.l=T.r=T.b=T.d=0});document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='game')pause()});
  addEventListener('touchstart',()=>{if(!touch){touch=true;B.classList.add('touch')}},{passive:true});
  for(const[id,k]of[['tl','l'],['tr','r'],['tb','b'],['td','d'],['tn','n']]){const e=$(id);const off=()=>{T[k]=0;e.classList.remove('on')};e.addEventListener('pointerdown',v=>{v.preventDefault();T[k]=1;e.classList.add('on');try{e.setPointerCapture(v.pointerId)}catch(_){}});e.addEventListener('pointerup',off);e.addEventListener('pointercancel',off);e.addEventListener('lostpointercapture',off);e.addEventListener('contextmenu',v=>v.preventDefault())}
  // ---------- screens ----------
  const show=m=>{mode=m;B.dataset.mode=m;K.clear();T.l=T.r=T.b=T.d=0};
  async function ensure(){if(!snd){const C=window.AudioContext||window.webkitAudioContext;if(C)try{snd=new Sound(new C())}catch(e){}}if(snd)snd.c.resume?.().catch(()=>{})}
  function sound(on){opt.sound=on;keepO();if(on)ensure();else if(snd)snd.out.gain.setTargetAtTime(0,snd.c.currentTime,.05);ui()}
  const VN=['뒤에서','멀리서','보닛'];function view(){g.view=(g.view+1)%3;g.prev=null;toast('시점: '+VN[g.view])}
  function start(quick){ensure();g.D.assist=opt.assist?1:0;g.restart(quick?2.2:3);last=0;acc=[];hud(true);$('cd').textContent='';toastOff();show('game');$('c').focus?.();if(!quick)say(soft?$('nt').textContent:'')}
  function pause(){show('pause');quiet()}function resume(){last=0;show('game')}function quiet(){if(snd)snd.out.gain.setTargetAtTime(0,snd.c.currentTime,.05)}
  function menu(){show('menu');quiet();film=4.2;last=0;ui()}
  let tt;function toast(m,cl=''){const e=$('to');e.className='on '+cl;e.textContent=m;clearTimeout(tt);tt=setTimeout(()=>e.className='',2400)}function toastOff(){clearTimeout(tt);$('to').className=''}
  function ui(){$('oa').textContent=opt.assist?'켬':'끔';$('oa').setAttribute('aria-pressed',opt.assist);$('os').textContent=opt.sound?'켬':'끔';$('os').setAttribute('aria-pressed',opt.sound);$('oq').textContent=['자동','선명','최고'][opt.q];$('best').textContent=rec.t?`최고 기록 ${fmt(rec.t)}`:'아직 기록이 없습니다';$('hb').textContent=rec.t?`최고 ${fmt(rec.t)}`:''}
  const medal=t=>t<=57?['금메달','au']:t<=63?['은메달','ag']:t<=74?['동메달','cu']:['완주',''];
  function finish(t){const old=rec.t,nb=!old||t<old;const[mn,mc]=medal(t);if(nb){rec.t=t;rec.sp=g.splits.slice()}const ns=g.score>rec.sc;if(ns)rec.sc=g.score;keep();ui();$('rt').textContent=fmt(t);$('rm').textContent=mn;$('rm').className=mc;$('rd').textContent=nb?(old?`신기록, ${(old-t).toFixed(2)}초 단축`:'첫 기록'):`최고 기록보다 ${(t-old).toFixed(2)}초 느림`;$('rd').className=nb?'up':'';
    $('r1').textContent=num(g.score)+(ns&&g.score?' (최고)':'');$('r2').textContent=Math.round(g.top*3.6*SHOW)+' km/h';$('r3').textContent=g.hits+'회';const nx=t>74?['동메달',74]:t>63?['은메달',63]:t>57?['금메달',57]:null;$('rn').textContent=nx?`${nx[0]}까지 ${(t-nx[1]).toFixed(2)}초`:'';setTimeout(()=>{if(mode==='game'&&g.state==='done')show('result')},1500)}
  // ---------- HUD ----------
  const set=(id,v)=>{const e=$(id);if(e._v!==v){e._v=v;e.textContent=v}};let hintT=0,cdT;
  function events(ev){for(const e of ev){if(e[0]==='count'){if(e[1]>0){bigN(e[1]);if(snd&&opt.sound)snd.beep(520)}}else if(e[0]==='go'){bigN('출발','go');if(snd&&opt.sound)snd.beep(1040,.42,.24);hintT=7}
      else if(e[0]==='split'&&e[1]<SPLITS.length-1){const b=rec.sp&&rec.sp[e[1]];const d=b?e[2]-b:null;toast(`${SPLITS[e[1]][0]}  ${fmt(e[2])}${d===null?'':`  ${d<0?'−':'+'}${Math.abs(d).toFixed(2)}`}`,d===null?'':d<0?'up':'dn')}
      else if(e[0]==='finish'){finish(e[1]);if(snd&&opt.sound){snd.beep(784,.14);setTimeout(()=>snd.beep(1046,.4),150)}}else if(e[0]==='hit'){if(snd&&opt.sound)snd.knock(.25+e[1]*.75);if(navigator.vibrate&&touch)navigator.vibrate(30+e[1]*60|0)}
      else if(e[0]==='boost'){if(snd&&opt.sound){if(e[1]===3){snd.beep(880,.08,.14);setTimeout(()=>snd.beep(1320,.12,.14),80)}else snd.knock(.35)}if(e[1]===3)toast('부스터 획득','up')}else if(e[0]==='bank'){const d=$('dr');$('dp').textContent='+'+num(e[1]);$('dm').textContent='드리프트';d.className='bank';clearTimeout(d._t);d._t=setTimeout(()=>{if(d.className==='bank')d.className=''},1100)}else if(e[0]==='lost'){const d=$('dr');$('dm').textContent='벽에 닿아 점수를 놓쳤습니다';$('dp').textContent='0';d.className='lost';clearTimeout(d._t);d._t=setTimeout(()=>{if(d.className==='lost')d.className=''},1100)}}}
  function bigN(t,cl=''){const e=$('cd');e.className='';e.textContent=t;void e.offsetWidth;e.className='on '+cl;clearTimeout(cdT);cdT=setTimeout(()=>e.className='',cl?1000:900)}
  let hf=0;function hud(reset){const D=g.D,k=Math.round(Math.max(0,D.v)*3.6*SHOW);hf++;const st=D.stock,ch=g.state==='run'&&D.chance>0&&!touch;$('bf').style.transform=`scaleX(${(st>=2?1:clamp(D.gauge)).toFixed(3)})`;if($('bz')._k!==st){$('bz')._k=st;$('bz').dataset.n=st;$('b1').className=st>0?'on':'';$('b2').className=st>1?'on':''}$('ch').classList.toggle('on',ch);if(!reset&&hf%3)return;set('sp',String(k));set('tm',fmt(g.time));const gr=D.vf<-.5?'R':g.state==='count'?'N':String(A.gear(k).g);set('gr',gr);$('rp').style.transform=`scaleX(${clamp((g.rpm||1100)/8500).toFixed(3)})`;$('rp').classList.toggle('hot',(g.rpm||0)>7700);A.map(D.s,D.x,D.z);
    const d=$('dr');if(g.chainPts>20){if(d.className!=='on'){d.className='on';$('dm').textContent=''}set('dp',num(g.chainPts));$('dp')._v=null;$('dm').textContent=g.mult>1?`드리프트 ×${g.mult}`:'드리프트'}else if(d.className==='on')d.className='';if(reset)d.className='';set('ds',num(g.score));
    $('hint').classList.toggle('on',mode==='game'&&(g.state==='count'||hintT>0||g.stuck>2.2));$('hint').textContent=g.stuck>2.2?(touch?'일시정지 메뉴에서 도로로 복귀할 수 있습니다':'T 키를 누르면 도로 가운데로 돌아갑니다'):touch?'코너에서 방향과 드리프트를 함께 누르세요':'코너에서 방향키와 Shift를 함께 누르세요'}
  A.gear=k=>{const TOP=[0,78,118,158,200,245];let q=1;while(q<5&&k>TOP[q]*.97)q++;return{g:q}};
  // ---------- main loop ----------
  function loop(n){raf=requestAnimationFrame(loop);if(!last)last=n-16;let ms=n-last;if(ms<11.5)return;last=n;const dt=Math.min(.05,ms/1000);if(ms<400)acc.push(ms);
    if(mode==='menu'){film+=dt;if(film>F.DUR-1.5)film=4.2;frame(film)}
    else if(mode==='pause')g.draw(0);
    else{const i=mode==='result'?{steer:0,gas:0,brake:0,hand:false}:input();g.rev=lerp(g.rev||0,g.state==='count'?i.gas:0,.12);hintT=Math.max(0,hintT-dt);const ev=g.update(dt,i);events(ev);g.draw(dt);hud();if(snd){const a=g.audio(A);a.play=opt.sound;snd.update(a)}}
    // keep it fluid: draw fewer pixels when frames come late, but never go blocky
    if(acc.length>50){const m=acc.slice().sort((a,b)=>a-b)[acc.length*.55|0];if(opt.q===0&&n-lastFit>2500&&!soft){if(m>20.5&&A.RS.msaa){A.RS.msaa=0;fit();lastFit=n}else if(m>20.5&&drawn()>FLOOR*1.03){px=Math.max(FLOOR,drawn()*clamp(17/m,.6,.85));fit();lastFit=n}else if(m>24&&g.water){g.water=false;lastFit=n}}acc=[]}}
  // ---------- buttons ----------
  $('go').onclick=()=>start();$('again').onclick=()=>start(true);$('home').onclick=menu;$('rs').onclick=resume;$('rr').onclick=()=>start(true);$('rh').onclick=menu;$('rc').onclick=()=>{if(g.state==='run')g.recover();resume()};$('cm').onclick=()=>{g.clearMarks();$('cm').textContent='지웠습니다';setTimeout(()=>$('cm').textContent='타이어 자국 지우기',1200)};
  $('oa').onclick=()=>{opt.assist=!opt.assist;keepO();ui()};$('os').onclick=()=>sound(!opt.sound);$('oq').onclick=()=>{opt.q=(opt.q+1)%3;keepO();A.RS.msaa=opt.q?4:0;fit();ui()};
  $('bp').onclick=pause;$('bc').onclick=view;let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(fit,120)});
  c.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(raf);quiet();fail('그래픽 연결이 끊겼습니다. 페이지를 새로고침해 주세요.')});
  window.__auto_=g=>autopilot(g.D,window.__auto);window.__app={A,g,start,get mode(){return mode},opt,info:()=>({in:A.size(),out:A.out(),water:g.water})};
  ui();show('menu');frame(film);load.classList.add('gone');raf=requestAnimationFrame(loop);$('go').focus({preventScroll:true})
}).catch(e=>{console.error(e);fail('이 브라우저에서 WebGL 2를 사용할 수 없어 게임을 실행할 수 없습니다. 최신 Chrome, Edge, Safari, Firefox에서 열어 주세요.')});
