'use strict';
/* 물리, 장애물 배치, 카메라, 화면 표시 */
const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion:reduce)').matches, coarse = matchMedia('(pointer:coarse)').matches;
const store = { get: k => { try { return localStorage.getItem('sled.' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('sled.' + k, v); } catch { } } };
const G = { mode: 'load', t: 0, best: +store.get('best') || 0, best2: +store.get('best2') || 0, seq: '', q: 1, loop: true }, P = { slot: 0 }, IN = { l: 0, r: 0, st: 0, drag: null };
let F = P;                                             // 카메라와 세상이 따라가는 사람(보통은 나, 관전 중에는 다른 사람)
const vAcc = v => .5 * exp(-(v - 11) / 42) + .16;      // 가속은 줄어들어도 절대 0이 되지 않는다
const VT = []; { let v = 11, s = 0, n = 0; while (n < 900) { if (s >= n * 50) { VT.push(v); n++; } const dt = .05; s += v * dt; v += vAcc(v) * dt; } }
const vAt = s => VT[min(VT.length - 1, max(0, floor(s / 50)))];

let R3, cam, post, ME, hero, sledM, riderG, scarf, envs = [];
const camS = { u: 0, h: 0, yaw: 0, roll: 0, k: 0, sh: 0, dip: 0, dipv: 0 };

/* ---------- 장애물 배치: 항상 지나갈 수 있는 길(safe)을 먼저 정하고 나머지를 채운다 ---------- */
const GEN = { act: [], rows: [], next: 0, safe: 0, last: '', q: [], R: Math.random };
/* 멀티에서는 기기마다 같은 배치가 나와야 하므로, 자리만 먼저 정하고 모델은 가까워졌을 때 끼운다 */
const free = k => MP.on || pool[k].find(g => !g.visible), take = k => { const g = pool[k].find(g => !g.visible) || growPool(k); g.visible = true; g.rotation.set(0, 0, 0); g.scale.setScalar(1); if (g.beam) g.beam.visible = g.spot.visible = true; for (const m of g.bases) m.visible = true; return g; };
function put(k, s, u, o = {}) { if (!free(k)) return null; const g = MP.on ? null : take(k), id = GEN.n = (GEN.n || 0) + 1, a = { k, g, id, gone: MP.on && MP.gone.has(id), s, u, u0: u, t: 0, ph: GEN.R() * 6.28, rot: o.rot === undefined ? 0 : o.rot, ...o }; GEN.act.push(a); return a; }
function resetGen() {
  for (const a of GEN.act) if (a.g) a.g.visible = false; GEN.act.length = 0; GEN.rows = [[62, 0, 3], [104, -3, 2.5], [146, 3, 2.5], [186, -3, 2.5]]; GEN.safe = 0; GEN.n = 0; GEN.last = ''; GEN.q.length = 0; if (STG.space) return resetSpaceGen();
  if (MP.on) { GEN.rows = []; GEN.next = 132; GEN.open = { '-1': 0, 1: 0 }; return; }                   // 멀티는 넷이 자리를 잡을 때까지 비워 둔다
  put('dance', 62, -5.6); put('dance', 62, 5.6); put('fish', 104, 4.4, { rot: -.5 }); put('fish', 108, 8.3, { rot: .35 }); put('piano', 146, -5.2, { rot: -.45 }); put('tub', 186, 3.4, { rot: .3 }); put('dance', 190, -8.6);
  put('dance', 126, 10.9); put('fish', 150, 10.7, { rot: -.3 }); put('dance', 120, -10.9); put('fish', 172, -10.7, { rot: .3 }); put('dance', 206, 10.9); GEN.next = 232; GEN.safe = -3; GEN.open = { '-1': 0, 1: 0 };
}
function spawnRow(s) {
  const r = GEN.R, d = 1 - exp(-s / 2600), v = vAt(s), half = lerp(2.7, 1.75, d) + STG.hw - .3 + (MP.on && MP.rule < 2 ? .9 : 0), sp = STG.space ? 1 : undefined, tgap = lerp(1.75, .72, d) * lerp(.85, 1.2, r()) * (MP.on && MP.rule < 2 ? 1.15 : 1), gap = max(20, v * tgap);
  const latV = (8 + v * .2) * .5, sh = min(11, latV * tgap); const far = STG.inn - half - .05, n0 = GEN.act.length; GEN.safe = clamp(GEN.safe + (r() * 2 - 1) * sh, -far, far); const S = GEN.safe, L = S - half + HALF, Rm = HALF - (S + half);      // 양쪽 남는 폭
  const ok = Object.keys(TYPES).filter(k => TYPES[k].space === sp && !(MP.on && k === 'ball') && TYPES[k].from <= s && free(k) && !TYPES[k].ramp && k !== GEN.last), pick = () => ok[floor(r() * ok.length)], any = [];
  const sideOf = need => { const a = L > need * 2, b = Rm > need * 2; if (!a && !b) return 0; return a && b ? (r() < L / (L + Rm) ? -1 : 1) : a ? -1 : 1; }, range = (sd, need) => sd < 0 ? [-HALF + need * .6, S - half - need] : [S + half + need, HALF - need * .6];
  const place = (k, sd, ds = 0) => {
    const T = TYPES[k], [a, b] = range(sd, T.need); if (b < a) return false;
    if (T.move) {
      if (k === 'penguin' || k === 'spen') { const n = 3 + floor(r() * 3), dir = r() < .5 ? -1 : 1, w = 1.6 + r() * 1.4; for (let i = 0; i < n; i++) put(k, s + ds + (r() - .5) * .8, 0, { lo: a, hi: b, w, dir, ph: i * 1.35 }); }
      else put(k, s + ds, lerp(a, b, r()), { lo: a, hi: b, w: k === 'ufo' ? .75 + d * .5 : k === 'ball' ? .5 : .6 + d * .5, run: 0, s0: s + ds, D: v * 1.3 }); return true;
    }
    put(k, s + ds, lerp(a, b, r() < .6 ? (sd < 0 ? 1 - r() * .35 : r() * .35) : r()), { rot: k === 'fish' ? (r() - .5) * 1.5 : k === 'dance' ? (r() - .5) * .8 : (r() - .5) * 1.4 }); return true;
  };
  const roll = r(); let extra = 0;
  const rk = sp ? 'iramp' : 'ramp', wk = sp ? 'aster' : 'fish', fk = sp ? 'crys' : 'dance';
  if (s > 180 && roll < .11 && free(rk) && GEN.last !== rk) {                    // 점프대 + 그 너머의 장애물
    put(rk, s, S); const k = pick(); if (k && k !== 'ufo' && k !== 'dance' && k !== 'hole' && k !== 'crys') { const sd = sideOf(TYPES[k].need); if (sd) place(k, sd, RAMP.l + 6); } GEN.last = rk; extra = v * (sp ? .8 : .5);
  } else if (roll < .3 && s > 120) {                                                     // 붕어빵 울타리
    for (let u = -HALF + .8 + r() * 1.5; u < HALF - .6; u += (sp ? 3.9 : 3.1) + r() * .8) if (abs(u - S) > half + (sp ? 1.45 : 1.25)) put(wk, s + (r() - .5) * 1.6, u, { rot: (r() - .5) * .7 }); GEN.last = wk;
  } else {
    const n = 1 + (r() < .35 + d * .6 ? 1 : 0) + (r() < d * .55 ? 1 : 0); let used = [];
    for (let i = 0; i < n; i++) { const k = pick(); if (!k) break; let sd = sideOf(TYPES[k].need); if (used.includes(sd)) sd = -sd; if (!sd || used.includes(sd)) continue; const T = TYPES[k], [a, b] = range(sd, T.need); if (b < a) continue; if (k === 'ball') { if (i) continue; extra = v * 1.3; } if (place(k, sd, i * 2.5)) { used.push(sd); any.push(k); GEN.last = k; } }
    if (!any.length) { const sd = L > Rm ? -1 : 1; if (free(fk)) place(fk, sd); }
  }
  /* 가장자리에 붙어 가는 길이 연달아 비지 않게 막는다 */
  for (const sd of [-1, 1]) { const u = sd * STG.lim, shut = GEN.act.slice(n0).some(a => !TYPES[a.k].move && TYPES[a.k].cols.some(c => abs(a.u + c[0] - u) < c[2] + STG.hw)); if (shut) GEN.open[sd] = 0; else if (++GEN.open[sd] > 1 || r() < .55) { const k = STG.space ? 'crys' : free('dance') && r() < .6 ? 'dance' : 'fish'; if (put(k, s + (r() - .5) * 2, sd * (k === 'dance' ? 10.95 : k === 'fish' ? 10.75 : 10.85), { rot: (r() - .5) * .6 })) GEN.open[sd] = 0; } }
  GEN.rows.push([s, S, half]); if (GEN.rows.length > 60 && !(MP.on && GEN.rows[20][0] > MP.minS)) GEN.rows.splice(0, 20); GEN.next = s + gap + extra;
}
/* 움직이는 장애물이 지금 있는 자리 */
function moverU(a) { const A = a.hi - a.lo; if (a.k === 'penguin') { const w = max(.1, A), q = (a.t * a.w + a.ph) % (w * 2); return a.lo + (q < w ? q : w * 2 - q); } return (a.lo + a.hi) / 2 + sin(a.t * a.w + a.ph) * A / 2; }
function updateThings(dt, t) {
  for (let i = GEN.act.length - 1; i >= 0; i--) {
    const a = GEN.act[i], T = TYPES[a.k]; let g = a.g; if (a.s < (MP.on ? min(F.s, MP.minS) : F.s) - 16 && !a.hold) { if (g) g.visible = false; GEN.act.splice(i, 1); continue; }
    if (MP.on) { a.t = max(0, MP.T); if (T.move && !a.fly) a.u = moverU(a); if (a.fly && (a.fly.t += dt) > (a.fly.k ? 1.6 : 3) || a.gone && !a.fly || a.s > F.s + 480 || a.s < F.s - 24) { if (g) { g.visible = false; a.g = null; } continue; } }          // 안 보이는 곳은 자리만 계산하고 모델은 돌려준다
    else if (a.s > F.s + 480) { if (g) g.visible = false; continue; } if (!g) g = a.g = take(a.k); g.visible = true; { const lo = a.s - F.s > 60; for (const m of g.lods) m.geometry = lo ? m.lo : m.hi; } if (!MP.on) a.t += dt; let ry = a.rot, rz = 0, lift = 0;
    if (T.space) [ry, rz] = spaceThing(a, g, dt, t);
    else if (a.k === 'penguin') { const span = max(.1, a.hi - a.lo), q = (a.t * a.w + a.ph) % (span * 2), f = q < span ? q : span * 2 - q; if (!a.fly) { a.u = a.lo + f; ry = (q < span ? 1 : -1) * HX; g.body.rotation.z = sin(a.t * 9 + a.ph * 5) * .17; g.body.position.y = abs(sin(a.t * 9 + a.ph * 5)) * .05; } }
    else if (a.k === 'duck') { const m = (a.lo + a.hi) / 2, A = (a.hi - a.lo) / 2; a.u = m + sin(a.t * a.w + a.ph) * A; ry = sin(a.t * a.w + a.ph + 1.2) * .55; rz = cos(a.t * a.w + a.ph) * -.12; g.body.scale.set(1.45, 1.45 * (1 + sin(a.t * 6) * .018), 1.45); if (F.s > a.s - 110 && Math.random() < dt * 22) spray(a.s + rnd(-.6, .6), a.u + rnd(-1, 1), .15, 1); }
    else if (a.k === 'ufo') { const m = (a.lo + a.hi) / 2, A = (a.hi - a.lo) / 2; if (!a.hold) a.u = m + sin(a.t * a.w + a.ph) * A; g.ship.rotation.set(sin(t * 1.3) * .05, 0, -cos(a.t * a.w + a.ph) * .12); g.lights.rotation.y = t * 1.6; g.ship.position.y = 8 + sin(t * 1.7) * .16 + (a.up || 0); g.cow.position.set(sin(t * .8) * .25, 3.3 + sin(t * 1.1) * .5 + (a.hold ? min(3.6, G.ct * 2.6) : 0), cos(t * .7) * .2); g.cow.visible = !(a.hold && G.ct > 1.5); g.cow.rotation.set(t * .5, t * .7, .4); if (!a.hold && F.s > a.s - 120 && Math.random() < dt * 40) { const q = rnd(0, 6.28), rr = rnd(.6, 1.9), p = locate(a.s + sin(q) * rr, a.u + cos(q) * rr); puff(p.x, p.y + .1, p.z, -cos(q) * .6, rnd(1.5, 4), sin(q) * .6, 1.6, .12, .3, .5, 0, .2); } }
    else if (a.k === 'ball') { if (P.s > a.s0 - a.D * 2.3 && G.mode === 'play') a.run = min(1, a.run + dt * .8); const vb = a.s < a.s0 + a.D ? a.run * P.v * .3 : 0; a.s += vb * dt; const u0 = a.u; a.u = (a.lo + a.hi) / 2 + sin(a.t * a.w + a.ph) * (a.hi - a.lo) / 2; g.body.rotateOnWorldAxis(V3(-1, 0, 0), vb * dt / 1.6); g.body.rotateOnWorldAxis(V3(0, 0, -1), (a.u - u0) / 1.6); if (a.run > .2 && Math.random() < dt * 45) spray(a.s, a.u + rnd(-.9, .9), .5, 1.2); }
    const x = cx(a.s) + a.u, y = gy(x, a.s); if (!a.fly) g.position.set(x, y + lift, -(a.s - O.s));
    if (a.fly) { a.fly.v.y -= STG.g * dt; a.fly.p.addScaledVector(a.fly.v, dt); g.position.set(a.fly.p.x, max(gy(a.fly.p.x, a.fly.p.z), a.fly.p.y + SL * O.s), -(a.fly.p.z - O.s)); g.rotation.x += dt * (a.fly.k ? -9 : 9); g.rotation.z += dt * 5; if (a.fly.k) g.scale.setScalar(max(.3, 1 - a.fly.t * .5)); continue; }
    const up = a.k === 'penguin' || a.k === 'ufo' || a.k === 'ball'; if (up) g.rotation.set(0, ry, rz);
    else { const n = T.ramp ? _n.set(0, 1, (Hrel(x, a.s + 7) - Hrel(x, a.s)) / 7 - SL).normalize() : normalAt(x, a.s, 1, _n); g.quaternion.setFromUnitVectors(_y, n); g.rotateY(ry); g.rotateZ(rz); if (g.tilt) g.body.rotation.x = Math.atan(SL) * g.tilt * cos(ry); }
    if ((a.k === 'fish' || a.k === 'tub') && a.s - F.s < 70 && Math.random() < dt * (a.k === 'tub' ? 7 : 4)) puff(x + rnd(-.6, .6), y + (a.k === 'tub' ? 1.15 : 2.6), g.position.z + rnd(-.3, .3), rnd(-.2, .5), rnd(.7, 1.3), rnd(-.2, .2), 2.4, .3, 1.7, .17, 0, .5);
  }
}
const _y = V3(0, 1, 0), _n = V3();
const locate = (s, u) => { const x = cx(s) + u; return { x, y: gy(x, s), z: -(s - O.s) }; };
function spray(s, u, h, k) { const p = locate(s, u); puff(p.x, p.y + h * .3, p.z, rnd(-1, 1) * k, rnd(.5, 2) * k, rnd(-1, 1) * k, rnd(.5, 1), .2 * k, 1.1 * k, .4); }

/* ---------- 썰매 물리. p는 나(P)일 수도, AI일 수도 있다 ---------- */
function resetPlayer(p = P, u = 0) { Object.assign(p, { s: 0, u, v: 0, vu: 0, st: 0, vy: 0, air: 0, airS: 0, jump: 0, pitch: 0, roll: 0, yaw: 0, near: 0, top: 0, mile: 500, dead: null, body: null, mul: 1, stun: 0, kickT: 9, cd: 0, by: null, byT: -9, hitT: -9, bst: 0, inv: 0, hold: 0, gz: 0, stk: 0, smash: 0 }); p.y = p.gr = ground(0, u); }
const ramps = () => GEN.act.filter(a => TYPES[a.k].ramp);
function ground(s, u, rp) { const h = Hrel(cx(s) + u, s) - SL * s; if (rp) for (const a of rp) { const q = rampY(u - a.u, s - a.s); if (q) return h + q; } return h; }
function stepPlayer(p, st, dt, rp) {
  const me = p === P; p.v += vAcc(p.v) * dt + (p.v < 11 ? 9 * dt : 0); p.top = max(p.top, p.v); const v = p.v; p.stun = max(0, p.stun - dt); p.cd = max(0, p.cd - dt); p.kickT += dt;
  p.st = damp(p.st, st, 13, dt); const ctl = (p.air ? STG.ac : 1) * (p.stun > 0 ? .22 : 1), tgt = p.st * (8 + v * .2) * min(1, v / 7), k = lerp(6.2, 3.8, clamp(v / 60, 0, 1)) * ctl; p.vu = damp(p.vu, tgt, k, dt);
  const e = 9, cv = (cx(p.s + e) + cx(p.s - e) - 2 * cx(p.s)) / (e * e); p.vu -= clamp(cv * v * v * .42, -4.5, 4.5) * dt * ctl;       // 굽은 길에서는 바깥으로 밀린다
  if (STG.space) holePull(dt); p.u += p.vu * dt; p.s += v * p.mul * dt;
  if (abs(p.u) > STG.lim) {                                                               // 안전띠에 걸리면 안쪽으로 튕긴다
    const sd = sign(p.u), out = p.vu * sd; p.u = sd * STG.lim; if (out > 0) { p.vu = -sd * max(3.4, out * .6); if (me && G.mode === 'play' && G.t - (G.rt || -9) > .22) { G.rt = G.t; SFX.rope(); camS.sh = max(camS.sh, .45); if (!STG.space) bumpFence(sd, p.s, out / 9); for (let i = 0; i < 14; i++) { const h = hero.position; puff(h.x + sd * .4, h.y + rnd(.1, .7), h.z + rnd(-.8, .8), -sd * rnd(.5, 4), rnd(.5, 3), -v * rnd(.4, .8), rnd(.4, .9), .15, 1, .5); } } }
  }
  const g = ground(p.s, p.u, rp); p.vy -= STG.g * dt; p.y += p.vy * dt; const gv = (g - p.gr) / dt; p.gr = g;
  if (p.y <= g) { if (p.air && me) { const hit = gv - p.vy; if (p.airS > 0) { const L = p.s - p.airS; if (L > 6) { p.jump = max(p.jump, L); if (G.mode === 'play' && L > 14) pop(`${L.toFixed(0)} m 비행`, 1); } } if (hit > 2.5) { camS.dipv -= min(5, hit * .35); SFX.land(); for (let i = 0; i < 16; i++) { const h = hero.position; puff(h.x + rnd(-.5, .5), h.y + .1, h.z + rnd(-.8, .8), rnd(-3, 3), rnd(.5, 3), -v * .3 + rnd(-2, 2), rnd(.5, 1.1), STG.space ? .05 : .3, STG.space ? .03 : 1.6, STG.space ? 1 : .6, STG.space ? 1 : 0); } } } p.y = g; p.vy = clamp(gv, -v * .9, v * .45); p.air = 0; }
  else if (p.y - g > .16 && !p.air) { p.air = 1; p.airS = p.s; }
}
/* 부딪힌 장애물을 돌려준다. 나일 때는 아슬아슬하게 스친 것도 센다 */
function checkHit(p) {
  const h = p.y - ground(p.s, p.u), me = p === P;
  for (const a of GEN.act) { const T = TYPES[a.k]; if (T.ramp || a.gone || abs(a.s - p.s) > 5) continue;
    const c = cos(a.rot * (T.move ? 0 : 1)), s = sin(a.rot * (T.move ? 0 : 1)); let gap = 9;
    for (const [lx, lz, r, top] of T.cols) { const ox = a.u + lx * c + lz * s, os = a.s - (lz * c - lx * s), du = abs(ox - p.u) - STG.hw, ds = max(0, abs(os - p.s) - .55); gap = min(gap, du - r); if (h < top && du < r && du * abs(du) + ds * ds < r * r) return a; }
    if (me && !a.passed && p.s > a.s + .8) { a.passed = 1; if (gap < 1.15 && h < 2 && !(a.k.endsWith('pen') + (a.k === 'penguin') && G.t - (G.pn || 0) < 1)) { if (a.k === 'penguin' || a.k === 'spen') G.pn = G.t; p.near++; if (!MP.on || MP.rule === 2) pop(T.near); else if (MP.rule === 1 && p.stk < 2) { p.gz += .12; pop('아슬아슬', 1); } SFX.near(a.k); camS.sh = max(camS.sh, .35); } }
  }
  return null;
}

/* ---------- 충돌 ---------- */
const BODY = { list: [] }, SOFT = { duck: 1, dance: 1, penguin: 1, spen: 1, scow: 1 };
/* 썰매와 사람을 따로 날린다 */
function throwRig(r, p, k, a) {
  const v = p.v, x = cx(p.s) + p.u, tr = (cx(p.s + 2) - cx(p.s - 2)) / 4, veh = STG.space ? SP.ship : r.sled, mk = (o, y, f, up, w, rider) => ({ o, rider, rig: r, p: V3(x, p.y + y, p.s), v: V3(p.vu * .4 + tr * v * f + rnd(-2, 2), up, v * f), w: V3(rnd(-1, 1) * w, rnd(-1, 1) * w, rnd(-.7, .7) * w), r: rider ? .42 : .2 });
  poseKick(r, 9); world.attach(r.rider); world.attach(veh); const b = mk(r.rider, .5, .34, (k === 'ufo' ? 13 : 5.5) + min(6, v * .09), 6, 1); b.w.x = -7; BODY.list.push(b, mk(veh, .25, SOFT[k] ? .22 : .12, 4 + min(5, v * .07), 9, 0)); p.body = b;
  const h = r.g.position, near = p === P ? 1 : .4; for (let i = 0; i < 70 * near; i++) puff(h.x + rnd(-.7, .7), h.y + rnd(.1, 1), h.z + rnd(-1.4, .4), rnd(-7, 7), rnd(1, 9), rnd(-11, 3) - v * .12, rnd(.5, 1.25), rnd(.25, .6), rnd(1.3, 3), .6, 0, 1.7);
  for (let i = 0; i < 150 * near; i++) puff(h.x, h.y + .5, h.z, rnd(-8, 8), rnd(2, 11), rnd(-14, 4), rnd(.7, 1.6), .05, .035, 1, 1, .4);
  if (a && a.g && p === P && (k === 'penguin' || k === 'spen')) a.fly = { t: 0, p: V3(a.g.position.x, a.g.position.y - SL * O.s + .3, a.s), v: V3(rnd(-3, 3), 8, v * .5) };
}
/* 날아간 썰매와 사람을 다시 태운다 */
function seatRig(r) { r.g.add(r.sled, r.rider); const o3 = [r.sled, r.rider]; if (r === ME && SP.ready) { r.g.add(SP.ship); o3.push(SP.ship); } for (const o of o3) { o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.setScalar(1); } r.g.scale.setScalar(1); r.g.visible = true; poseKick(r, 9); }
function crash(k, a) {
  P.dead = k; G.mode = 'crash'; G.ct = 0; G.slow = calm ? .6 : .22; $('bP').classList.add('hide'); G.hit = a;
  if (k === 'ufo') { a.hold = 1; a.up = 0; G.seq = ''; G.code = 0; SFX.ufo(); return; }
  if (k === 'hole') { a.hold = 1; SFX.hole(); return; }
  SFX.crash(k); camS.sh = calm ? 0 : 1.4; G.flash = calm ? 0 : .35; throwRig(ME, P, k, a);
}
function stepBodies(dt) {
  for (const b of BODY.list) {
    b.v.y -= STG.g * dt; b.p.addScaledVector(b.v, dt); const g = Hrel(b.p.x, b.p.z) - SL * b.p.z + b.r * .55;
    if (b.p.y < g) { const hit = -b.v.y - SL * b.v.z; b.p.y = g; b.v.y = -SL * b.v.z * .9 + max(0, hit) * .3; const f = exp(-2.1 * dt); b.v.x *= f; b.v.z *= f; b.w.multiplyScalar(exp(-2.6 * dt)); if (abs(b.v.z) + abs(hit) > 3 && Math.random() < dt * 60) { const n = hit > 3 ? 12 : 1; for (let i = 0; i < n; i++) puff(b.p.x + rnd(-.3, .3), b.p.y + SL * O.s, -(b.p.z - O.s), rnd(-2.5, 2.5), rnd(.5, 3), rnd(-3, 1), rnd(.6, 1.2), .25, 1.5, .55); } }
    const w = b.w.length(); if (w > .01) b.o.rotateOnWorldAxis(b.w.clone().divideScalar(w), w * dt);
  }
}
function placeBodies() { for (const b of BODY.list) { b.o.position.set(b.p.x, b.p.y + SL * O.s, -(b.p.z - O.s)); if (b.rider) b.o.translateY(-.62); } }
/* 썰매 자세: 경사, 방향, 기울기, 발차기 */
function poseRig(r, p, dt, rp) {
  const g = r.g, x = cx(p.s) + p.u; g.position.set(x, p.y + SL * O.s, -(p.s - O.s)); const nT = normalAt(x, p.s, .7, _nT); let pit = Math.asin(clamp(-nT.z, -1, 1)); for (const a of rp) { const q = p.s - a.s; if (q > 0 && q < RAMP.l && abs(p.u - a.u) < RAMP.w && !p.air) pit -= Math.atan(1.55 * RAMP.h / RAMP.l * pow(q / RAMP.l, .55)); }
  const off = p.stun > 0; p.pitch = damp(p.pitch, p.air ? lerp(p.pitch, Math.atan2(-p.vy, p.v) * .8, .5) : pit, p.air ? 3 : 14, dt); const lat = clamp(p.vu / max(8, p.v), -.6, .6), tan = (cx(p.s + 3) - cx(p.s - 3)) / 6; p.yaw = damp(p.yaw, -Math.atan(tan) - lat * (off ? -.7 : .95), 12, dt); p.roll = damp(p.roll, nT.x * -.9 - p.vu * (off ? -.035 : .021), 10, dt); g.rotation.set(-p.pitch, 0, 0); g.rotateY(p.yaw); g.rotateZ(p.roll);
  r.rider.rotation.z = -p.vu * .017; r.rider.rotation.x = -.03 - clamp((p.v - 20) / 260, 0, .12) + sin(G.t * 21 + p.slot) * .004 * min(1, p.v / 20) + kickEnv(p.kickT) * .16; poseKick(r, p.kickT);
}

/* ---------- 화면 표시 ---------- */
const fmt = n => floor(n).toLocaleString('ko-KR');
function pop(t, m) { const e = document.createElement('div'); e.textContent = t; if (m) e.className = 'm'; const b = $('pop'); while (b.children.length > 1) b.firstChild.remove(); b.append(e); setTimeout(() => e.remove(), 1250); }
function start(space) {
  if (G.mode === 'load') return; space = space === true; initSound(); SFX.go(); document.activeElement?.blur?.(); const wasMP = MP.on; if (MP.on) mpClean(); F = P; BODY.list.length = 0; P.body = null; seatRig(ME);
  if (space) riderG.position.set(0, .25, .06); const first = G.mode === 'title' && !space && !wasMP; if (SP.ready) setStage(space); if (!first) { O.s = 0; resetGen(); resetPlayer(); TRAIL.pts.length = 0; if (space) P.v = 12; else { chunks.forEach(c => c.idx = -99); updateChunks(0, true); G.day0 = G.day; } } G.mode = 'play'; G.hit = null; G.pt = 0; camS.k = first ? 0 : 1; camS.u = 0; camS.h = 0; IN.st = 0; IN.drag = null; $('pop').textContent = '';
  $('title').classList.add('hide'); $('over').classList.add('hide'); $('hud').classList.remove('hide'); $('bP').classList.remove('hide');
}
function over() {
  CTL.pads.clear(); syncDir();   G.mode = 'over'; const B = STG.space ? 'best2' : 'best', d = floor(P.s), nb = d > G[B]; $('why').textContent = TYPES[P.dead].msg; $('big').innerHTML = `${fmt(d)}<small>m</small>`;
  $('rec').textContent = nb ? (G[B] ? `신기록! 이전 기록보다 ${fmt(d - G[B])} m 더` : '첫 기록이에요') : `최고 기록까지 ${fmt(G[B] - d)} m`; if (nb) { G[B] = d; store.set(B, d); SFX.mile(); if (B === 'best') inkGate(); }
  $('oV').textContent = `${floor(P.top * 3.6)} km/h`; $('oN').textContent = `${P.near}번`; $('oJ').textContent = `${floor(P.jump)} m`; $('best').textContent = fmt(G[B]); $('over').classList.remove('hide'); $('hud').classList.add('hide'); G.ot = G.t; setTimeout(() => G.mode === 'over' && $('again').focus({ preventScroll: true }), 420);
}
function pause(on) { if (MP.on) { if (G.mode === 'play') mpMenu(on !== false); return; } if (on && G.mode === 'play') { letGo(); G.mode = 'pause'; $('pause').classList.remove('hide'); setTimeout(() => G.mode === 'pause' && $('resume').focus({ preventScroll: true }), 420); if (SND.c) SND.c.suspend(); } else if (!on && G.mode === 'pause') { G.mode = 'play'; $('pause').classList.add('hide'); document.activeElement?.blur?.(); if (SND.c) SND.c.resume(); G.last = 0; } }

/* ---------- 한 프레임 ---------- */
function rebase() { const n = floor(F.s / 200) * 200; if (n === O.s) return; const d = n - O.s; shiftPuffs(SL * d, d); O.s = n; }
const HUD = {};
function update(dt) {
  G.flash = (G.flash || 0) * exp(-9 * dt);
  G.t += dt; U.uTime.value = G.t % 4000; if (G.mode === 'play') G.pt += dt;
  if (G.mode === 'play' || G.mode === 'title') {
    if (IN.drag === null) IN.st = (IN.r ? 1 : 0) - (IN.l ? 1 : 0);
    if (G.mode === 'play' && MP.on) mpStep(dt);
    else if (G.mode === 'play') { const n = max(1, ceil(dt / (1 / 120)), ceil(P.v * dt / .45)), rp = ramps(); for (let i = 0; i < n && G.mode === 'play'; i++) { stepPlayer(P, IN.st, dt / n, rp); if (P.dead) break; const a = checkHit(P); if (a) crash(a.k, a); } if (P.s >= P.mile) { pop(`${fmt(P.mile)} m 돌파`, 1); SFX.mile(); P.mile += 500; } }
  }
  let sdt = dt; if (MP.on) { if (G.mode === 'mpover') mpCoast(dt); for (let i = 0; i < 2; i++) stepBodies(dt / 2); }
  else if (G.mode === 'crash' || G.mode === 'over' && P.body) {
    G.ct += dt; G.slow = min(1, G.slow + dt * .55); sdt = dt * G.slow; const a = G.hit;
    if (P.dead === 'ufo') { sdt = dt; const c = G.ct; P.u = damp(P.u, a.u, 4, dt); P.s = damp(P.s, a.s, 4, dt); P.y += dt * (1.2 + c * 3.2) * (c < 2.1 ? 1 : 0); hero.scale.setScalar(clamp(2.5 - c, .02, 1)); if (c > 2.1) { hero.visible = false; a.up += dt * pow(c - 2.1, 2) * 60; a.g.beam.visible = c < 2.3; a.g.spot.visible = c < 2.3; } if (G.code && c > 2.5) warp(); else if (c > 3.9 && !G.code && G.mode === 'crash') over(); }
    else if (P.dead === 'hole') { const c = G.ct; sdt = dt; P.u = damp(P.u, a.u, 5, dt); P.s = damp(P.s, a.s, 5, dt); P.y = damp(P.y, ground(P.s, P.u) + 1.3, 4, dt); hero.scale.setScalar(max(.001, 1 - c * .85)); if (c > 1.15) hero.visible = false; if (c > 1.9 && G.mode === 'crash') over(); }
    else { const n = 4; for (let i = 0; i < n; i++) stepBodies(sdt / n); if (G.ct > 1.7 && G.mode === 'crash') over(); }
  }
  rebase(); while (GEN.next < (MP.on ? max(F.s, MP.maxS) : F.s) + 470 && G.mode !== 'load') spawnRow(GEN.next); if (STG.space) updateSpace(dt); else { updateChunks(F.s, false, dt); updateEdge(F.s); updateFence(F.s, dt); placeGate(); } updateThings(sdt, G.t);

  /* 썰매 자세 */
  const rp = ramps(); if (!P.body) { if (!MP.on && (P.dead === 'ufo' || P.dead === 'hole')) { hero.position.set(cx(P.s) + P.u, P.y + SL * O.s, -(P.s - O.s)); hero.rotateY(dt * 5); hero.rotateX(dt * 2); } else poseRig(ME, P, sdt, rp); }
  if (MP.on) mpPose(dt, rp); if (BODY.list.length) placeBodies(); scarf.tick(G.t, P.body ? 8 : max(P.v, 10), P.vu * .06);
  const x = cx(F.s) + F.u, y = F.y + SL * O.s, z = -(F.s - O.s);

  /* 눈가루와 자국 */
  if (G.mode === 'play' && !F.body && !F.air && F.v > 2) {
    addTrail(F.s, x, 1); const carve = min(1, abs(F.vu) / 9), ice = STG.space, n = dt * (34 + F.v * 2 + carve * 230) * (ice ? .6 : MP.on ? .32 : 1), m = floor(n + Math.random()), sd = -sign(F.vu || 1), dp = 1;
    for (let i = 0; i < m; i++) { const d = Math.random() < .5 + carve * .45 ? -sd : sd, back = rnd(-.2, .75), l = rnd(0, 1); if (!ice || Math.random() < .12 + carve * .3) puff(x + d * (ice ? .9 : .27), y + .05, z + back - F.v * dt * rnd(0, 1), d * rnd(.4, 2.2) * (1 + carve * 2.3) + F.vu * .35, rnd(.6, 2.1) * (1 + carve * 1.9 + F.v * .012) * dp - F.v * .1, -F.v * rnd(.42, .74), rnd(.5, 1.15), rnd(.1, .24), rnd(.9, 2.1) * dp * (.7 + carve * .7), lerp(.4, .62, carve) * (ice ? .45 : MP.on ? .5 : 1), 0, 1.2); if (ice || Math.random() < .5) puff(x + d * (ice ? rnd(.6, 1.1) : .28), y + .05, z + back, d * rnd(1, 4) * (1 + carve), rnd(.8, 3.6) * (.6 + carve), -F.v * rnd(.5, .8), rnd(.3, .7), .035, .02, .95, 1, .3); }
  } else if (F.air && !F.body) addTrail(F.s, x, 0);
  updatePuffs(sdt); updateTrail(F.s, x);
  let uf = 0; for (const a of GEN.act) if (a.k === 'ufo') uf = max(uf, sst(70, 8, abs(a.s - F.s))); if ((G.fc = (G.fc || 0) + 1) % 6 === 0) soundTick(G.mode === 'play' ? F.v * (STG.space ? .55 : 1) : G.mode === 'title' ? 2 : 4, min(1, abs(F.vu) / 9), F.air || F.body || G.mode !== 'play', G.mode === 'over' ? 0 : uf);
  if (G.fc % 3 === 0 || dt > .025) { const d = fmt(F.s), v = floor(F.v * F.mul * 3.6); if (d !== HUD.d) $('dist').textContent = HUD.d = d; if (v !== HUD.v) { $('spd').textContent = HUD.v = v; $('bar').firstChild.style.transform = `scaleX(${clamp(v / 300, 0, 1)})`; } }
  if (!STG.space) { G.day = (G.day0 || 0) + F.s / DAYLEN; setPhase(G.day); objMat.envMap = makeScarf.mat.envMap = EDGE.domeM.envMap = envs[env.night > .5 ? 3 : G.day % 1 < .1 || G.day % 1 > .93 ? 0 : G.day % 1 < .3 ? 1 : 2]; objMat.envMapIntensity = env.night > .5 ? 1.2 : .85; }
  updateCam(dt, x, y, z);
}
const RIGS = [], _nT = V3(), _look = V3(), _cp = V3(), _a = V3(), _b = V3();
function updateCam(dt, x, y, z) {
  const asp = cam.aspect, port = clamp((1.15 - asp) / .7, 0, 1), sp = clamp((F.v - 11) / 60, 0, 1), k = calm ? 0 : sp, B = camS.b = damp(camS.b || 0, F.bst > 0 && !F.body && !calm ? 1 : 0, F.bst > 0 ? 7 : 3.5, dt); camS.k = damp(camS.k, G.mode === 'title' ? 0 : 1, G.mode === 'title' ? 9 : 2.6, dt);
  camS.dipv += (-camS.dip * 90 - camS.dipv * 11) * dt; camS.dip += camS.dipv * dt; camS.sh *= exp(-3.2 * dt);
  camS.u = damp(camS.u, F.u, lerp(5, 8, sp), dt); const hh = F.y + SL * F.s; camS.h = F.air || (!MP.on && P.dead === 'ufo') || P.dead === 'hole' ? damp(camS.h, hh, 5, dt) : damp(camS.h, hh, 11, dt);
  if (F.body) { const b = F.body, A = .35 + G.ct * .13, d = 5.6 + port * 1.5; _a.set(b.p.x + sin(A) * d, 0, -(b.p.z - O.s) + cos(A) * d); _a.y = max(b.p.y + SL * O.s + 1.9, gy(_a.x, -_a.z + O.s) + 1.3); cam.position.lerp(_a, 1 - exp(-(2.5 + G.ct * 2.5) * dt)); _look.lerp(_b.set(b.p.x, b.p.y + SL * O.s + .35, -(b.p.z - O.s)), 1 - exp(-7 * dt)); camS.roll = damp(camS.roll, 0, 3, dt); }
  else {
    const back = 5.0 + port * 1.7 - k * .5 + (MP.on ? 1.1 : 0) - B * .35, cs = F.s - back, cu = camS.u * .96, up = 2.2 + port * .55 + (MP.on ? .45 : 0), tan = (cx(F.s + 6) - cx(F.s - 6)) / 12, cxp = cx(F.s) + cu - tan * back, ls = F.s + 15, lx = lerp(cx(ls), cx(F.s) + tan * 15, .35) + camS.u * .82;
    _cp.set(cxp, camS.h - SL * (cs - O.s) + up, -(cs - O.s)); _look.set(lx, camS.h - SL * (ls - O.s) + 2.35 - port * .3 - (MP.on ? .25 : 0), -(ls - O.s));
    if ((!MP.on && P.dead === 'ufo')) { const q = min(1, G.ct * .7); _cp.y += q * 1.5; _cp.z += q * 4; _look.set(x, y + 1.5 + q, z); }
    if (camS.k < .999) { const e = camS.k * camS.k * (3 - 2 * camS.k), w = sin(G.t * .16) * .35, nar = sst(1.75, 1.15, asp), tx = lerp(lerp(-1.75, -1.0, nar), .75, port); _a.set(x + tx + w * .6, y + 1.42 + port * .6, z + 3.3 + nar * .5 + port * 1.5); _b.set(x + lerp(-.6, .35, port) + w * .3, y - 2.35 - port * .9, z - 12); _cp.lerpVectors(_a, _cp, e); _look.lerpVectors(_b, _look, e); }
    _cp.y = max(_cp.y, gy(_cp.x, -_cp.z + O.s) + .75); cam.position.copy(_cp); camS.roll = damp(camS.roll, -F.vu * .0052 * (calm ? 0 : 1), 6, dt);
  }
  const j = (camS.sh * .09 + k * k * .022 * (F.air ? .3 : 1) + B * .012) * (calm ? 0 : 1); cam.position.y += camS.dip * .35; cam.up.set(sin(camS.roll), cos(camS.roll), 0); cam.lookAt(_look.x + (nz1(G.t * 19, 1)) * j, _look.y + nz1(G.t * 21, 2) * j, _look.z); cam.position.x += nz1(G.t * 23, 4) * j * .5; cam.position.y += nz1(G.t * 25, 5) * j * .5;
  const f = lerp(56, 78, k) + port * 15 - (1 - camS.k) * 8 + B * 13; if (abs(cam.fov - f) > .01) { cam.fov = f; cam.updateProjectionMatrix(); }
}
const FR = new THREE.Frustum(), _pv = new THREE.Matrix4(), _lc = V3(), _o = V3(), _w = V3(), _qi = new THREE.Quaternion(), _S = new THREE.Vector2(), _Y = V3(0, 1, 0);
function draw(dt) {
  cam.updateMatrixWorld(); U.uSunV.value.copy(env.dir).transformDirection(cam.matrixWorldInverse); U.uUpV.value.set(0, 1, 0).transformDirection(cam.matrixWorldInverse); updateBg(cam);
  const cs = -cam.position.z + O.s;
  /* 그림자 카메라를 격자에 맞춰 이동 */
  const s = F.s + 46, sm = sunLight.shadow, c = _lc.set(cx(s) * .6 + cx(F.s) * .4, Yo(s) + 1, -(s - O.s)), r = LB.r.crossVectors(_Y, env.dir).normalize(), u = LB.u.crossVectors(env.dir, r), tx = 160 / sm.mapSize.x, ty = 116 / sm.mapSize.y, a = c.dot(r), b = c.dot(u); c.addScaledVector(r, round(a / tx) * tx - a).addScaledVector(u, round(b / ty) * ty - b); LB.c.copy(c);
  sunLight.target.position.copy(c); sunLight.position.copy(c).addScaledVector(env.dir, 190); sunLight.target.updateMatrixWorld(); sunLight.castShadow = true;
  if (!STG.space) updateForest(cs, cam.position.x, G.lod * G.lod, FR.setFromProjectionMatrix(_pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)));
  for (const r of RIGS) for (const [q, m] of r.prox) q.visible = r.g.visible && m.visible && !r.ghost; if (SP.shp) SP.shp.visible = hero.visible && STG.space; for (const g of POOLALL) for (const p of g.prox) p[0].visible = g.visible && p[1].visible;
  { const hx = cx(F.s) + F.u, hy = F.y + SL * O.s, hz = -(F.s - O.s); lamp.position.set(hx, hy + 2.6, hz + 1.5); lamp.target.position.set(cx(F.s + 26) * .5 + hx * .5, Yo(F.s + 26) + camS.h + .4, -(F.s + 26 - O.s)); lamp.target.updateMatrixWorld(); }
  const vc = G.mode === 'play' && !F.body ? F.v * F.mul : 0; FALL.off = FALL.off || V3(); FALL.off.x += .9 * dt; FALL.off.y += 1.6 * dt; const B = FALL.u.uBox.value, yy = cam.position.y - SL * O.s, md = (q, m) => ((q % m) + m) % m; FALL.u.uOff.value.set(md(cam.position.x + FALL.off.x, B.x), md(yy + FALL.off.y, B.y), md(-cs, B.z)); FALL.u.uVel.value.set(-.9, -1.6 + SL * vc, vc); FALL.u.uShut.value = calm ? .004 : .016;
  const sp = _o.copy(env.dir).multiplyScalar(1000).applyQuaternion(_qi.copy(cam.quaternion).invert()), fr = sp.z < 0; sp.applyMatrix4(cam.projectionMatrix); _S.set(sp.x * .5 + .5, sp.y * .5 + .5); const vis = fr ? sst(1.5, .8, max(abs(sp.x), abs(sp.y) * .8)) * clamp(sunLight.intensity / 6, 0, 1) * (1 - env.night) : 0;
  const C = post.mC.uniforms; C.ex.value = env.exp; C.mb.value = calm ? 0 : clamp((F.v - 16) / 60, 0, 1) * (G.mode === 'play' && !F.body ? .13 : 0) * G.mbk + (camS.b || 0) * .075 * G.mbk; C.tm.value = G.t % 10; C.flash.value = G.flash; _w.copy(_look).project(cam); C.vp.value.set(clamp(_w.x * .5 + .5, .2, .8), clamp(_w.y * .5 + .56, .3, .8));
  PUFF.px.value = post.h * .5 / Math.tan(cam.fov * PI / 360);
  R3.setRenderTarget(post.main); R3.clear(true, true, true); R3.properties.get(post.main).__ignoreDepthValues = true; R3.render(world, cam); post.render(_S, vis * .62);
}
function resize() { const w = innerWidth, h = innerHeight; if (!w || !h) return; layoutGate(); G.held = false; const pr = min(devicePixelRatio || 1, 2, sqrt((coarse ? 1.15e6 : 2.6e6) / (w * h))) * G.q; R3.setPixelRatio(pr); R3.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); const b = R3.getDrawingBufferSize(new THREE.Vector2()); post.size(b.x, b.y); }
/* 40fps 밑으로 계속 떨어질 때만 쓰는 마지막 수단. 낮춰도 빨라지지 않으면 원래 화질로 되돌린다 */
const LEVELS = [{ q: 1, l: 1, sh: 3072, aa: 4, mb: 1, f: 1 }, { q: .86, l: .85, sh: 3072, aa: 4, mb: 1, f: 1 }, { q: .74, l: .85, sh: 2048, aa: 4, mb: 1, f: 1 }, { q: .64, l: .7, sh: 2048, aa: 0, mb: 1, f: .5 }, { q: .54, l: .55, sh: 1024, aa: 0, mb: 0, f: .5 }];
const AD = { t: 0, n: 0, slow: 0, lv: 0, prev: 0, stop: 0 };
function setLevel(n) { const L = LEVELS[AD.lv = n], m = sunLight.shadow, z = min(L.sh, G.sh0), aa = min(L.aa, G.aa0); G.q = L.q; G.lod = G.lod0 * L.l; G.mbk = L.mb; FALL.m.geometry.instanceCount = floor(FALL.n * L.f); if (m.mapSize.x !== z) { m.mapSize.setScalar(z); m.map?.dispose(); m.map = null; } if (post.main.samples !== aa) { post.main.samples = aa; post.main.dispose(); } resize(); }
function adapt(ms) {
  if (AD.stop || G.mode !== 'play' || G.pt < 1.5) return; AD.t += min(ms, 500); AD.n++; if (ms > 25) AD.slow++; if (AD.t < 2500 || AD.n < 5) return;
  const avg = AD.t / AD.n; if (AD.prev && avg > AD.prev * .93) { setLevel(AD.lv - 1); AD.stop = 1; } else if (AD.slow > AD.n * .6 && AD.lv < LEVELS.length - 1) { AD.prev = avg; setLevel(AD.lv + 1); } else AD.prev = 0; AD.t = AD.n = AD.slow = 0;
}
function frame(t) { if (!G.loop) return; requestAnimationFrame(frame); const ms = G.last ? t - G.last : 16; G.last = t; if (document.hidden || G.mode === 'pause' && G.held) return; G.held = G.mode === 'pause'; let left = min(MP.on ? .6 : .05, ms / 1000); const dt = left; MP.clk = performance.now(); if (G.mode !== 'pause') do { const d = min(.05, left); update(d); left -= d; } while (left > .001); draw(dt); adapt(ms); }

/* ---------- 준비 ---------- */
async function init() {
  const go = $('go'), say = $('say'), step = m => { say.textContent = m; return new Promise(r => setTimeout(r, 16)); }; $('best').textContent = fmt(G.best);
  if (!window.THREE) { say.textContent = '3D 엔진을 불러오지 못했어요. 새로고침해 주세요'; return; }
  try { R3 = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false }); } catch { say.textContent = '이 브라우저는 3D(WebGL)를 지원하지 않아요'; return; }
  $('stage').append(R3.domElement); R3.autoClear = false; R3.toneMapping = THREE.NoToneMapping; R3.shadowMap.enabled = true; R3.shadowMap.type = THREE.PCFSoftShadowMap; R3.info.autoReset = true;
  cam = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, .15, 900); G.lod = G.lod0 = coarse ? 42 : 58; G.aa0 = coarse ? 2 : 4; G.sh0 = coarse ? 2048 : 3072; G.mbk = 1; post = new Post(R3, coarse ? 2 : 4);
  await step('눈 뿌리는 중'); U.uNz.value = noiseTex(); snowMaterial.grain = grainTex(); await step('슬로프 다지는 중'); snowMaterial.piste = pisteTex(); snowMaterial.piste.anisotropy = R3.capabilities.getMaxAnisotropy(); snowMat = snowMaterial(1); objMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true }), { rm: 1 });
  await step('산맥 세우는 중'); buildSky(); buildMountains(!coarse); const pm = new THREE.PMREMGenerator(R3); /* 환경맵 */ for (const p of [.02, .2, .42, .74]) { setPhase(p); envs.push(pm.fromScene(bg, 0, 50, 40000).texture); } setPhase(0); objMat.envMap = envs[0]; pm.dispose(); bgIntoWorld(R3.getContext());
  /* 그림자 패스는 SH 장면만 훑고, 해도 달도 없을 때는 쉰다 */
  const sr = R3.shadowMap.render; R3.shadowMap.render = (l, sc, c) => { if (sc !== world) return; if (sunLight.intensity <= .02 && sunLight.shadow.map) return; sr.call(R3.shadowMap, l, SH, c); };
  await step('나무 심는 중'); buildForest(R3, !coarse); buildEdge(); for (let i = 0; i <= NC + 1; i++) chunks.push(makeChunk());
  sunLight.shadow.mapSize.setScalar(coarse ? 2048 : 3072); Object.assign(sunLight.shadow.camera, { left: -80, right: 80, top: 58, bottom: -58, near: 1, far: 420 }); sunLight.shadow.bias = -.0005; sunLight.shadow.normalBias = .045; sunLight.shadow.radius = 1.6; world.add(sunLight, sunLight.target, hemi, lamp, lamp.target);
  await step('썰매 닦는 중'); ME = makeRig(0); RIGS.push(ME); hero = ME.g; sledM = ME.sled; riderG = ME.rider; scarf = ME.scarf;
  await buildThings(step); await step('현수막 거는 중'); const ink = gateFonts(); await Promise.race([ink, new Promise(r => setTimeout(r, 2500))]); buildGate(); ink.then(inkGate); buildPuffs(); buildFall(FALL.n = coarse ? 700 : 1500); buildTrail(); await step('거의 다 됐어요'); G.day0 = 0; resetGen(); resetPlayer(); updateChunks(0, true); G.mode = 'title'; resize(); bindInput();
  /* 셰이더를 미리 데워 첫 등장 때 멈칫하지 않게 */
  camS.k = 0; update(.001); POOLALL.forEach((g, i) => { g.userData.v = g.visible; g.visible = true; g.position.set((i % 9 - 4) * 2, -8, -30); }); draw(.001); POOLALL.forEach(g => g.visible = g.userData.v); GEN.act.forEach(a => a.g.visible = true);
  go.disabled = false; $('menu').classList.remove('hide'); showCtl(); bindMulti(); R3.domElement.classList.add('on'); if (G.loop) requestAnimationFrame(frame);
}
init();
