'use strict';
/* 여럿이 타기: 최대 4명 탈락전. 마지막까지 안 부딪힌 사람이 이긴다.
   - 장애물 배치는 같은 씨앗(seed)으로 기기마다 똑같이 만든다
   - 자기 썰매는 자기 기기가 계산하고, AI와 순위는 방장 기기가 맡는다
   - 방장은 1초에 20번 모두의 상태를 모아 보낸다 */
const MPV = 1, TICK = .05, NAMES = ['호떡', '군고구마', '어묵', '귤', '핫팩', '눈사람', '찐빵', '유자차', '귀마개', '벙어리장갑'];
const KICK = { reach: 2.2, len: 1.7, from: .05, to: .28, cool: 1.2 };          // 발차기: 옆으로 2.2m, 앞뒤로 1.7m
const BOTS = [{ w: .1, k: .22, hunt: .08, d: .5 }, { w: .045, k: .5, hunt: .2, d: .35 }, { w: .015, k: 1.1, hunt: .4, d: .2 }];          // w 실수, k 발차기, hunt 쫓아가기, d 둔함
Object.assign(MP, { role: null, net: null, code: '', slots: [null, null, null, null], me: 0, lv: 1, minS: 0, rtt: .08, ui: null, name: '', end: 0 });
const r2 = x => Math.round(x * 100) / 100, num = x => Number.isFinite(x) ? x : 0, cleanName = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 8) || NAMES[floor(Math.random() * NAMES.length)];
const seat = i => MP.ps[i], alive = () => MP.ps.filter(e => e && !e.dead);

/* ---------- 경기 시작과 정리 ---------- */
function mpBegin(c) {
  initSound(); mpShow(null); mpMenu(false); if (SP.ready) setStage(false); mpClean(); for (const id of ['title', 'over', 'mpEnd']) $(id).classList.add('hide');
  MP.on = true; MP.T = c.T; MP.minS = 0; MP.deadN = 0; MP.deadT = 0; MP.sendT = 0; MP.pingT = 0; MP.end = 0; MP.cnt = 9; MP.live = true;
  F = P; BODY.list.length = 0; O.s = 0; GEN.R = rng(c.seed); resetGen(); P.slot = MP.me; dressRig(ME, MP.me); seatRig(ME); const n = c.slots.filter(Boolean).length; let k = 0;
  MP.ps = c.slots.map((s, i) => { if (!s) return null; const me = i === MP.me, e = { slot: i, name: s.name, bot: !!s.bot, own: me ? 'me' : s.bot && MP.role !== 'guest' ? 'bot' : 'net', p: me ? P : { slot: i }, rig: me ? ME : makeRig(i), dead: null, order: 0, kills: 0, net: null, kh: new Set(), hit: {}, ai: { row: -1, off: 0, m: 0, hunt: 0 } }; if (!me) RIGS.push(e.rig); resetPlayer(e.p, (k++ - (n - 1) / 2) * 2.4); return e; });
  TRAIL.pts.length = 0; chunks.forEach(q => q.idx = -99); updateChunks(0, true); G.day0 = [0, .14, .36, .47][c.seed % 4]; G.mode = 'play'; G.hit = null; G.pt = 0; Object.assign(camS, { k: 1, u: P.u, h: 0, sh: 0, dip: 0, dipv: 0 }); IN.st = 0; IN.drag = null; $('pop').textContent = '';
  document.body.classList.add('mp'); $('hud').classList.remove('hide'); $('bP').classList.remove('hide'); $('tags').replaceChildren(...MP.ps.filter(e => e && e.own !== 'me').map(e => { const d = document.createElement('div'); d.textContent = e.name; d.style.setProperty('--c', SUITS[e.slot][4]); e.tag = d; return d; })); mpHud(); G.last = 0;
}
function mpClean() {
  for (const e of MP.ps) if (e && e.rig !== ME) dropRig(e.rig); RIGS.length = 1; MP.ps = []; MP.on = false; GEN.R = Math.random; P.slot = 0; P.body = null; BODY.list.length = 0; dressRig(ME, 0); F = P; document.body.classList.remove('mp'); $('tags').replaceChildren();
}
/* 시작 화면으로 */
function toTitle() { mpClean(); if (SP.ready) setStage(false); seatRig(ME); O.s = 0; resetGen(); resetPlayer(); TRAIL.pts.length = 0; chunks.forEach(q => q.idx = -99); updateChunks(0, true); G.day0 = 0; G.mode = 'title'; Object.assign(camS, { k: 0, u: 0, h: 0, sh: 0, roll: 0 }); for (const id of ['hud', 'over', 'mpEnd', 'bP']) $(id).classList.add('hide'); $('title').classList.remove('hide'); showCtl(); }

/* ---------- 한 프레임 ---------- */
function mpStep(dt) {
  const T0 = MP.T; MP.T += dt; const live = alive(); mpNet(dt);
  if (MP.T < 0) { const n = ceil(-MP.T); if (n < MP.cnt && n <= 3) { MP.cnt = n; pop(String(n), 1); SFX.count(); } return; } if (T0 < 0) { pop('출발'); SFX.go(); }
  let L = -1e9, m = 1e9; for (const e of live) { L = max(L, e.p.s); m = min(m, e.p.s); } MP.minS = live.length ? m : F.s; const rp = ramps();
  for (const e of live) {
    const p = e.p; if (e.own === 'net') { follow(e, dt); continue; } p.mul = 1 + clamp((L - p.s) * .03, 0, .18);          // 뒤처지면 조금 빨라져서 늘 나란히 달린다
    const st = e.own === 'me' ? IN.st : botThink(e, live, dt), n = max(1, ceil(dt * 90), ceil(p.v * dt / .45)); for (let i = 0; i < n; i++) { stepPlayer(p, st, dt / n, rp); const a = checkHit(p); if (a) { fall(e, a.k, a); break; } }
  }
  for (const e of live) if (e.own !== 'net' && !e.dead) { for (const o of live) if (o !== e && !o.dead) ram(e, o); kickOut(e, live); }
  if (P.dead) { MP.deadT += dt; G.ct = MP.deadT; if (MP.deadT > 1.7) watch(); }
  if (MP.role !== 'guest' && MP.live) { const now = alive(), hum = now.some(e => !e.bot); if (now.length <= 1) MP.end = MP.end || MP.T + 1.3; else if (!hum) MP.end = MP.end || MP.T + 2.2; if (MP.end && MP.T > MP.end) finish(); }
}
/* 경기가 끝나면 남은 썰매는 천천히 멈춘다 */
function mpCoast(dt) { for (const e of alive()) { const p = e.p; p.v = damp(p.v, 0, 2.6, dt); p.vu = damp(p.vu, 0, 5, dt); p.s += p.v * dt; p.u = clamp(p.u + p.vu * dt, -STG.lim, STG.lim); p.y = ground(p.s, p.u); p.air = 0; } }
/* 다른 기기 썰매: 마지막 소식에서 지금 위치를 짐작해 부드럽게 따라간다 */
function follow(e, dt) {
  const p = e.p, n = e.net; p.kickT += dt; p.stun = max(0, p.stun - dt); if (!n) { p.v += (vAcc(p.v) + (p.v < 11 ? 9 : 0)) * dt; p.s += p.v * dt; p.y = ground(p.s, p.u); return; }
  const age = clamp(MP.T - n.T, 0, .45), ts = n.s + n.v * n.mul * age, tu = clamp(n.u + n.vu * min(age, .22), -STG.lim, STG.lim); p.v = n.v; p.vu = damp(p.vu, n.vu, 14, dt); p.s += n.v * n.mul * dt; p.u += p.vu * dt; p.s = abs(ts - p.s) > 9 ? ts : damp(p.s, ts, 9, dt); p.u = abs(tu - p.u) > 5 ? tu : damp(p.u, tu, 11, dt); p.h = damp(p.h || 0, n.h, 14, dt); p.y = ground(p.s, p.u) + p.h; p.air = p.h > .3 ? 1 : 0;
}
const high = p => p.y - ground(p.s, p.u);

/* ---------- 들이박기와 발차기 ---------- */
/* 몸통끼리 부딪히면 서로 다가오던 만큼 상대를 밀어낸다. 세게 들이박은 쪽은 멈추고 받힌 쪽이 튕겨 나간다 */
function ram(e, o) {
  const p = e.p, q = o.p, ds = q.s - p.s, du = q.u - p.u, W = 1.05; if (abs(ds) > 1.75 || abs(du) > W || abs(high(q) - high(p)) > 1.1) return;
  const sg = abs(du) < .04 ? (o.slot > e.slot ? 1 : -1) : sign(du), both = o.own !== 'net'; p.u -= sg * (W - abs(du)) * .5; if (both) q.u += sg * (W - abs(du)) * .5;
  if ((e.hit[o.slot] || -9) > MP.T - .3) return; const ap = max(0, p.vu * sg), aq = max(0, -q.vu * sg); if (ap + aq < 1.2) return; e.hit[o.slot] = MP.T; if (both) o.hit[e.slot] = MP.T;
  const push = (z, dir, by, own, other) => { z.p.vu = dir * (other * 1.25 + 1.4) - (own > other ? dir * own * .15 : 0); if (other > 3) { z.p.stun = max(z.p.stun, .12 + other * .025); z.p.by = by; z.p.byT = MP.T; } }; push(e, -sg, o.slot, ap, aq); if (both) push(o, sg, e.slot, aq, ap); else if (ap > 3) o.p.stun = max(o.p.stun, .2);
  thud(e, o, (ap + aq) / 12);
}
function thud(e, o, f) { const x = (e.rig.g.position.x + o.rig.g.position.x) / 2, g = e.rig.g.position, me = e.own === 'me' || o.own === 'me'; for (let i = 0; i < 10; i++) puff(x + rnd(-.3, .3), g.y + rnd(.1, .8), g.z + rnd(-.6, .6), rnd(-3, 3), rnd(.5, 3), -e.p.v * .5 + rnd(-2, 2), rnd(.4, .8), .12, .8, .55); if (me) { SFX.bump(min(1, f)); camS.sh = max(camS.sh, clamp(f, .3, 1)); } }
function kick(e) { const p = e.p; if (!MP.on || !e || e.dead || p.cd > 0 || MP.T < 0 || G.mode !== 'play') return; p.kickT = 0; p.cd = KICK.cool; e.kh.clear(); if (e.own === 'me') SFX.kick(); tell({ t: 'k', i: e.slot }); }
function kickOut(e, live) {
  const p = e.p; if (p.kickT < KICK.from || p.kickT > KICK.to) return;
  for (const o of live) { if (o === e || o.dead || e.kh.has(o.slot)) continue; const q = o.p, ds = q.s - p.s, du = q.u - p.u; if (abs(ds) > KICK.len || abs(du) > KICK.reach || abs(high(q) - high(p)) > 1.3) continue; e.kh.add(o.slot); const dir = du >= 0 ? 1 : -1, pow = 7.2 + p.v * .065; p.vu -= dir * 2.4; thud(e, o, .8); if (o.own === 'net') { o.p.stun = .4; tell({ t: 'h', to: o.slot, d: dir, w: r2(pow), by: e.slot }); } else shoved(o, dir, pow, e.slot); }
}
function shoved(o, dir, pow, by) { const p = o.p; if (o.dead || MP.T - p.hitT < .45) return; p.hitT = MP.T; p.vu = dir * pow; p.stun = .42; p.by = by; p.byT = MP.T; if (o.own === 'me') { SFX.bump(1); camS.sh = max(camS.sh, 1); G.flash = calm ? 0 : .1; if (seat(by)) pop(`${seat(by).name}한테 차였어요`); } }

/* ---------- 탈락, 관전, 결과 ---------- */
function fall(e, k, a, by) {
  if (e.dead) return; const p = e.p, mine = e.own !== 'net'; if (mine) { by = MP.T - p.byT < 2.8 && p.by !== null ? p.by : -1; tell({ t: 'x', i: e.slot, k, by, s: r2(p.s) }); } e.dead = p.dead = k; e.order = ++MP.deadN;
  const who = by >= 0 && by !== e.slot ? seat(by) : null; if (who) who.kills++; if (k === 'leave') e.rig.g.visible = false; else { throwRig(e.rig, p, k, a); if (abs(p.s - F.s) < 60) SFX.crash(k); }
  if (e.own === 'me') { MP.deadT = 0; camS.sh = calm ? 0 : 1.4; G.flash = calm ? 0 : .35; pop(who ? `${who.name} 때문에 탈락` : '탈락'); } else pop(k === 'leave' ? `${e.name} 나감` : who ? (who.own === 'me' ? `${e.name} 탈락시켰어요` : `${who.name}, ${e.name} 탈락시킴`) : `${e.name} 탈락`, who?.own === 'me' ? 0 : 1); mpHud();
}
function watch() { const c = MP.ps.find(e => e && e.p === F); if (F !== P && c && !c.dead) return; const a = alive().sort((x, y) => x.bot - y.bot || y.p.s - x.p.s)[0]; if (!a) return; F = a.p; TRAIL.pts.length = 0; Object.assign(camS, { u: F.u, h: F.y + SL * F.s, roll: 0, k: 1 }); mpHud(); }
function mpHud() { const n = alive().length, w = F !== P && MP.ps.find(e => e && e.p === F); $('hM').textContent = w ? `${n}명 남음, ${w.name} 보는 중` : `${n}명 남음`; }
function finish() { MP.live = false; const a = alive().sort((x, y) => y.p.s - x.p.s), d = MP.ps.filter(e => e && e.dead).sort((x, y) => y.order - x.order), rank = [...a, ...d].map(e => [e.slot, r2(e.p.s), e.kills]); tell({ t: 'E', r: rank }); showEnd(rank); sendRoom(); }
function showEnd(rank) {
  MP.live = false; G.mode = 'mpover'; letGo(); const me = rank.findIndex(r => r[0] === MP.me), row = ([i, s, k], n) => { const e = seat(i), li = document.createElement('li'); li.style.setProperty('--c', SUITS[i][4]); if (i === MP.me) li.className = 'me'; for (const [c, t] of [['n', n + 1], ['w', e ? e.name : ''], ['b', k ? `${k}명 탈락시킴` : ''], ['d', `${fmt(s)} m`]]) { const x = document.createElement('span'); x.className = c; x.textContent = t; li.append(x); } return li; };
  $('eT').textContent = me === 0 ? '1등' : `${rank.length}명 중 ${me + 1}등`; $('eL').replaceChildren(...rank.map(row)); const g = MP.role === 'guest'; $('eGo').hidden = $('eRoom').hidden = g; $('eMsg').textContent = g ? '방장이 시작하면 바로 다시 출발해요.' : ''; mpMenu(false); $('mpEnd').classList.remove('hide'); $('hud').classList.add('hide'); $('bP').classList.add('hide'); document.body.classList.remove('mp'); if (me === 0) SFX.win(); setTimeout(() => G.mode === 'mpover' && (g ? $('eOut') : $('eGo')).focus({ preventScroll: true }), 420);
}

/* ---------- AI ---------- */
function botThink(e, live, dt) {
  const p = e.p, A = e.ai, B = BOTS[MP.lv], r = GEN.rows.find(q => q[0] > p.s + .6); if (!r) return 0;
  if (A.row !== r[0]) { A.row = r[0]; { const n = live.length, q = n > 1 ? live.indexOf(e) / (n - 1) * 2 - 1 : 0; A.off = clamp(q + rnd(-.35, .35), -1, 1) * max(.3, r[2] - .9) * .9; } if (Math.random() < B.w * (.3 + p.v / 42)) A.off += (Math.random() < .5 ? -1 : 1) * (r[2] + rnd(.2, 1.6)); }          // 가끔 길을 잘못 고른다. 빨라질수록 자주
  let t = r[1] + A.off, near = null, bd = 9; const mad = clamp((MP.T - 5) / 30, .12, 1); if ((A.m -= dt) <= 0) { A.m = rnd(.6, 2); A.hunt = Math.random() < B.hunt * mad; } for (const o of live) if (o !== e && !o.dead && abs(o.p.s - p.s) < 2 && abs(o.p.u - p.u) < bd) { near = o; bd = abs(o.p.u - p.u); }
  if (near) { if (bd < KICK.reach - .15 && p.cd <= 0 && Math.random() < B.k * mad * dt) kick(e); if (A.hunt && bd < 5 && (r[0] - p.s) / max(p.v, 8) > .8) t = near.p.u; }
  const er = t - p.u - p.vu * .17; return abs(er) < B.d * .4 ? 0 : clamp(er * 1.1, -1, 1);
}

/* ---------- 겉모습: 다른 썰매와 이름표 ---------- */
const _tv = new THREE.Vector3();
function mpPose(dt, rp) {
  for (const e of MP.ps) { if (!e || e.own === 'me') continue; const p = e.p, g = e.rig.g; if (!e.dead) { poseRig(e.rig, p, dt, rp); if (!p.air && MP.T > 0 && Math.random() < dt * (10 + abs(p.vu) * 6)) puff(g.position.x + rnd(-.3, .3), g.position.y + .05, g.position.z + .5, p.vu * .4 + rnd(-1, 1), rnd(.5, 2), -p.v * .55, rnd(.4, .8), .12, 1.1, .45); }
    e.rig.scarf.tick(G.t + e.slot * 3, e.dead ? 8 : max(p.v, 10), p.vu * .06); const t = e.tag; if (!t) continue; _tv.set(g.position.x, g.position.y + 1.85, g.position.z).project(cam); const on = !e.dead && G.mode === 'play' && _tv.z < 1 && abs(_tv.x) < 1.1 && abs(p.s - F.s) < 70 && p !== F; t.style.display = on ? '' : 'none'; if (on) t.style.transform = `translate(${(_tv.x * .5 + .5) * innerWidth | 0}px,${(.5 - _tv.y * .5) * innerHeight | 0}px) translate(-50%,-100%)`; }
  const c = P.dead ? 0 : floor((1 - clamp(P.cd / KICK.cool, 0, 1)) * 40) / 40; if (c !== MP.kc) $('kicks').style.setProperty('--c', MP.kc = c);
}

/* ---------- 주고받기 ---------- */
const packet = e => { const p = e.p; return [e.slot, r2(MP.T), r2(p.s), r2(p.u), r2(high(p)), r2(p.v), r2(p.vu), r2(p.mul)]; };
const unpack = a => ({ T: num(a[1]), s: num(a[2]), u: num(a[3]), h: num(a[4]), v: num(a[5]), vu: num(a[6]), mul: num(a[7]) || 1 });
/* 방장은 모두에게, 참가자는 방장에게 */
function tell(m, but) { if (!MP.net) return; if (MP.role === 'host') { for (const s of MP.slots) if (s && s.cid && s.cid !== but) MP.net.send(s.cid, m); } else if (MP.role === 'guest') MP.net.send(m); }
function mpNet(dt) {
  if (!MP.net) return; if ((MP.sendT -= dt) <= 0) { MP.sendT = TICK; if (MP.role === 'host') tell({ t: 'S', T: r2(MP.T), d: MP.ps.filter(e => e && !e.dead).map(e => e.own === 'net' ? e.raw : packet(e)).filter(Boolean) }); else if (!P.dead) MP.net.send({ t: 's', d: packet(seat(MP.me)) }); }
  if (MP.role === 'guest' && (MP.pingT -= dt) <= 0) { MP.pingT = 1.5; MP.net.send({ t: 'p', c: performance.now() }); }
  if (MP.role === 'host') for (const e of MP.ps) if (e && e.own === 'net' && !e.dead && !e.bot && MP.T > 6 && MP.T - (e.net ? e.seen : 0) > 6) { fall(e, 'leave', null, -1); tell({ t: 'x', i: e.slot, k: 'leave', by: -1, s: r2(e.p.s) }); }
}
function onGame(m, from) {                                      // 경기 중 소식(방장과 참가자 공통). from: 보낸 사람 자리(방장이 받을 때)
  const host = MP.role === 'host'; if (!MP.on || !MP.ps.length) return; const i = host ? from : m.i, e = Number.isInteger(i) ? seat(i) : null;
  if (m.t === 'k') { if (e && e.own === 'net' && !e.dead) { e.p.kickT = 0; e.p.cd = KICK.cool; if (host) tell({ t: 'k', i }, MP.slots[i]?.cid); } }
  else if (m.t === 'h') { const o = Number.isInteger(m.to) ? seat(m.to) : null, by = host ? from : num(m.by); if (!o || o.dead) return; const d = m.d > 0 ? 1 : -1, w = clamp(num(m.w), 0, 22); if (o.own !== 'net') shoved(o, d, w, by); else if (host) MP.net.send(MP.slots[m.to]?.cid, { t: 'h', to: m.to, d, w, by }); }
  else if (m.t === 'x') { if (e && e.own === 'net' && !e.dead) { const k = m.k === 'leave' || TYPES[m.k] ? m.k : 'fish', by = Number.isInteger(m.by) ? m.by : -1; if (Number.isFinite(m.s) && abs(m.s - e.p.s) < 30) e.p.s = m.s; if (host) tell({ t: 'x', i, k, by, s: m.s }, MP.slots[i]?.cid); fall(e, k, null, by); } }
}

/* ---------- 방 ---------- */
const say = (t, bad) => { for (const id of ['mpMsg', 'rmMsg']) { $(id).textContent = t || ''; $(id).classList.toggle('bad', !!bad); } };
function mpShow(ui) { MP.ui = ui; document.body.classList.toggle('setting', !!ui); $('mp').classList.toggle('hide', !ui); $('mpHome').hidden = ui !== 'home'; $('mpRoom').hidden = ui !== 'room'; if (ui) letGo(); if (ui === 'room') drawRoom(); }
const myName = () => { const n = cleanName($('mpName').value); $('mpName').value = MP.name = n; store.set('name', n); return n; };
function leaveRoom(msg) { const n = MP.net; MP.net = null; if (n) try { n.close(); } catch { } MP.role = null; MP.code = ''; MP.slots = [null, null, null, null]; $('mpq').classList.add('hide'); if (MP.on || G.mode === 'mpover') toTitle(); mpShow('home'); say(msg, !!msg); busy(false); }
const busy = on => { for (const id of ['mpMake', 'mpJoin', 'mpSolo']) $(id).disabled = on; };
function makeRoom(solo) {
  const name = myName(); MP.slots = [{ name }, null, null, null]; MP.me = 0; say(); if (solo) { MP.role = 'solo'; for (const i of [1, 2, 3]) setBot(i, true); return mpShow('room'); }
  busy(true); say('방 만드는 중'); MP.role = 'host'; const n = MP.net = NET.host(), mine = f => (...a) => MP.net === n && f(...a);
  n.on('stage', mine(t => say(t))).on('open', mine(c => { MP.code = c; busy(false); say(); mpShow('room'); })).on('error', mine(t => leaveRoom(t)))
    .on('data', mine((cid, m) => { if (!m || typeof m !== 'object') return; const i = MP.slots.findIndex(s => s && s.cid === cid);
      if (m.t === 'hi') { if (i >= 0) return; if (m.v !== MPV) return n.kick(cid, { t: 'no', why: '게임 버전이 달라요. 둘 다 새로고침해 주세요' }); let j = MP.slots.findIndex(s => !s); if (j < 0) j = MP.slots.findIndex((s, q) => s && s.bot && !(MP.on && seat(q))); if (j < 0) return n.kick(cid, { t: 'no', why: MP.on && MP.slots.some(s => s && s.bot) ? '경기 중이에요. 끝나면 다시 들어와 주세요' : '방이 꽉 찼어요' }); MP.slots[j] = { name: cleanName(m.name), cid }; SFX.mile(); return sendRoom(); }
      if (i < 0) return; if (m.t === 'p') return n.send(cid, { t: 'q', c: m.c }); if (m.t === 's') { const e = MP.on && seat(i); if (e && e.own === 'net' && Array.isArray(m.d) && m.d.length === 8) { m.d[0] = i; e.raw = m.d; e.net = unpack(m.d); e.seen = MP.T; } return; } onGame(m, i); }))
    .on('leave', mine(cid => { const i = MP.slots.findIndex(s => s && s.cid === cid); if (i < 0) return; const e = MP.on && seat(i); MP.slots[i] = null; if (e && !e.dead && MP.live) { fall(e, 'leave', null, -1); tell({ t: 'x', i, k: 'leave', by: -1, s: r2(e.p.s) }); } sendRoom(); }));
}
function joinRoom(code) {
  const name = myName(); code = String(code).replace(/\D/g, ''); if (code.length !== 4) return say('방 코드 숫자 4자리를 넣어 주세요', 1); busy(true); say('들어가는 중'); MP.role = 'guest'; const n = MP.net = NET.guest(code), mine = f => (...a) => MP.net === n && f(...a);
  n.on('stage', mine(t => say(t))).on('peer', mine(() => { MP.code = code; n.send({ t: 'hi', v: MPV, name }); })).on('error', mine(t => leaveRoom(t))).on('close', mine(() => leaveRoom('방장이 나가서 방이 닫혔어요')))
    .on('data', mine(m => { if (!m || typeof m !== 'object') return;
      if (m.t === 'no') return leaveRoom(String(m.why).slice(0, 60));
      if (m.t === 'L') { MP.slots = m.p.slice(0, 4).map(s => s && { name: cleanName(s[0]), bot: !!s[1] }); MP.me = clamp(num(m.me), 0, 3); MP.lv = clamp(num(m.lv), 0, 2); MP.busyGame = !!m.run; busy(false); if (MP.on && MP.live || G.mode === 'mpover') return; say(m.run ? '지금 경기 중이에요. 끝나면 같이 출발해요.' : ''); return mpShow('room'); }
      if (m.t === 'G') { MP.me = clamp(num(m.me), 0, 3); const slots = m.p.slice(0, 4).map(s => s && { name: cleanName(s[0]), bot: !!s[1] }); if (!slots[MP.me]) return; return mpBegin({ seed: num(m.seed) >>> 0, slots, T: num(m.T) + MP.rtt / 2 }); }
      if (m.t === 'q') { MP.rtt = lerp(MP.rtt, clamp((performance.now() - num(m.c)) / 1000, 0, 1), .4); return; } if (!MP.on) return;
      if (m.t === 'S') { const T = num(m.T) + MP.rtt / 2, d = T - MP.T; MP.T += abs(d) > .5 ? d : d * .06; for (const a of m.d || []) { const e = Array.isArray(a) && a.length === 8 && seat(a[0]); if (e && e.own === 'net') { const q = unpack(a); if (!e.net || q.T >= e.net.T) e.net = q; } } return; }
      if (m.t === 'E') { const r = (m.r || []).filter(q => Array.isArray(q) && seat(q[0])).map(q => [q[0], num(q[1]), num(q[2])]); return showEnd(r); } onGame(m); }));
}
const roomList = () => MP.slots.map(s => s && [s.name, s.bot ? 1 : 0]);
function sendRoom() { if (MP.role === 'host') MP.slots.forEach((s, i) => s && s.cid && MP.net.send(s.cid, { t: 'L', p: roomList(), me: i, lv: MP.lv, run: MP.on && MP.live })); if (MP.ui === 'room') drawRoom(); }
function setBot(i, on) { if (MP.slots[i] && !MP.slots[i].bot) return; const used = MP.slots.map(s => s && s.name); MP.slots[i] = on ? { name: NAMES.filter(n => !used.includes(n))[floor(Math.random() * (NAMES.length - 4))] || NAMES[i], bot: true } : null; }
function drawRoom() {
  const boss = MP.role !== 'guest', solo = MP.role === 'solo', n = MP.slots.filter(Boolean).length; $('rmH').textContent = solo ? 'AI랑 연습' : '방 코드'; $('rmCode').textContent = MP.code; $('rmCode').hidden = $('rmLink').hidden = solo; $('rmLv').hidden = !boss || !MP.slots.some(s => s && s.bot);
  $('rmL').replaceChildren(...MP.slots.map((s, i) => { const li = document.createElement('li'); li.style.setProperty('--c', SUITS[i][4]); if (!s) li.className = 'no'; const a = document.createElement('span'); a.className = 'w'; a.textContent = s ? s.name : '빈자리'; const b = document.createElement('span'); b.className = 'b'; b.textContent = !s ? '' : i === MP.me ? '나' : s.bot ? 'AI' : i === 0 ? '방장' : ''; li.append(a, b); if (boss && i && (!s || s.bot)) { const x = document.createElement('button'); x.textContent = s ? 'AI 빼기' : 'AI 넣기'; x.onclick = () => { setBot(i, !s); sendRoom(); if (solo) drawRoom(); }; li.append(x); } return li; }));
  for (const e of $('rmLv').querySelectorAll('[data-lv]')) e.setAttribute('aria-checked', +e.dataset.lv === MP.lv); $('rmGo').hidden = !boss; $('rmGo').disabled = n < 2; $('rmRule').textContent = `마지막까지 안 부딪힌 사람이 이겨요. ${CTL.dev === 'touch' ? '발차기 버튼' : keyName(CTL.keys.k[0]) + ' 키'}로 양옆을 걷어차고, 몸으로 들이박을 수도 있어요.`;
}
function launch() { if (MP.role === 'guest' || MP.slots.filter(Boolean).length < 2) return; const seed = floor(Math.random() * 4e9), p = roomList(); if (MP.role === 'host') MP.slots.forEach((s, i) => s && s.cid && MP.net.send(s.cid, { t: 'G', seed, p, me: i, T: -3.4 })); MP.me = 0; mpBegin({ seed, slots: MP.slots.map(s => s && { name: s.name, bot: !!s.bot }), T: -3.4 }); }
function mpMenu(on) { $('mpq').classList.toggle('hide', !on); if (on) setTimeout(() => $('qStay').focus({ preventScroll: true }), 60); else document.activeElement?.blur?.(); }

function bindMulti() {
  $('mpName').value = store.get('name') || ''; const online = typeof NET !== 'undefined'; $('mpNet').hidden = !online; $('mpOff').hidden = online;
  $('mpOpen').onclick = () => { if (G.mode !== 'title') return; say(); mpShow('home'); }; $('mpX').onclick = () => { mpShow(null); if (G.mode === 'title') document.activeElement?.blur?.(); }; $('mpMake').onclick = () => makeRoom(false); $('mpSolo').onclick = () => makeRoom(true); $('mpF').onsubmit = e => { e.preventDefault(); joinRoom($('mpCode').value); };
  $('rmOut').onclick = $('eOut').onclick = () => leaveRoom(); $('rmGo').onclick = $('eGo').onclick = launch; $('eRoom').onclick = () => { toTitle(); mpShow('room'); sendRoom(); }; $('qStay').onclick = () => mpMenu(false); $('qOut').onclick = () => leaveRoom();
  $('rmLv').addEventListener('click', e => { const b = e.target.closest('[data-lv]'); if (b) { MP.lv = +b.dataset.lv; sendRoom(); drawRoom(); } });
  $('rmLink').onclick = async () => { const u = `${location.origin}${location.pathname}?room=${MP.code}${NET.isLocal() ? '&local' : ''}`; try { await navigator.clipboard.writeText(u); $('rmLink').textContent = '복사했어요'; } catch { $('rmLink').textContent = u; } setTimeout(() => $('rmLink').textContent = '초대 링크 복사', 2200); };
  /* 창을 가려도 경기 시간은 실제대로 흐른다 */
  setInterval(() => { if (!MP.on || !document.hidden) return; const n = performance.now(); let el = min(1.5, (n - (MP.clk || n)) / 1000); MP.clk = n; while (el > .001) { const d = min(.05, el); update(d); el -= d; } }, 100); addEventListener('pagehide', () => { try { MP.net?.close(); } catch { } });
  const room = new URLSearchParams(location.search).get('room'); if (room && online) { $('mpCode').value = room.replace(/\D/g, '').slice(0, 4); mpShow('home'); say(`${$('mpCode').value} 방에 초대받았어요. 이름을 정하고 들어가세요.`); }
}
