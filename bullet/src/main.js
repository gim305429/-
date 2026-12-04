// 총알 조종사 — 쏜 총알을 직접 조종하는 1인칭 대결
// 구조
//  - 방장(또는 혼자 연습)이 판정을 맡는 'auth' 시뮬레이션: 봇, 명중, 요격, 라운드, 부활
//  - 각 플레이어는 자기 몸과 자기 총알 위치를 직접 계산해서 방장에게 보냄 (조종 반응이 빠르도록)
//  - 방장은 20번/초 스냅샷 + 이벤트(처치·요격·부활…)를 참가자에게 보냄
import * as THREE from '../lib/three.module.min.js';
import { BOXES, ARENA, SKY_LIMIT, SPAWNS_DUEL, SPAWNS_FFA, pushOut, insideAny, segHit, segSeg } from './map.js';
import { createHost, createGuest } from './net.js';
import { MAX_PLAYERS } from './config.js';
import * as S from './audio.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rnd = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const r2 = v => Math.round(v * 100) / 100;
const r3 = v => Math.round(v * 1000) / 1000;

const C = {
  MOVE: 5.2, EYE: 1.55, PR: 0.4,
  HIT_R: 0.4, HIT_Y0: 0.3, HIT_Y1: 1.5,       // 몸 판정: 세로 선분 + 반지름
  BSPEED: 16, FUEL: 3, COAST: 1, TURN: 2.6, TURN_COST: 1.4,
  RELOAD: 1.1, CLASH_R: 0.6, INV: 1.5, RESPAWN: 3,
  DUEL_WINS: 3, FFA_KILLS: 5, FFA_TIME: 180,
};
const COLORS = [0xff5a4e, 0x3fa7ff, 0xffc93a, 0x4fdc84];
const CSS = ['#ff6d61', '#5ab4ff', '#ffd04d', '#62e294'];
const DIFF = {
  easy: { turn: 1.25, react: [1.1, 1.9], wob: 0.4, icpt: 0, lead: 0.3 },
  normal: { turn: 1.8, react: [0.6, 1.2], wob: 0.2, icpt: 0.35, lead: 0.6 },
  hard: { turn: 2.45, react: [0.3, 0.7], wob: 0.06, icpt: 0.75, lead: 0.85 },
};
const TOUCH = matchMedia('(pointer:coarse)').matches;
const LOCAL = new URLSearchParams(location.search).has('local');

function dirOf(yaw, pitch, o = [0, 0, 0]) {
  const c = Math.cos(pitch);
  o[0] = -Math.sin(yaw) * c; o[1] = Math.sin(pitch); o[2] = -Math.cos(yaw) * c; return o;
}
const yawPitchTo = (dx, dy, dz) => [Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))];
const _d = [0, 0, 0];

// ================= 상태 =================
const G = {
  sim: 'demo',          // 'demo' | 'auth'(혼자·방장) | 'guest'
  net: null,            // null | 'host' | 'guest'
  link: null,
  inGame: false,
  mode: 'ffa', diff: 'normal',
  phase: 'play', pt: 0, tl: 0, round: 0,
  players: new Map(), meId: null, myId: 'h',
  evq: [],              // 다음 스냅샷에 실어 보낼 이벤트
  lobby: [], lob: { mode: 'duel', bots: 0, diff: 'normal' }, gseq: 0,
  time: 0, snapT: 0, stT: 0, overShown: false,
};
const me = () => G.players.get(G.meId);

function mkPlayer(id, name, slot, kind) {
  return {
    id, name, slot, kind,              // kind: 'local' | 'remote' | 'bot'
    x: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vz: 0, ox: 0, oz: 0,
    alive: false, inv: 0, reload: 0, deadT: 0, kills: 0, deaths: 0, wins: 0, sp: 0,
    b: null, lastBid: 0, killer: null,
    rx: 0, rz: 0, ryaw: 0, rpitch: 0,
    ai: kind === 'bot' ? { wp: null, stuck: 0, react: 1, ph: Math.random() * 9, tgt: null, ign: '', strafe: 1, st: 0 } : null,
    vis: null,
  };
}

// ================= 총알 =================
function mkBullet(p) {
  const d = dirOf(p.yaw, p.pitch);
  const x = p.x + d[0] * 0.35, y = C.EYE + d[1] * 0.35 - 0.05, z = p.z + d[2] * 0.35;
  return { id: ++p.lastBid, x, y, z, hx: p.x, hy: C.EYE, hz: p.z, yaw: p.yaw, pitch: p.pitch, fuel: C.FUEL, coast: C.COAST, turn: 0, age: 0, uy: 0, up: 0, dying: null, rt: G.time, rx: x, ry: y, rz: z };
}

// 반환: null | 'wall' | 'fizzle'
function stepBullet(b, dt, dy, dp, cap = C.TURN) {
  b.age += dt;
  if (b.fuel > 0) {
    const max = cap * dt;
    const ty = clamp(dy, -max, max), tp = clamp(dp, -max, max);
    b.yaw += ty; b.pitch = clamp(b.pitch + tp, -1.45, 1.45);
    b.uy = ty; b.up = tp;
    const k = Math.min(1, Math.hypot(ty, tp) / (C.TURN * dt + 1e-9));
    b.turn = k;
    b.fuel = Math.max(0, b.fuel - dt * (1 + C.TURN_COST * k));
  } else { b.coast -= dt; b.turn = 0; b.uy = b.up = 0; }
  const d = dirOf(b.yaw, b.pitch, _d), s = C.BSPEED * dt;
  const nx = b.x + d[0] * s, ny = b.y + d[1] * s, nz = b.z + d[2] * s;
  const t = segHit(b.x, b.y, b.z, nx, ny, nz, 0.04);
  if (t >= 0) { b.x += (nx - b.x) * t; b.y += (ny - b.y) * t; b.z += (nz - b.z) * t; return 'wall'; }
  b.x = nx; b.y = ny; b.z = nz;
  if (b.y > SKY_LIMIT || Math.abs(b.x) > ARENA + 3 || Math.abs(b.z) > ARENA + 3) return 'fizzle';
  if (b.fuel <= 0 && b.coast <= 0) return 'fizzle';
  return null;
}

// ================= 입력 =================
const inp = { keys: {}, look: [0, 0], res: [0, 0], fire: false, cancel: false, joy: [0, 0], locked: false, dragLook: false, steerTips: 0 };
const SENS = 0.0023, TSENS = 0.0058;

function controlLocal(p, dt) {
  const lx = inp.look[0], ly = inp.look[1];
  inp.look[0] = inp.look[1] = 0;
  const fire = inp.fire, cancel = inp.cancel;
  inp.fire = inp.cancel = false;
  if (!p.alive) { p.b = null; return; }
  const act = G.phase === 'play';
  if (p.b) {
    const b = p.b;
    inp.res[0] = clamp(inp.res[0] + lx, -0.5, 0.5);
    inp.res[1] = clamp(inp.res[1] + ly, -0.5, 0.5);
    let r = stepBullet(b, dt, inp.res[0], inp.res[1]);
    inp.res[0] -= b.uy; inp.res[1] -= b.up;
    const k = Math.exp(-dt * 5); inp.res[0] *= k; inp.res[1] *= k;
    if (b.fuel <= 0) inp.res[0] = inp.res[1] = 0;
    if (!r && (cancel || !act)) r = 'cancel';
    if (r) localBulletEnd(p, r);
    return;
  }
  p.yaw += lx; p.pitch = clamp(p.pitch + ly, -1.4, 1.4);
  p.reload = Math.max(0, p.reload - dt);
  if (!act) return;
  let fx = 0, fz = 0;
  const K = inp.keys;
  if (K.KeyW || K.ArrowUp) fz += 1; if (K.KeyS || K.ArrowDown) fz -= 1;
  if (K.KeyD || K.ArrowRight) fx += 1; if (K.KeyA || K.ArrowLeft) fx -= 1;
  fx += inp.joy[0]; fz += inp.joy[1];
  const l = Math.hypot(fx, fz); if (l > 1) { fx /= l; fz /= l; }
  if (l > 0.02) {
    const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
    p.x += (-sy * fz + cy * fx) * C.MOVE * dt;
    p.z += (-cy * fz - sy * fx) * C.MOVE * dt;
    pushOut(p, C.PR);
  }
  if (fire && p.reload <= 0) {
    p.b = mkBullet(p);
    inp.res[0] = inp.res[1] = 0;
    S.fire(); flash(0.35); recoil = 1;
    if (TOUCH && inp.steerTips < 2) { inp.steerTips++; showBanner('', '오른쪽을 끌어서 조종 · 복귀 버튼으로 돌아오기', 1.8); }
    if (G.sim === 'guest') sendSt();
  }
}

function localBulletEnd(p, reason) {
  const b = p.b;
  if (G.sim === 'guest') {
    // 마지막 위치를 방장에게 알리고 바로 정리
    G.link && G.link.send({ t: 'st', s: p.sp, x: r2(p.x), z: r2(p.z), yaw: r3(p.yaw), pitch: r3(p.pitch), b: [b.id, r2(b.x), r2(b.y), r2(b.z), r3(b.yaw), r3(b.pitch), 0, reason === 'wall' ? 1 : 2] });
    bulletFx(reason, b.x, b.y, b.z, p.slot, true);
    p.b = null; p.reload = C.RELOAD;
  } else {
    b.dying = reason === 'wall' ? 'wall' : 'fizzle';
  }
}

// ================= 방장/혼자 판정 =================
function emit(e) { if (G.net === 'host') G.evq.push(e); applyEvent(e); }

function destroyBullet(p) {
  const b = p.b; if (!b) return;
  p.b = null;
  if (p.kind === 'remote') G.evq.push({ k: 'bx', o: p.id, i: b.id });
  else p.reload = C.RELOAD;
}

function killPlayer(v, a, x, y, z) {
  v.alive = false; v.deaths++; v.deadT = C.RESPAWN; v.killer = a.id;
  a.kills++;
  if (v.b) destroyBullet(v);
  emit({ k: 'kill', a: a.id, v: v.id, x: r2(x), y: r2(y), z: r2(z) });
}

function resolve() {
  const list = [];
  for (const p of G.players.values()) if (p.b) list.push(p);
  // 총알끼리 충돌 (요격)
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const A = list[i], B = list[j];
    if (!A.b || !B.b) continue;
    const a = A.b, b = B.b;
    const r = segSeg([a.hx, a.hy, a.hz], [a.x, a.y, a.z], [b.hx, b.hy, b.hz], [b.x, b.y, b.z]);
    if (r.d < C.CLASH_R) {
      const x = (a.hx + (a.x - a.hx) * r.s + b.hx + (b.x - b.hx) * r.t) / 2;
      const y = (a.hy + (a.y - a.hy) * r.s + b.hy + (b.y - b.hy) * r.t) / 2;
      const z = (a.hz + (a.z - a.hz) * r.s + b.hz + (b.z - b.hz) * r.t) / 2;
      destroyBullet(A); destroyBullet(B);
      emit({ k: 'cl', a: A.id, b: B.id, x: r2(x), y: r2(y), z: r2(z) });
    }
  }
  // 몸 명중
  for (const p of list) {
    const b = p.b; if (!b) continue;
    for (const q of G.players.values()) {
      if (q === p || !q.alive || q.inv > 0) continue;
      const r = segSeg([b.hx, b.hy, b.hz], [b.x, b.y, b.z], [q.x, C.HIT_Y0, q.z], [q.x, C.HIT_Y1, q.z]);
      if (r.d < C.HIT_R) {
        const x = b.hx + (b.x - b.hx) * r.s, y = b.hy + (b.y - b.hy) * r.s, z = b.hz + (b.z - b.hz) * r.s;
        destroyBullet(p);
        killPlayer(q, p, x, y, z);
        break;
      }
    }
  }
  // 정리: 벽·연료 소진으로 끝난 총알
  for (const p of G.players.values()) {
    const b = p.b; if (!b) continue;
    if (b.dying) {
      p.b = null;
      if (p.kind !== 'remote') p.reload = C.RELOAD;
      emit({ k: 'bg', o: p.id, r: b.dying, x: r2(b.x), y: r2(b.y), z: r2(b.z) });
    } else { b.hx = b.x; b.hy = b.y; b.hz = b.z; }
  }
}

function spawnAt(p, s) {
  p.x = s.x; p.z = s.z; p.yaw = s.yaw; p.pitch = 0;
  p.alive = true; p.inv = C.INV; p.sp++; p.b = null; p.reload = 0.4; p.vx = p.vz = 0;
  if (p.ai) { p.ai.wp = null; p.ai.react = rnd(...DIFF[G.diff].react); }
  emit({ k: 'sp', id: p.id, x: r2(s.x), z: r2(s.z), yaw: r3(s.yaw), s: p.sp });
}

function bestSpawn(p) {
  const foes = [...G.players.values()].filter(q => q !== p && q.alive);
  const sc = SPAWNS_FFA.map(s => ({ s, d: foes.length ? Math.min(...foes.map(q => Math.hypot(q.x - s.x, q.z - s.z))) : rnd(0, 10) }));
  sc.sort((a, b) => b.d - a.d);
  return sc[Math.random() < 0.7 ? 0 : 1].s;
}

function newRound() {
  G.round++;
  const ps = [...G.players.values()];
  const flip = Math.random() < 0.5;
  ps.forEach((p, i) => spawnAt(p, SPAWNS_DUEL[(i + (flip ? 1 : 0)) % 2]));
  G.phase = 'count'; G.pt = 3;
  emit({ k: 'rd', n: G.round });
}

function startMatch(roster) {
  clearWorld();
  roster.forEach(r => G.players.set(r.id, mkPlayer(r.id, r.name, r.slot, r.id === G.meId ? 'local' : r.bot ? 'bot' : 'remote')));
  G.round = 0; G.tl = C.FFA_TIME; G.overShown = false;
  if (G.mode === 'duel') newRound();
  else {
    const sp = [...SPAWNS_FFA].sort(() => Math.random() - 0.5);
    [...G.players.values()].forEach((p, i) => spawnAt(p, sp[i]));
    G.phase = 'count'; G.pt = 3;
    emit({ k: 'rd', n: 0 });
  }
}

function endMatch(why) {
  if (G.phase === 'over') return;
  G.phase = 'over'; G.pt = 0;
  for (const p of G.players.values()) if (p.b) destroyBullet(p);
  emit({ k: 'ov', w: why || '' });
}

function authTick(dt) {
  if (G.phase === 'count') { G.pt -= dt; if (G.pt <= 0) G.phase = 'play'; }
  else if (G.phase === 'roundEnd') {
    G.pt -= dt;
    if (G.pt <= 0) {
      if (Math.max(...[...G.players.values()].map(p => p.wins)) >= C.DUEL_WINS) endMatch();
      else newRound();
    }
  } else if (G.phase === 'play' && G.mode === 'ffa' && G.sim !== 'demo') {
    G.tl -= dt; if (G.tl <= 0) { G.tl = 0; endMatch('time'); }
  }
  for (const p of G.players.values()) {
    p.ox = p.x; p.oz = p.z;
    if (p.inv > 0) p.inv -= dt;
    if (p.kind === 'local') controlLocal(p, dt);
    else if (p.kind === 'bot') botThink(p, dt);
    if (!p.alive && G.mode === 'ffa' && G.phase === 'play') { p.deadT -= dt; if (p.deadT <= 0) spawnAt(p, bestSpawn(p)); }
  }
  for (const p of G.players.values()) {
    const k = 1 - Math.exp(-dt * 8);
    p.vx += ((p.x - p.ox) / dt - p.vx) * k; p.vz += ((p.z - p.oz) / dt - p.vz) * k;
  }
  if (G.phase === 'play' || G.phase === 'roundEnd') resolve();
  if (G.phase === 'play') {
    if (G.mode === 'duel') {
      const alive = [...G.players.values()].filter(p => p.alive);
      if (alive.length <= 1) {
        G.phase = 'roundEnd'; G.pt = 2.6;
        const w = alive[0];
        if (w) w.wins++;
        emit({ k: 're', w: w ? w.id : '' });
      }
    } else if (G.sim !== 'demo' && [...G.players.values()].some(p => p.kills >= C.FFA_KILLS)) endMatch();
  }
  if (G.sim === 'demo') G.evq.length = 0;
  else if (G.net === 'host' && G.inGame) {
    G.snapT += dt;
    if (G.snapT >= 0.05) { G.snapT = 0; sendSnap(); }
  }
}

// ================= 봇 =================
function los(ax, ay, az, bx, by, bz) { return segHit(ax, ay, az, bx, by, bz, 0) < 0; }

function pickWaypoint(p, tgt) {
  for (let i = 0; i < 30; i++) {
    let x, z;
    if (tgt && Math.random() < 0.6) { const a = rnd(0, TAU), r = rnd(7, 14); x = tgt.x + Math.cos(a) * r; z = tgt.z + Math.sin(a) * r; }
    else { x = rnd(-ARENA + 2, ARENA - 2); z = rnd(-ARENA + 2, ARENA - 2); }
    if (!insideAny(x, z, 0.8)) return { x, z };
  }
  return { x: 0, z: 10 };
}

function botFire(p, tgt) {
  let tx, ty, tz;
  if (tgt.player) { tx = tgt.player.x; ty = 1.1; tz = tgt.player.z; }
  else { const b = tgt.bullet.b; tx = b.x; ty = b.y; tz = b.z; }
  const [yw, pt] = yawPitchTo(tx - p.x, ty - C.EYE, tz - p.z);
  p.yaw = yw; p.pitch = pt;
  p.b = mkBullet(p);
  p.ai.tgt = tgt;
  playAt(S.fire, p.x, C.EYE, p.z);
}

function botThink(p, dt) {
  const ai = p.ai, D = DIFF[G.diff];
  if (!p.alive || G.phase !== 'play') { if (p.b && G.phase !== 'play') p.b.dying = 'fizzle'; return; }
  if (p.b) { botSteer(p, dt); return; }
  p.reload = Math.max(0, p.reload - dt);
  const ey = C.EYE;
  // 날아오는 총알
  let threat = null, td = 1e9;
  for (const q of G.players.values()) {
    if (q === p || !q.b || q.b.dying) continue;
    const b = q.b, dx = p.x - b.x, dy = 1 - b.y, dz = p.z - b.z, dist = Math.hypot(dx, dy, dz);
    const d = dirOf(b.yaw, b.pitch, _d);
    const cos = (dx * d[0] + dy * d[1] + dz * d[2]) / (dist + 1e-6);
    if (dist < 13 && cos > 0.7 && dist < td) { threat = q; td = dist; }
  }
  // 목표
  let tgt = null, best = 1e9, vis = false;
  for (const q of G.players.values()) {
    if (q === p || !q.alive) continue;
    const d = Math.hypot(q.x - p.x, q.z - p.z), v = los(p.x, ey, p.z, q.x, 1.1, q.z);
    const sc = d + (v ? 0 : 30);
    if (sc < best) { best = sc; tgt = q; vis = v; }
  }
  if (threat && p.reload <= 0 && ai.ign !== threat.id + ':' + threat.b.id) {
    ai.ign = threat.id + ':' + threat.b.id;
    if (Math.random() < D.icpt && los(p.x, ey, p.z, threat.b.x, threat.b.y, threat.b.z)) { botFire(p, { bullet: threat }); return; }
  }
  if (tgt && vis && p.reload <= 0 && tgt.inv <= 0) {
    ai.react -= dt;
    if (ai.react <= 0) { ai.react = rnd(...D.react); botFire(p, { player: tgt }); return; }
  } else if (!vis) ai.react = Math.max(ai.react, rnd(...D.react) * 0.6);
  // 이동
  if (!ai.wp || Math.hypot(ai.wp.x - p.x, ai.wp.z - p.z) < 1 || ai.stuck > 0.6) { ai.wp = pickWaypoint(p, tgt); ai.stuck = 0; }
  let mx = ai.wp.x - p.x, mz = ai.wp.z - p.z;
  const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
  ai.st -= dt; if (ai.st <= 0) { ai.st = rnd(0.6, 1.6); ai.strafe = Math.random() < 0.5 ? -1 : 1; }
  if (threat) {
    const d = dirOf(threat.b.yaw, 0, _d);
    mx = -d[2] * ai.strafe * 1.4 + mx * 0.3; mz = d[0] * ai.strafe * 1.4 + mz * 0.3;
  } else if (tgt && vis) {
    const tx = tgt.x - p.x, tz = tgt.z - p.z, tl = Math.hypot(tx, tz) || 1;
    mx = mx * 0.5 + (-tz / tl) * ai.strafe * 0.7; mz = mz * 0.5 + (tx / tl) * ai.strafe * 0.7;
  }
  const l = Math.hypot(mx, mz) || 1;
  const sp = C.MOVE * 0.88 * dt;
  const ox = p.x, oz = p.z;
  p.x += mx / l * sp; p.z += mz / l * sp;
  pushOut(p, C.PR);
  if (Math.hypot(p.x - ox, p.z - oz) < sp * 0.3) ai.stuck += dt; else ai.stuck = Math.max(0, ai.stuck - dt);
  // 바라보는 방향
  let want = Math.atan2(-mx, -mz), wp = 0;
  if (tgt && vis) { [want, wp] = yawPitchTo(tgt.x - p.x, 1.1 - ey, tgt.z - p.z); }
  p.yaw += clamp(angDiff(p.yaw, want), -6 * dt, 6 * dt);
  p.pitch += (wp - p.pitch) * Math.min(1, dt * 5);
}

function botSteer(p, dt) {
  const b = p.b, ai = p.ai, D = DIFF[G.diff], t = ai.tgt;
  if (b.dying) return;
  let want = null;
  if (t && t.player && t.player.alive) {
    const q = t.player, dist = Math.hypot(q.x - b.x, 1.1 - b.y, q.z - b.z), lead = dist / C.BSPEED * D.lead;
    want = yawPitchTo(q.x + q.vx * lead - b.x, 1.05 - b.y, q.z + q.vz * lead - b.z);
  } else if (t && t.bullet && t.bullet.b) {
    const q = t.bullet.b, dist = Math.hypot(q.x - b.x, q.y - b.y, q.z - b.z), d = dirOf(q.yaw, q.pitch, [0, 0, 0]), lead = dist / (C.BSPEED * 2) * D.lead;
    want = yawPitchTo(q.x + d[0] * C.BSPEED * lead - b.x, q.y + d[1] * C.BSPEED * lead - b.y, q.z + d[2] * C.BSPEED * lead - b.z);
  }
  if (!want) want = [b.yaw, b.pitch];
  // 앞에 벽이 있으면 피해 가기
  const d = dirOf(b.yaw, b.pitch, _d);
  if (segHit(b.x, b.y, b.z, b.x + d[0] * 3, b.y + d[1] * 3, b.z + d[2] * 3, 0.1) >= 0) {
    for (const [oy, op] of [[0.8, 0], [-0.8, 0], [0, 0.7], [1.5, 0], [-1.5, 0], [0, -0.5]]) {
      const e = dirOf(b.yaw + oy, b.pitch + op, [0, 0, 0]);
      if (segHit(b.x, b.y, b.z, b.x + e[0] * 3, b.y + e[1] * 3, b.z + e[2] * 3, 0.1) < 0) { want = [b.yaw + oy, b.pitch + op]; break; }
    }
  }
  want[0] += Math.sin(b.age * 6 + ai.ph) * D.wob;
  const r = stepBullet(b, dt, angDiff(b.yaw, want[0]), want[1] - b.pitch, D.turn);
  if (r) b.dying = r === 'wall' ? 'wall' : 'fizzle';
}

// ================= 이벤트 (방장·참가자 공통) =================
function nameOf(id) { const p = G.players.get(id); return p ? p.name : '?'; }
function colOf(id) { const p = G.players.get(id); return p ? CSS[p.slot] : '#fff'; }

function applyEvent(e) {
  const m = me();
  switch (e.k) {
    case 'sp': {
      const p = G.players.get(e.id); if (!p) break;
      if (G.sim === 'guest') {
        p.x = e.x; p.z = e.z; p.yaw = e.yaw; p.alive = true; p.sp = e.s; p.b = null;
        if (p.id === G.meId) { p.pitch = 0; p.reload = 0.4; p.inv = C.INV; }
      }
      p.rx = p.x; p.rz = p.z; p.ryaw = p.yaw;
      if (p.vis) p.vis.g.position.set(p.x, 0, p.z);
      break;
    }
    case 'kill': {
      const v = G.players.get(e.v);
      if (v && G.sim === 'guest') { v.alive = false; v.b = null; v.killer = e.a; if (v.id === G.meId) v.reload = 0; }
      burst(e.x, e.y, e.z, v ? COLORS[v.slot] : 0xffffff, 60, 7, 0.9);
      burst(e.x, e.y, e.z, 0xffffff, 25, 4, 0.5);
      playAt(S.kill, e.x, e.y, e.z);
      feed(`<b style="color:${colOf(e.a)}">${esc(nameOf(e.a))}</b> ▸ <b style="color:${colOf(e.v)}">${esc(nameOf(e.v))}</b>`);
      if (G.inGame && m) {
        if (e.a === G.meId) showBanner('처치!', esc(nameOf(e.v)), 1.1);
        if (e.v === G.meId) { flash(0.5, '#ff3b30'); deadMsg(); }
      }
      break;
    }
    case 'cl': {
      burst(e.x, e.y, e.z, 0xffffff, 40, 6, 0.6);
      burst(e.x, e.y, e.z, 0xffd166, 40, 9, 0.8);
      playAt(S.clash, e.x, e.y, e.z, 1.4);
      feed(`<b style="color:${colOf(e.a)}">${esc(nameOf(e.a))}</b> ✕ <b style="color:${colOf(e.b)}">${esc(nameOf(e.b))}</b> 요격`);
      if (G.sim === 'guest' && m && (e.a === G.meId || e.b === G.meId) && m.b) { m.b = null; m.reload = C.RELOAD; }
      if (G.inGame && (e.a === G.meId || e.b === G.meId)) showBanner('요격!', '총알끼리 부딪쳤어요', 1.1);
      break;
    }
    case 'bx':
      if (G.sim === 'guest' && e.o === G.meId && m && m.b && m.b.id === e.i) { m.b = null; m.reload = C.RELOAD; }
      break;
    case 'bg': {
      if (G.sim === 'guest' && e.o === G.meId) break;     // 내 총알은 이미 처리
      const p = G.players.get(e.o);
      bulletFx(e.r, e.x, e.y, e.z, p ? p.slot : 0, e.o === G.meId);
      if (G.sim === 'guest' && p) p.b = null;
      break;
    }
    case 'rd':
      if (e.n > 0) G.round = e.n;
      if (!G.inGame) break;
      if (e.n > 0) showBanner(`라운드 ${e.n}`, `먼저 ${C.DUEL_WINS}승`, 2.2);
      else showBanner('개인전', `먼저 ${C.FFA_KILLS}킬 · 3분`, 2.2);
      break;
    case 're':
      if (!G.inGame) break;
      if (!e.w) showBanner('무승부', '둘 다 쓰러졌어요', 2);
      else if (e.w === G.meId) showBanner('라운드 승리', '', 2);
      else showBanner('라운드 패배', `${esc(nameOf(e.w))} 승`, 2);
      break;
    case 'ov':
      if (G.inGame) { G.overWhy = e.w; setTimeout(showOver, 1400); }
      break;
    case 'left':
      feed(`${esc(e.n || '?')} 님이 나갔어요`);
      break;
  }
}

// ================= 네트워크 메시지 =================
function packPlayer(p) {
  const b = p.b;
  return [p.id, r2(p.x), r2(p.z), r3(p.yaw), r3(p.pitch), (p.alive ? 1 : 0) | (p.inv > 0 ? 2 : 0), p.kills, p.deaths, p.wins,
    b ? [b.id, r2(b.x), r2(b.y), r2(b.z), r3(b.yaw), r3(b.pitch), r2(b.fuel)] : 0];
}
function sendSnap() {
  const msg = { t: 'sn', ph: G.phase, pt: r2(G.pt), tl: Math.round(G.tl), P: [...G.players.values()].map(packPlayer), E: G.evq };
  G.evq = [];
  G.link.broadcast(msg);
}
function sendSt() {
  const p = me(); if (!p || !G.link) return;
  const b = p.b;
  G.link.send({ t: 'st', s: p.sp, x: r2(p.x), z: r2(p.z), yaw: r3(p.yaw), pitch: r3(p.pitch), b: b ? [b.id, r2(b.x), r2(b.y), r2(b.z), r3(b.yaw), r3(b.pitch), r2(b.fuel), 0] : 0 });
}

// 방장: 참가자 상태 받기
function onRemoteSt(p, m) {
  if (m.s === p.sp && p.alive) { p.x = m.x; p.z = m.z; p.yaw = m.yaw; p.pitch = m.pitch; }
  const B = m.b;
  if (B) {
    const [id, x, y, z, yaw, pitch, fuel, end] = B;
    let b = p.b;
    if (b && b.id === id) { b.x = x; b.y = y; b.z = z; b.yaw = yaw; b.pitch = pitch; b.fuel = fuel; b.rt = G.time; }
    else if (id > p.lastBid && p.alive && G.phase === 'play') {
      p.lastBid = id;
      b = p.b = { id, x, y, z, hx: p.x, hy: C.EYE, hz: p.z, yaw, pitch, fuel, coast: C.COAST, age: 0, dying: null, rt: G.time, rx: x, ry: y, rz: z };
      playAt(S.fire, p.x, C.EYE, p.z);
    } else b = null;
    if (b && end) b.dying = end === 1 ? 'wall' : 'fizzle';
  } else if (p.b && !p.b.dying) p.b.dying = 'fizzle';
}

// 참가자: 스냅샷 받기
function onSnap(m) {
  for (const e of m.E || []) applyEvent(e);
  const prev = G.phase;
  G.phase = m.ph; G.pt = m.pt; G.tl = m.tl;
  if (prev === 'count' && G.phase === 'play') { S.tick(true); showBanner('시작!', '', 0.8); }
  for (const a of m.P) {
    const p = G.players.get(a[0]); if (!p) continue;
    const alive = !!(a[5] & 1);
    p.inv = a[5] & 2 ? 1 : 0; p.kills = a[6]; p.deaths = a[7]; p.wins = a[8];
    if (p.id === G.meId) { if (!alive && p.alive) { p.alive = false; p.b = null; } continue; }
    p.x = a[1]; p.z = a[2]; p.yaw = a[3]; p.pitch = a[4];
    if (!alive) p.alive = false; else if (!p.alive) { p.alive = true; p.rx = p.x; p.rz = p.z; }
    const B = a[9];
    if (B) {
      const [id, x, y, z, yaw, pitch, fuel] = B;
      if (p.b && p.b.id === id) Object.assign(p.b, { x, y, z, yaw, pitch, fuel, rt: G.time });
      else { p.b = { id, x, y, z, yaw, pitch, fuel, rt: G.time, rx: x, ry: y, rz: z }; playAt(S.fire, p.x, C.EYE, p.z); }
    } else p.b = null;
  }
}

function guestTick(dt) {
  const p = me(); if (!p) return;
  if (G.phase === 'count' || G.phase === 'roundEnd') G.pt = Math.max(0, G.pt - dt);
  if (G.phase === 'play' && G.mode === 'ffa') G.tl = Math.max(0, G.tl - dt);
  if (p.inv > 0) p.inv -= dt;
  controlLocal(p, dt);
  G.stT += dt;
  if (G.stT >= 1 / 30) { G.stT = 0; sendSt(); }
}

// ================= 3D 장면 =================
const canvas = $('cv');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !TOUCH, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, TOUCH ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xd98f78, 38, 120);
const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 500);
camera.rotation.order = 'YXZ';
scene.add(camera);

const SUN = new THREE.Vector3(-0.62, 0.42, 0.66).normalize();
{
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: SUN } },
    vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 sun;varying vec3 vP;void main(){float h=vP.y;
      vec3 top=vec3(.10,.13,.33),mid=vec3(.47,.30,.55),hor=vec3(1.,.63,.45);
      vec3 c=h>0.?mix(mix(hor,mid,smoothstep(0.,.22,h)),top,smoothstep(.22,.75,h)):hor*.8;
      float s=max(dot(vP,sun),0.);c+=vec3(1.,.75,.45)*pow(s,90.)*.45+vec3(1.,.95,.8)*smoothstep(.9985,.9995,s);
      gl_FragColor=vec4(c,1.);}`
  }));
  scene.add(sky);
  scene.add(new THREE.HemisphereLight(0xffe0c8, 0x6d5577, 2.2));
  const sun = new THREE.DirectionalLight(0xffc69a, 3.2);
  sun.position.copy(SUN).multiplyScalar(45);
  sun.castShadow = true;
  sun.shadow.mapSize.set(TOUCH ? 1024 : 2048, TOUCH ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 120 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  scene.add(sun);
}

function makeTex(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(60,30,20,${Math.random() * 0.06})`; g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); }
  if (kind === 'crate') {
    g.strokeStyle = 'rgba(70,35,10,.35)'; g.lineWidth = 3;
    for (let y = 0; y <= 128; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); }
    g.lineWidth = 8; g.strokeRect(4, 4, 120, 120);
    g.beginPath(); g.moveTo(8, 8); g.lineTo(120, 120); g.stroke();
  } else if (kind === 'ground') {
    g.strokeStyle = 'rgba(90,50,30,.10)'; g.lineWidth = 2; g.strokeRect(1, 1, 126, 126);
  } else {
    g.strokeStyle = 'rgba(70,40,30,.16)'; g.lineWidth = 2;
    g.strokeRect(1, 1, 126, 126); g.beginPath(); g.moveTo(0, 64); g.lineTo(128, 64); g.moveTo(64, 0); g.lineTo(64, 64); g.moveTo(32, 64); g.lineTo(32, 128); g.moveTo(96, 64); g.lineTo(96, 128); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const TEX = { tile: makeTex('tile'), crate: makeTex('crate'), ground: makeTex('ground') };
const lam = (color, map) => new THREE.MeshLambertMaterial(map ? { color, map } : { color });
const MAT = {
  wall: lam(0xd7bfa3, TEX.tile), hut: lam(0xefe3d0, TEX.tile), roof: lam(0xb8513b, TEX.tile),
  pillar: lam(0x2f8a90, TEX.tile), beam: lam(0x2f8a90, TEX.tile), low: lam(0xd2744f, TEX.tile),
  wall2: lam(0xe4d1b6, TEX.tile), crate: lam(0xcf9752, TEX.crate), stone: lam(0xcccccc, TEX.tile),
};
function scaledBox(w, h, d, tile) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile); }
  return g;
}
for (const b of BOXES) {
  const w = b.x1 - b.x0, h = b.y1 - b.y0, d = b.z1 - b.z0;
  const mesh = new THREE.Mesh(scaledBox(w, h, d, b.c === 'crate' ? Math.max(w, h) : 2), MAT[b.c] || MAT.stone);
  mesh.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
}
{
  TEX.ground.repeat.set(ARENA, ARENA);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(ARENA * 2, ARENA * 2), lam(0xd0ae86, TEX.ground));
  g.rotation.x = -Math.PI / 2; g.receiveShadow = true; scene.add(g);
  const out = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), lam(0xa47a5c));
  out.rotation.x = -Math.PI / 2; out.position.y = -0.03; scene.add(out);
  const paint = new THREE.MeshLambertMaterial({ color: 0xfff1dc });
  const ring = new THREE.Mesh(new THREE.RingGeometry(6.6, 7, 72), paint);
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.012; ring.receiveShadow = true; scene.add(ring);
  for (const s of [1, -1]) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(ARENA * 2 - 2, 0.35), paint);
    line.rotation.x = -Math.PI / 2; line.position.set(0, 0.012, s * 17.5); line.receiveShadow = true; scene.add(line);
  }
}

// 빛 번짐 텍스처
const GLOW = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();

// 파티클
const PMAX = 900, parts = [];
const pPos = new Float32Array(PMAX * 3), pCol = new Float32Array(PMAX * 3);
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const pts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.2, map: GLOW, vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
pts.frustumCulled = false; scene.add(pts);
function burst(x, y, z, color, n, speed, life, grav = 7) {
  const c = new THREE.Color(color);
  for (let i = 0; i < n && parts.length < PMAX; i++) {
    const u = rnd(-1, 1), a = rnd(0, TAU), s = Math.sqrt(1 - u * u), v = speed * rnd(0.3, 1);
    parts.push({ x, y, z, vx: s * Math.cos(a) * v, vy: u * v + speed * 0.2, vz: s * Math.sin(a) * v, life: life * rnd(0.5, 1), max: life, r: c.r, g: c.g, b: c.b, grav });
  }
}
function updParts(dt) {
  let n = 0;
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt;
    if (p.life <= 0) { parts.splice(i, 1); continue; }
    p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.y < 0.02) { p.y = 0.02; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
    const k = p.life / p.max;
    pPos[n * 3] = p.x; pPos[n * 3 + 1] = p.y; pPos[n * 3 + 2] = p.z;
    pCol[n * 3] = p.r * k; pCol[n * 3 + 1] = p.g * k; pCol[n * 3 + 2] = p.b * k;
    n++;
  }
  pGeo.setDrawRange(0, n);
  pGeo.attributes.position.needsUpdate = pGeo.attributes.color.needsUpdate = true;
}
function bulletFx(reason, x, y, z, slot, mine) {
  if (reason === 'wall') { burst(x, y, z, 0xffe2a8, 22, 5, 0.45); burst(x, y, z, COLORS[slot], 14, 3, 0.5); playAt(S.wall, x, y, z); }
  else { burst(x, y, z, COLORS[slot], 16, 2, 0.6, 1); playAt(S.fizzle, x, y, z, mine ? 1 : 0.7); }
}

// 아바타
function labelSprite(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = '700 34px "IBM Plex Sans KR", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 7; g.strokeStyle = 'rgba(20,16,40,.85)'; g.strokeText(text, 128, 34);
  g.fillStyle = color; g.fillText(text, 128, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.scale.set(1.7, 0.425, 1); s.position.y = 2.2;
  return s;
}
const GEO = {
  body: new THREE.CapsuleGeometry(0.3, 0.6, 4, 12), head: new THREE.SphereGeometry(0.21, 16, 12),
  visor: new THREE.BoxGeometry(0.32, 0.09, 0.14), gun: new THREE.BoxGeometry(0.09, 0.11, 0.55),
  ring: new THREE.RingGeometry(0.5, 0.64, 36), core: new THREE.SphereGeometry(0.055, 10, 8),
};
const MAT_SKIN = lam(0xf2e3cf), MAT_DARK = lam(0x2b2735);
function mkAvatar(p) {
  const col = COLORS[p.slot];
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: col, transparent: true });
  const body = new THREE.Mesh(GEO.body, bodyMat); body.position.y = 0.85;
  const head = new THREE.Mesh(GEO.head, MAT_SKIN); head.position.y = 1.58;
  const visor = new THREE.Mesh(GEO.visor, new THREE.MeshBasicMaterial({ color: col })); visor.position.set(0, 1.6, -0.15);
  const arm = new THREE.Group(); arm.position.set(0.27, 1.15, -0.05);
  const gun = new THREE.Mesh(GEO.gun, MAT_DARK); gun.position.z = -0.25; arm.add(gun);
  for (const m of [body, head, gun]) { m.castShadow = true; }
  const ring = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; ring.visible = false;
  const label = labelSprite(p.name, CSS[p.slot]);
  g.add(body, head, visor, arm, ring, label);
  scene.add(g);
  return { g, arm, ring, label, bodyMat, bullet: null };
}
function mkBulletVis(slot) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(GEO.core, new THREE.MeshBasicMaterial({ color: 0xffffff })); core.scale.z = 3.4;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: COLORS[slot], blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  glow.scale.set(0.9, 0.9, 1);
  g.add(core, glow); scene.add(g);
  const N = 44, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const trail = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.26, map: GLOW, vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  trail.frustumCulled = false; scene.add(trail);
  return { g, glow, trail, geo, pos, col, N, hist: [], c: new THREE.Color(COLORS[slot]), id: -1 };
}
function freeBulletVis(bv) {
  scene.remove(bv.g, bv.trail);
  bv.geo.dispose(); bv.trail.material.dispose(); bv.glow.material.dispose(); bv.g.children[0].material.dispose();
}
function dropVis(p) {
  if (!p.vis) return;
  const v = p.vis;
  scene.remove(v.g);
  v.bodyMat.dispose(); v.label.material.map.dispose(); v.label.material.dispose(); v.ring.material.dispose();
  if (v.bullet) freeBulletVis(v.bullet);
  p.vis = null;
}
function clearWorld() {
  for (const p of G.players.values()) dropVis(p);
  G.players.clear(); parts.length = 0; G.evq = [];
}

// 1인칭 총
const vm = new THREE.Group();
{
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.07, 0.34), lam(0x2e2a3a));
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.018, 0.2), new THREE.MeshBasicMaterial({ color: 0xff7a1a }));
  stripe.position.set(0, 0.025, -0.04);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.1, 0.05), lam(0x3c3648)); grip.position.set(0, -0.07, 0.09); grip.rotation.x = 0.25;
  vm.add(body, stripe, grip);
  vm.position.set(0.2, -0.17, -0.5);
  vm.userData.stripe = stripe;
  camera.add(vm);
}
let recoil = 0;

// ================= 렌더링 =================
let camMode = '', fov = 72, shake = 0;
function playAt(fn, x, y, z, boost = 1) {
  if (G.sim === 'demo') return;
  const c = camera.position, d = Math.hypot(x - c.x, y - c.y, z - c.z);
  fn(clamp(boost * 1.2 / (1 + d * 0.09), 0, 1.3));
}

function renderFrame(dt) {
  const m = me();
  // 아바타·총알
  for (const p of G.players.values()) {
    if (!p.vis) p.vis = mkAvatar(p);
    const v = p.vis;
    const smooth = (G.sim === 'guest' && p.id !== G.meId) || (G.sim === 'auth' && p.kind === 'remote');
    const k = smooth ? 1 - Math.exp(-dt * 14) : 1;
    p.rx += (p.x - p.rx) * k; p.rz += (p.z - p.rz) * k;
    p.ryaw += angDiff(p.ryaw, p.yaw) * k; p.rpitch += (p.pitch - p.rpitch) * k;
    v.g.position.set(p.rx, 0, p.rz); v.g.rotation.y = p.ryaw; v.arm.rotation.x = p.rpitch;
    const firstPerson = p.id === G.meId && !p.b && p.alive && G.sim !== 'demo';
    v.g.visible = p.alive && !firstPerson;
    v.label.visible = p.id !== G.meId;
    v.ring.visible = !!p.b;
    if (p.b) { const s = 1 + 0.15 * Math.sin(G.time * 10); v.ring.scale.set(s, s, s); }
    v.bodyMat.opacity = p.inv > 0 ? 0.45 + 0.3 * Math.sin(G.time * 25) : 1;
    // 총알
    const b = p.b;
    if (b) {
      if (!v.bullet || v.bullet.id !== b.id) {
        if (v.bullet) freeBulletVis(v.bullet);
        v.bullet = mkBulletVis(p.slot); v.bullet.id = b.id;
        b.rx = b.x; b.ry = b.y; b.rz = b.z;
      }
      const bv = v.bullet;
      if (smooth) {
        const d = dirOf(b.yaw, b.pitch, _d), ex = Math.min(G.time - b.rt, 0.15) * C.BSPEED, kk = 1 - Math.exp(-dt * 20);
        b.rx += (b.x + d[0] * ex - b.rx) * kk; b.ry += (b.y + d[1] * ex - b.ry) * kk; b.rz += (b.z + d[2] * ex - b.rz) * kk;
      } else { b.rx = b.x; b.ry = b.y; b.rz = b.z; }
      bv.g.position.set(b.rx, b.ry, b.rz);
      bv.g.rotation.set(b.pitch, b.yaw, 0, 'YXZ');
      const riding0 = p.id === G.meId && camMode === 'bullet';
      bv.glow.scale.setScalar(riding0 ? 0.3 : 0.9);
      bv.g.children[0].scale.set(riding0 ? 0.7 : 1, riding0 ? 0.7 : 1, riding0 ? 2.4 : 3.4);
      bv.glow.material.opacity = (b.fuel > 0 ? 1 : 0.5 + 0.5 * Math.sin(G.time * 30)) * (riding0 ? 0.55 : 1);
      bv.hist.unshift(b.rx, b.ry, b.rz);
      if (bv.hist.length > bv.N * 3) bv.hist.length = bv.N * 3;
      const riding = p.id === G.meId;
      const n = bv.hist.length / 3, skip = riding ? 4 : 0;
      for (let i = 0; i < n; i++) {
        bv.pos[i * 3] = bv.hist[i * 3]; bv.pos[i * 3 + 1] = bv.hist[i * 3 + 1]; bv.pos[i * 3 + 2] = bv.hist[i * 3 + 2];
        const f = i < skip ? 0 : Math.pow(1 - i / n, 1.6) * 0.9;
        bv.col[i * 3] = bv.c.r * f; bv.col[i * 3 + 1] = bv.c.g * f; bv.col[i * 3 + 2] = bv.c.b * f;
      }
      bv.geo.setDrawRange(0, n);
      bv.geo.attributes.position.needsUpdate = bv.geo.attributes.color.needsUpdate = true;
    } else if (v.bullet) { freeBulletVis(v.bullet); v.bullet = null; }
  }
  updParts(dt);

  // 카메라
  let mode, wantFov = 72;
  if (G.sim === 'demo' || !m) {
    mode = 'orbit';
    const a = G.time * 0.06;
    camera.position.set(Math.sin(a) * 30, 15, Math.cos(a) * 30);
    camera.lookAt(0, 1.5, 0);
  } else if (m.b) {
    mode = 'bullet'; wantFov = 84;
    const b = m.b, d = dirOf(b.yaw, b.pitch, _d);
    camera.position.set(b.rx - d[0] * 1.25, b.ry - d[1] * 1.25 + 0.24, b.rz - d[2] * 1.25);
    camera.rotation.set(b.pitch - 0.04, b.yaw, Math.sin(G.time * 3) * 0.02 * (1 + b.turn * 3));
  } else if (!m.alive) {
    mode = 'dead';
    const k = G.players.get(m.killer);
    const tx = k && k.alive ? k.rx : m.rx, tz = k && k.alive ? k.rz : m.rz;
    const want = new THREE.Vector3(m.rx + 2.5, 6.5, m.rz + 2.5);
    if (camMode !== 'dead') camera.position.set(m.rx, C.EYE, m.rz);
    camera.position.lerp(want, 1 - Math.exp(-dt * 2));
    camera.lookAt(tx, 1, tz);
  } else {
    mode = 'body';
    camera.position.set(m.rx, C.EYE, m.rz);
    camera.rotation.set(m.pitch, m.yaw, 0);
  }
  if (shake > 0) { shake = Math.max(0, shake - dt * 3); camera.position.x += rnd(-1, 1) * shake * 0.08; camera.position.y += rnd(-1, 1) * shake * 0.08; }
  camMode = mode;
  fov += (wantFov - fov) * (1 - Math.exp(-dt * 8));
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  vm.visible = mode === 'body';
  recoil = Math.max(0, recoil - dt * 6);
  vm.position.z = -0.5 + recoil * 0.06; vm.rotation.x = recoil * 0.25;
  if (m) vm.userData.stripe.material.color.set(m.reload > 0 ? 0x6b5d70 : COLORS[m.slot]);

  renderer.render(scene, camera);
}

// ================= HUD =================
const hud = $('hud'), ring = $('ring'), fuelT = $('fuelT'), warnEl = $('warn'), flashEl = $('flash'), bFire = $('bFire'), hintEl = $('hint');
let bannerT = 0, flashA = 0, scoreKey = '', lastCount = -1, warnBeep = 0;
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function showBanner(title, sub, t) {
  const el = $('banner');
  el.innerHTML = esc(title) + (sub ? `<small>${sub}</small>` : '');
  el.classList.add('show'); bannerT = t;
}
function flash(a, color = '#fff') { flashEl.style.background = color; flashA = Math.max(flashA, a); }
function feed(html) {
  if (!G.inGame) return;
  const el = document.createElement('div'); el.innerHTML = html;
  const f = $('feed'); f.prepend(el);
  while (f.children.length > 5) f.lastChild.remove();
  setTimeout(() => el.remove(), 5000);
}
function deadMsg() {
  const d = $('dead');
  d.innerHTML = G.mode === 'ffa' ? '쓰러졌어요<small>잠시 후 부활해요</small>' : '쓰러졌어요<small>다음 라운드를 기다려요</small>';
  d.hidden = false;
}
let toastT = 0;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3200); }

function updHud(dt) {
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('banner').classList.remove('show'); }
  flashA = Math.max(0, flashA - dt * 3); flashEl.style.opacity = flashA.toFixed(3);
  if (!G.inGame) return;
  const m = me(); if (!m) return;
  // 점수
  const ps = [...G.players.values()];
  let key, html;
  if (G.mode === 'duel') {
    const a = m, b = ps.find(p => p !== m) || m;
    key = `d${a.wins}${b.wins}${b.name}`;
    const pips = (p) => `<span class="pips">${Array.from({ length: C.DUEL_WINS }, (_, i) => `<i style="${i < p.wins ? 'background:' + CSS[p.slot] : ''}"></i>`).join('')}</span>`;
    html = `<span class="nm" style="color:${CSS[a.slot]}">${esc(a.name)}</span>${pips(a)}<span class="n">${a.wins} : ${b.wins}</span>${pips(b)}<span class="nm" style="color:${CSS[b.slot]}">${esc(b.name)}</span>`;
  } else {
    const t = Math.ceil(G.tl), mm = Math.floor(t / 60), ss = String(t % 60).padStart(2, '0');
    const sorted = [...ps].sort((x, y) => y.kills - x.kills);
    key = `f${mm}${ss}` + sorted.map(p => p.id + p.kills).join();
    html = `<span class="t">${mm}:${ss}</span>` + sorted.map(p => `<span class="ch"><i style="width:9px;height:9px;border-radius:50%;background:${CSS[p.slot]}"></i><b style="${p === m ? 'color:var(--acc2)' : ''}">${p.kills}</b></span>`).join('');
  }
  if (key !== scoreKey) { scoreKey = key; $('score').innerHTML = html; }
  // 카운트다운
  if (G.phase === 'count') {
    const c = Math.ceil(G.pt);
    if (c !== lastCount && c > 0) { lastCount = c; S.tick(); showBanner(String(c), G.mode === 'duel' ? `라운드 ${G.round || ''}`.trim() : '준비', 0.9); }
  } else if (lastCount > 0 && G.sim !== 'guest' && G.phase === 'play') { lastCount = -1; S.tick(true); showBanner('시작!', '', 0.8); }
  else if (G.phase !== 'count') lastCount = -1;
  // 조준점·연료
  const C0 = 276.5;
  if (m.b) {
    const f = m.b.fuel / C.FUEL;
    ring.style.stroke = f > 0 ? (f < 0.3 ? '#ff6d61' : '#ffd166') : '#ff6d61';
    ring.setAttribute('stroke-dashoffset', String(C0 * (1 - f)));
    fuelT.textContent = f > 0 ? m.b.fuel.toFixed(1) : '연료 없음';
  } else {
    const f = 1 - m.reload / C.RELOAD;
    ring.style.stroke = f >= 1 ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.45)';
    ring.setAttribute('stroke-dashoffset', String(C0 * (1 - f)));
    fuelT.textContent = '';
  }
  $('xh').style.opacity = m.alive && G.phase !== 'over' ? 1 : 0;
  if (m.alive) $('dead').hidden = true;
  // 위험 경고: 내 몸으로 날아오는 적 총알
  let w = 0;
  if (m.alive) for (const q of ps) {
    if (q === m || !q.b) continue;
    const b = q.b, dx = m.x - b.rx, dy = 1.1 - b.ry, dz = m.z - b.rz, dist = Math.hypot(dx, dy, dz);
    const d = dirOf(b.yaw, b.pitch, _d), cos = (dx * d[0] + dy * d[1] + dz * d[2]) / (dist + 1e-6);
    if (dist < 10 && cos > 0.55) w = Math.max(w, (1 - dist / 10) * (0.4 + 0.6 * cos));
  }
  warnEl.style.opacity = (w * (0.7 + 0.3 * Math.sin(G.time * 18))).toFixed(3);
  warnBeep -= dt;
  if (w > 0.25 && warnBeep <= 0) { S.beep(); warnBeep = 0.55 - w * 0.35; }
  // 바람 소리
  S.setWhoosh(m.b ? 1 : 0, m.b ? m.b.turn : 0);
  // 버튼·안내
  if (TOUCH) {
    bFire.textContent = m.b ? '복귀' : '발사';
    bFire.classList.toggle('steer', !!m.b);
    bFire.style.setProperty('--p', m.b ? (m.b.fuel / C.FUEL).toFixed(3) : (1 - m.reload / C.RELOAD).toFixed(3));
    bFire.disabled = !m.alive || G.phase !== 'play';
    hintEl.hidden = true;
  } else {
    hintEl.hidden = false;
    hintEl.textContent = m.b ? '마우스로 조종 · 우클릭 / Space 복귀' : !m.alive ? '' : '클릭 발사 · WASD 이동';
  }
}

// ================= 결과 화면 =================
function showOver() {
  if (!G.inGame || G.phase !== 'over' || G.overShown) return;
  G.overShown = true;
  if (document.pointerLockElement) document.exitPointerLock();
  $('pause').hidden = true;
  const ps = [...G.players.values()];
  const duel = G.mode === 'duel';
  ps.sort((a, b) => duel ? b.wins - a.wins : (b.kills - a.kills) || (a.deaths - b.deaths));
  const m = me();
  const top = duel ? ps[0].wins : ps[0].kills;
  const tied = ps.filter(p => (duel ? p.wins : p.kills) === top);
  let title, sub;
  if (ps.length < 2 || G.overWhy === 'alone') { title = '게임 종료'; sub = '상대가 모두 나갔어요'; }
  else if (m && tied.includes(m)) { title = tied.length > 1 ? '공동 1위' : '승리!'; sub = duel ? `${m.wins} : ${ps.find(p => p !== m).wins}` : `${m.kills}킬`; }
  else { title = '패배'; sub = `${esc(tied[0].name)} 님이 이겼어요`; }
  if (G.overWhy === 'time' && G.mode === 'ffa') sub += ' · 시간 종료';
  $('oTitle').textContent = title; $('oTitle').style.color = title === '패배' ? 'var(--ink)' : 'var(--acc2)';
  $('oSub').innerHTML = sub;
  $('oList').innerHTML = `<tr><th>순위</th><th>이름</th>${duel ? '<th>승</th>' : '<th>킬</th><th>데스</th>'}</tr>` +
    ps.map((p, i) => `<tr class="${p === m ? 'me' : ''}"><td>${i + 1}</td><td><i style="background:${CSS[p.slot]}"></i>${esc(p.name)}</td>${duel ? `<td>${p.wins}</td>` : `<td>${p.kills}</td><td>${p.deaths}</td>`}</tr>`).join('');
  const B = $('oBtns'); B.innerHTML = '';
  const btn = (txt, cls, fn) => { const b = document.createElement('button'); b.className = 'btn ' + cls; b.textContent = txt; b.onclick = () => { S.click(); fn(); }; B.append(b); };
  if (G.net === 'guest') {
    const p = document.createElement('p'); p.className = 'msg'; p.textContent = '방장이 다음 판을 고르는 중이에요'; B.append(p);
    btn('나가기', 'ghost', leaveGame);
  } else if (G.net === 'host') {
    btn('다시 하기', 'pri', () => startFromLobby());
    btn('대기실로', 'sec', () => { G.link.broadcast({ t: 'lobby' }); backToLobby(); });
    btn('방 닫기', 'ghost', leaveGame);
  } else {
    btn('다시 하기', 'pri', () => startFromLobby());
    btn('메뉴로', 'ghost', leaveGame);
  }
  $('over').hidden = false;
}

// ================= 화면 전환 =================
function showScreen(id) {
  for (const s of ['menu', 'lobby', 'over', 'confirm', 'pause']) $(s).hidden = s !== id;
  hud.hidden = id !== 'game';
}
function startDemo() {
  G.sim = 'demo'; G.inGame = false; G.meId = null; G.mode = 'ffa'; G.diff = 'normal';
  clearWorld();
  ['봇 1', '봇 2', '봇 3', '봇 4'].forEach((n, i) => G.players.set('d' + i, mkPlayer('d' + i, n, i, 'bot')));
  const sp = [...SPAWNS_FFA].sort(() => Math.random() - 0.5);
  [...G.players.values()].forEach((p, i) => spawnAt(p, sp[i]));
  G.evq = []; G.phase = 'play'; G.tl = 1e9;
  S.setWhoosh(0);
}
function enterGame() {
  G.inGame = true; scoreKey = ''; lastCount = -1;
  $('feed').innerHTML = ''; $('dead').hidden = true; $('banner').classList.remove('show');
  showScreen('game');
  $('bFire').hidden = !TOUCH; $('joyHint').hidden = !TOUCH;
  if (TOUCH) {
    setTimeout(() => { $('joyHint').hidden = true; }, 6000);
    try { document.documentElement.requestFullscreen?.().catch(() => {}); } catch (_) {}
    try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch (_) {}
  } else if (!inp.locked && !inp.dragLook) $('pause').hidden = false;
}

function rosterFromLobby() {
  const humans = G.lobby.map(l => ({ id: l.id, name: l.name }));
  const L = G.lob;
  let bots = L.mode === 'duel' ? Math.max(0, 2 - humans.length) : clamp(L.bots, 0, MAX_PLAYERS - humans.length);
  const list = [...humans];
  for (let i = 1; i <= bots; i++) list.push({ id: 'b' + i, name: '봇 ' + i, bot: 1 });
  return list.map((r, i) => ({ ...r, slot: i }));
}
function startFromLobby() {
  const roster = rosterFromLobby();
  if (roster.length < 2) { toast('2명 이상이어야 해요'); return; }
  G.mode = G.lob.mode; G.diff = G.lob.diff;
  G.sim = 'auth'; G.meId = G.myId = 'h';
  if (G.net === 'host') G.link.broadcast({ t: 'go', mode: G.mode, diff: G.diff, roster });
  startMatch(roster);
  enterGame();
}
function guestStart(m) {
  G.sim = 'guest'; G.meId = G.myId; G.mode = m.mode; G.diff = m.diff;
  clearWorld();
  m.roster.forEach(r => G.players.set(r.id, mkPlayer(r.id, r.name, r.slot, r.id === G.meId ? 'local' : r.bot ? 'bot' : 'remote')));
  G.phase = 'count'; G.pt = 3; G.overShown = false; G.round = 0; G.tl = C.FFA_TIME;
  enterGame();
}
function backToLobby() {
  G.inGame = false;
  if (document.pointerLockElement) document.exitPointerLock();
  startDemo();
  showScreen('lobby');
  renderLobby();
}
function leaveGame() {
  if (G.link) { try { G.link.close(); } catch (_) {} }
  G.link = null; G.net = null; G.lobby = [];
  if (document.pointerLockElement) document.exitPointerLock();
  startDemo();
  showScreen('menu');
  if (location.search.includes('room=')) history.replaceState(null, '', location.pathname + (LOCAL ? '?local' : ''));
}

// ================= 메뉴 =================
const store = { get(k, d) { try { const v = localStorage.getItem('bp-' + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } }, set(k, v) { try { localStorage.setItem('bp-' + k, JSON.stringify(v)); } catch (_) {} } };
const solo = { mode: store.get('mode', 'duel'), bots: store.get('bots', 2), diff: store.get('diff', 'normal') };
const nick = $('nick');
nick.value = store.get('nick', '') || '조종사' + Math.floor(10 + Math.random() * 90);
const myName = () => (nick.value.trim().replace(/\s+/g, ' ').slice(0, 10) || '조종사');
nick.addEventListener('change', () => store.set('nick', myName()));

function bindSeg(id, get, set) {
  const el = $(id);
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; S.unlock(); S.click(); set(b.dataset.v); });
  return () => { const v = String(get()); for (const b of el.children) b.classList.toggle('on', b.dataset.v === v); };
}
const rMode = bindSeg('sMode', () => solo.mode, v => { solo.mode = v; store.set('mode', v); renderMenu(); });
const rBots = bindSeg('sBots', () => solo.bots, v => { solo.bots = +v; store.set('bots', +v); renderMenu(); });
const rDiff = bindSeg('sDiff', () => solo.diff, v => { solo.diff = v; store.set('diff', v); renderMenu(); });
function renderMenu() {
  rMode(); rBots(); rDiff();
  for (const b of $('sBots').children) b.disabled = solo.mode === 'duel';
  if (solo.mode === 'duel') for (const b of $('sBots').children) b.classList.toggle('on', b.dataset.v === '1');
}
function menuMsg(t, bad) { const m = $('mMsg'); m.textContent = t; m.classList.toggle('bad', !!bad); }

$('bSolo').onclick = () => {
  S.unlock(); S.click(); store.set('nick', myName());
  G.net = null; G.link = null;
  G.lobby = [{ id: 'h', name: myName() }];
  G.lob = { mode: solo.mode, bots: solo.mode === 'duel' ? 1 : solo.bots, diff: solo.diff };
  startFromLobby();
};

$('bHost').onclick = () => {
  S.unlock(); S.click(); store.set('nick', myName());
  menuMsg('방을 만드는 중…');
  const link = createHost();
  G.link = link; G.net = 'host'; G.gseq = 0;
  G.lobby = [{ id: 'h', name: myName(), cid: null }];
  G.lob = { mode: 'duel', bots: 0, diff: 'normal' };
  link.on('stage', t => menuMsg(t));
  link.on('error', t => { if (G.link !== link) return; menuMsg(t, true); leaveGame(); menuMsg(t, true); });
  link.on('open', code => {
    if (G.link !== link) return;
    $('lCode').textContent = code; G.code = code;
    menuMsg(''); showScreen('lobby'); renderLobby();
  });
  link.on('join', cid => { /* 'hi' 메시지를 기다려요 */ });
  link.on('data', (cid, m) => hostOnData(cid, m));
  link.on('leave', cid => hostOnLeave(cid));
};

function hostOnData(cid, m) {
  if (!m || typeof m !== 'object') return;
  if (m.t === 'hi') {
    if (G.lobby.some(l => l.cid === cid)) return;
    if (G.inGame) { G.link.kick(cid, { t: 'deny', r: '이미 게임이 진행 중이에요. 이번 판이 끝나면 다시 들어와 주세요' }); return; }
    if (G.lobby.length >= MAX_PLAYERS) { G.link.kick(cid, { t: 'deny', r: `방이 꽉 찼어요 (최대 ${MAX_PLAYERS}명)` }); return; }
    const name = String(m.name || '').trim().slice(0, 10) || '친구';
    const id = 'g' + (++G.gseq);
    G.lobby.push({ id, name, cid });
    G.link.send(cid, { t: 'wel', id, code: G.code });
    renderLobby(); S.click();
  } else if (m.t === 'st' && G.inGame) {
    const l = G.lobby.find(l => l.cid === cid);
    const p = l && G.players.get(l.id);
    if (p) onRemoteSt(p, m);
  }
}
function hostOnLeave(cid) {
  const i = G.lobby.findIndex(l => l.cid === cid);
  if (i < 0) return;
  const [l] = G.lobby.splice(i, 1);
  if (G.inGame && G.players.has(l.id)) {
    const p = G.players.get(l.id);
    dropVis(p); G.players.delete(l.id);
    emit({ k: 'left', id: l.id, n: l.name });
    G.link.broadcast({ t: 'ro', ids: [...G.players.keys()] });
    if (G.phase !== 'over' && G.players.size < 2) endMatch('alone');
  } else toast(`${l.name} 님이 나갔어요`);
  renderLobby();
}

function lobbyIssue() {
  const n = G.lobby.length, L = G.lob;
  if (L.mode === 'duel' && n > 2) return '1대1은 2명까지예요. 개인전을 골라 주세요';
  const total = L.mode === 'duel' ? 2 : n + clamp(L.bots, 0, MAX_PLAYERS - n);
  if (total < 2) return '혼자면 봇을 1명 이상 넣거나 친구를 기다려 주세요';
  return '';
}
const lMode = bindSeg('lMode', () => G.lob.mode, v => { if (G.net !== 'host') return; G.lob.mode = v; renderLobby(); });
const lBots = bindSeg('lBots', () => G.lob.bots, v => { if (G.net !== 'host') return; G.lob.bots = +v; renderLobby(); });
const lDiff = bindSeg('lDiff', () => G.lob.diff, v => { if (G.net !== 'host') return; G.lob.diff = v; renderLobby(); });
function renderLobby() {
  const host = G.net === 'host';
  const n = G.lobby.length;
  if (host) G.lob.bots = clamp(G.lob.bots, 0, MAX_PLAYERS - n);
  lMode(); lBots(); lDiff();
  const L = G.lob;
  const botsShown = L.mode === 'duel' ? Math.max(0, 2 - n) : L.bots;
  for (const b of $('lBots').children) { b.disabled = !host || L.mode === 'duel' || +b.dataset.v > MAX_PLAYERS - n; b.classList.toggle('on', +b.dataset.v === botsShown); }
  for (const b of $('lMode').children) b.disabled = !host;
  for (const b of $('lDiff').children) b.disabled = !host || botsShown === 0;
  const list = [...G.lobby.map(l => ({ name: l.name, tag: l.id === 'h' ? '방장' : '', me: l.id === G.myId }))];
  for (let i = 1; i <= botsShown && list.length < MAX_PLAYERS; i++) list.push({ name: '봇 ' + i, tag: '봇' });
  $('lList').innerHTML = list.map((p, i) => `<li><i style="background:${CSS[i]}"></i><span>${esc(p.name)}${p.me ? ' (나)' : ''}</span><small>${p.tag}</small></li>`).join('');
  const issue = lobbyIssue();
  $('bStart').hidden = !host;
  $('bStart').disabled = !!issue;
  $('lMsg').textContent = host ? (issue || (n < 2 ? '친구에게 방 코드를 알려 주세요. 봇이랑 바로 시작해도 돼요' : '준비되면 시작하세요')) : '방장이 시작하기를 기다리는 중이에요';
  if (host && G.link) G.link.broadcast({ t: 'lob', list: G.lobby.map(l => ({ id: l.id, name: l.name })), lob: G.lob, code: G.code });
}
$('bStart').onclick = () => { S.unlock(); S.click(); if (!lobbyIssue()) startFromLobby(); };
$('bLeave').onclick = () => { S.click(); leaveGame(); };
$('bCopy').onclick = async () => {
  const url = location.origin + location.pathname + '?room=' + (G.code || '') + (LOCAL ? '&local' : '');
  try { await navigator.clipboard.writeText(url); toast('초대 링크를 복사했어요'); }
  catch (_) { toast(url); }
};

function joinRoom(code) {
  S.unlock(); S.click(); store.set('nick', myName());
  if (!/^\d{4}$/.test(code)) { menuMsg('방 코드는 숫자 4자리예요', true); return; }
  menuMsg('접속하는 중…');
  const link = createGuest(code);
  G.link = link; G.net = 'guest'; G.code = code;
  link.on('stage', t => { if (G.link === link) menuMsg(t); });
  link.on('error', t => { if (G.link !== link) return; leaveGame(); menuMsg(t, true); });
  link.on('peer', () => { link.send({ t: 'hi', name: myName() }); });
  link.on('close', () => { if (G.link !== link) return; leaveGame(); menuMsg('방장과 연결이 끊겼어요', true); toast('방장과 연결이 끊겼어요'); });
  link.on('data', m => guestOnData(link, m));
}
function guestOnData(link, m) {
  if (!m || typeof m !== 'object' || G.link !== link) return;
  if (m.t === 'wel') { G.myId = m.id; $('lCode').textContent = m.code || G.code; menuMsg(''); showScreen('lobby'); }
  else if (m.t === 'lob') {
    G.lobby = m.list; G.lob = m.lob;
    if (!G.inGame) { showScreen('lobby'); renderLobby(); }
  }
  else if (m.t === 'go') guestStart(m);
  else if (m.t === 'sn' && G.inGame) onSnap(m);
  else if (m.t === 'ro' && G.inGame) { for (const id of [...G.players.keys()]) if (!m.ids.includes(id)) { dropVis(G.players.get(id)); G.players.delete(id); } }
  else if (m.t === 'lobby') backToLobby();
  else if (m.t === 'deny') { const r = m.r; leaveGame(); menuMsg(r, true); }
}
$('bJoin').onclick = () => joinRoom($('code').value.trim());
$('code').addEventListener('keydown', e => { if (e.key === 'Enter') joinRoom($('code').value.trim()); });
$('code').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); });

// ================= 게임 중 메뉴 =================
$('bMenu').onclick = () => {
  S.click();
  if (document.pointerLockElement) document.exitPointerLock();
  $('cSub').textContent = G.net === 'host' ? '방장이 나가면 모두의 게임이 끝나요' : G.net === 'guest' ? '방에서 나가요' : '연습을 그만둬요';
  $('confirm').hidden = false; $('pause').hidden = true;
};
$('cNo').onclick = () => { S.click(); $('confirm').hidden = true; if (!TOUCH && !inp.dragLook && G.inGame && $('over').hidden) lockPointer(); };
$('cYes').onclick = () => { S.click(); leaveGame(); };
$('bResume').onclick = () => { S.unlock(); lockPointer(); };
$('bQuit1').onclick = () => { S.click(); leaveGame(); };

// ================= 입력 처리 =================
function lockPointer() {
  if (TOUCH) return;
  try {
    const r = canvas.requestPointerLock();
    if (r && r.catch) r.catch(() => { inp.dragLook = true; $('pause').hidden = true; });
  } catch (_) { inp.dragLook = true; $('pause').hidden = true; }
}
document.addEventListener('pointerlockchange', () => {
  inp.locked = document.pointerLockElement === canvas;
  if (inp.locked) { $('pause').hidden = true; inp.dragLook = false; }
  else if (G.inGame && !TOUCH && $('over').hidden && $('confirm').hidden && !inp.dragLook) $('pause').hidden = false;
});
canvas.addEventListener('mousedown', e => {
  if (!G.inGame || TOUCH) return;
  S.unlock();
  if (!inp.locked && !inp.dragLook) { lockPointer(); return; }
  const m = me();
  if (e.button === 0) { if (m && !m.b) inp.fire = true; }
  else if (e.button === 2) inp.cancel = true;
});
canvas.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('mousemove', e => {
  if (!G.inGame) return;
  if (inp.locked || (inp.dragLook && e.buttons)) { inp.look[0] -= e.movementX * SENS; inp.look[1] -= e.movementY * SENS; }
});
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  inp.keys[e.code] = true;
  if (G.inGame && e.code === 'Space') { e.preventDefault(); inp.cancel = true; }
});
addEventListener('keyup', e => { inp.keys[e.code] = false; });
addEventListener('blur', () => { inp.keys = {}; });

// 터치: 왼쪽 = 조이스틱, 오른쪽 = 시점/조종
const touch = { joy: null, look: null, jx: 0, jy: 0, lx: 0, ly: 0 };
const joyEl = $('joy'), knob = joyEl.firstElementChild;
canvas.addEventListener('touchstart', e => {
  if (!G.inGame) return;
  e.preventDefault(); S.unlock();
  for (const t of e.changedTouches) {
    if (t.clientX < innerWidth * 0.42 && touch.joy == null) {
      touch.joy = t.identifier; touch.jx = t.clientX; touch.jy = t.clientY;
      joyEl.style.left = t.clientX + 'px'; joyEl.style.top = t.clientY + 'px'; joyEl.classList.add('on'); knob.style.transform = '';
      $('joyHint').hidden = true;
    } else if (touch.look == null) { touch.look = t.identifier; touch.lx = t.clientX; touch.ly = t.clientY; }
  }
}, { passive: false });
canvas.addEventListener('touchmove', e => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier === touch.joy) {
      let dx = t.clientX - touch.jx, dy = t.clientY - touch.jy;
      const l = Math.hypot(dx, dy), R = 52;
      if (l > R) { dx *= R / l; dy *= R / l; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      inp.joy[0] = dx / R; inp.joy[1] = -dy / R;
    } else if (t.identifier === touch.look) {
      inp.look[0] -= (t.clientX - touch.lx) * TSENS; inp.look[1] -= (t.clientY - touch.ly) * TSENS;
      touch.lx = t.clientX; touch.ly = t.clientY;
    }
  }
}, { passive: false });
const touchEnd = e => {
  for (const t of e.changedTouches) {
    if (t.identifier === touch.joy) { touch.joy = null; inp.joy[0] = inp.joy[1] = 0; joyEl.classList.remove('on'); }
    if (t.identifier === touch.look) touch.look = null;
  }
};
canvas.addEventListener('touchend', touchEnd); canvas.addEventListener('touchcancel', touchEnd);
bFire.addEventListener('touchstart', e => {
  e.preventDefault(); S.unlock();
  const m = me(); if (!m) return;
  if (m.b) inp.cancel = true; else inp.fire = true;
}, { passive: false });
bFire.addEventListener('click', () => { const m = me(); if (!m) return; if (m.b) inp.cancel = true; else inp.fire = true; });

// ================= 루프 =================
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// 시뮬레이션은 실제 흐른 시간만큼 진행 (화면이 느려도 게임 속도는 같게, 방장 화면이 버벅여도 판정은 계속)
let simLast = performance.now();
function simulate() {
  const now = performance.now();
  let el = Math.min(0.5, (now - simLast) / 1000); simLast = now;
  while (el > 1e-4) {
    const dt = Math.min(1 / 30, el); el -= dt;
    G.time += dt;
    if (G.sim === 'guest') guestTick(dt); else authTick(dt);
  }
}
setInterval(simulate, 25);
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, Math.max(0.001, (now - last) / 1000)); last = now;
  simulate();
  renderFrame(dt);
  updHud(dt);
  requestAnimationFrame(frame);
}

// 시작
renderMenu();
startDemo();
showScreen('menu');
{
  const q = new URLSearchParams(location.search).get('room');
  if (q && /^\d{4}$/.test(q)) { $('code').value = q; menuMsg('초대받은 방이에요. 닉네임을 정하고 참가를 눌러 주세요'); }
}
requestAnimationFrame(frame);

// 테스트용 핸들
window.__bp = { G, inp, C, me, mkBullet };
