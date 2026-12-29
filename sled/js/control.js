'use strict';
/* 조작: 키보드, 화면 버튼, 화면 밀기, 그리고 조작 설정 창 */
const KEY0 = { l: ['ArrowLeft', 'KeyA'], r: ['ArrowRight', 'KeyD'], k: ['KeyG', 'ArrowUp'] }, KN = { l: '왼쪽', r: '오른쪽', k: '발차기' }, key0 = () => ({ l: [...KEY0.l], r: [...KEY0.r], k: [...KEY0.k] });
const LOCKED = { Space: '출발', Enter: '출발', Escape: '일시정지', KeyP: '일시정지', KeyM: '소리', Tab: '화면 이동', MetaLeft: '시스템', MetaRight: '시스템' };
const CTL = { dev: 'pc', how: 'btn', keys: null, open: false, wait: null, from: null, held: new Map(), pads: new Map() };   // dev: pc | touch, how: btn | drag
const KEYNAME = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: '왼쪽 Shift', ShiftRight: '오른쪽 Shift', ControlLeft: '왼쪽 Ctrl', ControlRight: '오른쪽 Ctrl', AltLeft: '왼쪽 Alt', AltRight: '오른쪽 Alt', CapsLock: 'Caps', Backspace: '지우기', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', Lang1: '한/영', Lang2: '한자', NumpadAdd: '숫자판 +', NumpadSubtract: '숫자판 -', NumpadMultiply: '숫자판 *', NumpadDivide: '숫자판 /', NumpadDecimal: '숫자판 .', NumpadEnter: '숫자판 Enter' };
const keyName = c => KEYNAME[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, '숫자판 ');
const sideOfKey = c => CTL.keys.l.includes(c) ? 'l' : CTL.keys.r.includes(c) ? 'r' : CTL.keys.k.includes(c) ? 'k' : null;

function loadCtl() {
  CTL.dev = { pc: 'pc', touch: 'touch' }[store.get('dev')] || (coarse ? 'touch' : 'pc'); CTL.how = store.get('how') === 'drag' ? 'drag' : 'btn'; CTL.keys = key0();
  try { const k = JSON.parse(store.get('keys')), lr = [...k.l, ...k.r]; if (!k.k) { const spare = [...KEY0.k, 'KeyF', 'KeyH', 'KeyV', 'KeyB'].filter(c => !lr.includes(c)); k.k = spare.slice(0, 2); }          // 발차기가 없던 때 저장한 설정
    const a = [...lr, ...k.k]; if (k.l.length === 2 && k.r.length === 2 && k.k.length === 2 && new Set(a).size === 6 && a.every(c => typeof c === 'string' && c && !LOCKED[c])) CTL.keys = { l: k.l, r: k.r, k: k.k }; } catch { }
}
/* 지금 눌린 키와 버튼을 모아 방향으로 바꾼다. 화면 버튼은 나중에 누른 쪽이 이긴다 */
function syncDir() { const k = new Set(CTL.held.values()), p = [...CTL.pads.values()].pop(); IN.l = k.has('l') || p === 'l' ? 1 : 0; IN.r = k.has('r') || p === 'r' ? 1 : 0; $('padL').classList.toggle('on', p === 'l'); $('padR').classList.toggle('on', p === 'r'); }
function letGo() { CTL.held.clear(); CTL.pads.clear(); IN.drag = null; IN.st = 0; syncDir(); }

/* 고른 설정을 화면에 반영 */
function showCtl() {
  const t = CTL.dev === 'touch', b = CTL.how === 'btn'; document.body.dataset.ctl = t ? CTL.how : 'pc'; const L = keyName(CTL.keys.l[0]), R = keyName(CTL.keys.r[0]);
  if (!$('go').disabled) $('say').textContent = t ? '화면을 누르면 출발' : '스페이스바를 누르면 출발';
  $('how').textContent = t ? (b ? '왼쪽 오른쪽 버튼을 눌러서 조종' : '누른 채 좌우로 밀어서 조종') : `${L} ${R} 방향, P 일시정지`; $('cfgNow').textContent = t ? '모바일' : 'PC';
  for (const e of $('set').querySelectorAll('[data-dev]')) e.setAttribute('aria-checked', e.dataset.dev === CTL.dev); for (const e of $('set').querySelectorAll('[data-how]')) e.setAttribute('aria-checked', e.dataset.how === CTL.how);
  $('sPc').hidden = t; $('sTo').hidden = !t; $('hMsg').textContent = b ? '화면 왼쪽 절반을 누르면 왼쪽, 오른쪽 절반을 누르면 오른쪽으로 가요.' : '화면 아무 데나 누른 채 가고 싶은 쪽으로 밀어요.';
  $('kgK').textContent = keyName(CTL.keys.k[0]);
  for (const e of $('set').querySelectorAll('[data-k]')) { const [d, i] = e.dataset.k, on = CTL.wait === e.dataset.k; e.textContent = on ? '키 입력' : keyName(CTL.keys[d][i]); e.classList.toggle('wait', on); e.setAttribute('aria-label', `${KN[d]} 키 ${+i + 1}: ${on ? '원하는 키를 누르세요' : keyName(CTL.keys[d][i])}`); }
}
const keyMsg = (t, bad) => { $('kMsg').textContent = t || '바꿀 칸을 누르고 원하는 키를 누르세요. 발차기와 부스터는 같이 탈 때만 써요.'; $('kMsg').classList.toggle('bad', !!bad); };
function openSet(from) { if (G.mode === 'play' || G.mode === 'crash' || G.mode === 'load') return; CTL.open = true; CTL.from = from; CTL.wait = null; letGo(); keyMsg(); showCtl(); document.body.classList.add('setting'); $('set').classList.remove('hide'); setTimeout(() => CTL.open && $('set').querySelector('[aria-checked=true]')?.focus({ preventScroll: true }), 60); }
function closeSet() { if (!CTL.open) return; CTL.open = false; CTL.wait = null; document.body.classList.remove('setting'); $('set').classList.add('hide'); showCtl(); if (G.mode === 'title') document.activeElement?.blur?.(); else setTimeout(() => CTL.from?.focus?.({ preventScroll: true }), 60); }
/* 새 키 받기. 이미 쓰는 키면 두 칸을 맞바꾼다 */
function takeKey(c) {
  if (c === 'Escape') { CTL.wait = null; keyMsg(); return showCtl(); } if (!c || c === 'Unidentified') return keyMsg('이 키는 쓸 수 없어요. 다른 키를 눌러 주세요.', 1);
  if (LOCKED[c]) return keyMsg(`${{ Space: '스페이스바' }[c] || keyName(c)} 키는 ${LOCKED[c]}에 쓰고 있어요. 다른 키를 눌러 주세요.`, 1);
  const [d, i] = CTL.wait, old = CTL.keys[d][i]; let sw = 0; for (const s of ['l', 'r', 'k']) for (const j of [0, 1]) if (CTL.keys[s][j] === c && !(s === d && j === +i)) { CTL.keys[s][j] = old; sw = 1; } CTL.keys[d][i] = c; CTL.wait = null; store.set('keys', JSON.stringify(CTL.keys)); keyMsg(sw ? '이미 쓰던 키라서 두 칸을 맞바꿨어요.' : '바꿨어요.'); showCtl();
}

function bindInput() {
  loadCtl();
  addEventListener('keydown', e => {
    if (MP.ui) { if (e.code === 'Escape' && MP.ui === 'home') $('mpX').click(); return; }
    if (CTL.open) { if (CTL.wait) { e.preventDefault(); if (!e.repeat) takeKey(e.code); } else if (e.code === 'Escape') closeSet(); return; }
    const d = sideOfKey(e.code); if (d === 'k') { if (G.mode === 'play' && MP.on) { if (!e.repeat) act(seat(MP.me)); e.preventDefault(); } if (G.mode === 'play' || !LOCKED[e.code]) return; } else if (d) { if (!e.repeat) secret(d); CTL.held.set(e.code, d); IN.drag = null; syncDir(); e.preventDefault(); return; } if (e.repeat) return;
    if (e.code === 'KeyP' || e.code === 'Escape') pause(MP.on ? $('mpq').classList.contains('hide') : G.mode === 'play'); else if (e.code === 'KeyM') $('bS').click();
    else if ((e.code === 'Space' || e.code === 'Enter') && !(document.activeElement instanceof HTMLButtonElement)) { if (G.mode === 'title' || G.mode === 'over' && G.t - G.ot > .3) start(STG.space); else if (G.mode === 'pause') pause(false); }
  });
  addEventListener('keyup', e => { if (CTL.held.delete(e.code)) syncDir(); }); addEventListener('blur', () => { letGo(); if (!MP.on) pause(true); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { letGo(); if (!MP.on) pause(true); } G.last = 0; });

  /* 화면 터치: 버튼 방식이면 누른 쪽 절반, 밀기 방식이면 처음 누른 곳에서 민 거리 */
  const st = $('stage'), half = x => x < innerWidth / 2 ? 'l' : 'r', btn = () => CTL.dev === 'touch' && CTL.how === 'btn';
  st.addEventListener('pointerdown', e => {
    if (G.mode === 'crash') secret(half(e.clientX)); if (btn() && (G.mode === 'play' || G.mode === 'crash')) { CTL.pads.delete(e.pointerId); CTL.pads.set(e.pointerId, half(e.clientX)); IN.drag = null; syncDir(); } else if (G.mode === 'play') { IN.drag = { id: e.pointerId, x: e.clientX }; IN.st = 0; } else return;
    try { st.setPointerCapture(e.pointerId); } catch { }
  });
  st.addEventListener('pointermove', e => {
    if (CTL.pads.has(e.pointerId)) { const o = CTL.pads.get(e.pointerId), x = e.clientX / innerWidth, n = o === 'l' ? (x > .54 ? 'r' : 'l') : x < .46 ? 'l' : 'r'; if (n !== o) { CTL.pads.set(e.pointerId, n); syncDir(); } return; }
    const d = IN.drag; if (!d || d.id !== e.pointerId) return; const w = clamp(innerWidth * .13, 46, 90); let q = (e.clientX - d.x) / w; if (abs(q) > 1) { d.x = e.clientX - sign(q) * w; q = sign(q); } IN.st = q;
  });
  for (const n of ['pointerup', 'pointercancel']) st.addEventListener(n, e => { if (CTL.pads.delete(e.pointerId)) syncDir(); if (IN.drag && IN.drag.id === e.pointerId) { IN.drag = null; IN.st = 0; } }); st.addEventListener('contextmenu', e => e.preventDefault());

  $('go').onclick = () => start(false); $('again').onclick = () => start(STG.space); $('home').onclick = () => start(false); $('resume').onclick = () => pause(false); $('bP').onclick = () => pause(G.mode === 'play');
  const mute = () => { $('wv').setAttribute('d', SND.on ? 'M15.5 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11' : 'M16 9.500l5 5M21 9.500l-5 5'); $('bS').setAttribute('aria-label', SND.on ? '소리 끄기' : '소리 켜기'); if (SND.g) SND.g.gain.value = SND.on ? .8 : 0; }; SND.on = store.get('mute') !== '1'; mute(); $('bS').onclick = () => { SND.on = !SND.on; store.set('mute', SND.on ? '0' : '1'); mute(); $('bS').blur(); };

  for (const e of document.querySelectorAll('[data-kick]')) e.addEventListener('pointerdown', ev => { ev.preventDefault(); if (MP.on) act(seat(MP.me)); });

  /* 설정 창 */
  for (const e of document.querySelectorAll('[data-set]')) e.onclick = () => openSet(e); $('sOk').onclick = closeSet; $('kRe').onclick = () => { CTL.keys = key0(); CTL.wait = null; store.set('keys', JSON.stringify(CTL.keys)); keyMsg('처음 키로 되돌렸어요.'); showCtl(); };
  $('set').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const { dev, how, k } = b.dataset; if (dev) { CTL.dev = dev; CTL.wait = null; store.set('dev', dev); keyMsg(); } else if (how) { CTL.how = how; store.set('how', how); } else if (k) { CTL.wait = CTL.wait === k ? null : k; keyMsg(CTL.wait ? `${k[0] === 'k' ? '발차기로' : KN[k[0]] + '으로'} 쓸 키를 누르세요. Esc는 취소.` : ''); } else return; showCtl(); });
  addEventListener('resize', resize); showCtl();
}
