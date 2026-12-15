// 증강 오목 — 규칙·증강·봇·도트 화면·멀티플레이
// 화면: pixelcore로 그린 마루 장면(scenes.js) 위에 투명 캔버스(#ov)를 겹쳐 격자·돌·HUD를 도트로 그려요.
// 멀티: 방장 브라우저가 모든 수를 검사한 뒤 { 수, 난수 시드 }를 참가자에게 보내고, 두 기기가 같은 수를 같은 시드로 재생해요.
//       (알까기 물리·고양이·밥상 엎기 같은 무작위 연출도 두 화면에서 똑같이 나와요.) 매 턴 시작마다 방장 상태로 한 번 더 맞춰요.
import { createApp } from '../lib/pixelcore.min.js';
import { W as FW, H as FH, sceneV2, BOARD2 } from './scenes.js';
import { createLink } from './net.js';
import { PEER_OPTIONS } from './config.js';

/* ================= constants ================= */
const N = 15, NN = 225, BS = 240, BM = 8, BC = 16;
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const QS = new URLSearchParams(location.search);
const X = (i) => i % N, Y = (i) => (i / N) | 0, I = (x, y) => y * N + x, inb = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
// 시드 난수: 같은 시드면 두 기기에서 같은 값이 나와요 (게임 결과에 영향을 주는 무작위는 전부 이걸 써요)
let RS = 1;
function seed(s) { RS = (s >>> 0) || 1; }
function rand() { RS = (RS + 0x6d2b79f5) | 0; let t = Math.imul(RS ^ (RS >>> 15), 1 | RS); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const newSeed = () => (Math.random() * 4294967296) >>> 0;
const rnd = (n) => Math.floor(rand() * n);
const sleep = (ms) => new Promise((r) => setTimeout(r, RM ? Math.min(ms, 60) : ms));
const ease = (t) => 1 - (1 - t) ** 3;
const $ = (id) => document.getElementById(id);
const shuffle = (a) => { for (let k = a.length - 1; k > 0; k--) { const j = rnd(k + 1); [a[k], a[j]] = [a[j], a[k]]; } return a; };
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const DIR8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], DIR4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const AUG = {
  fire: { n: '불타는 돌', t: 'target', s: '3턴 안에 사용 · 주위 8칸 태움', d: '활활 타는 돌이 적이고 아군이고 주변을 몽땅 태워버립니다!' },
  alk: { n: '게임 잘못 찾아오셨어요!', t: 'target', s: '돌 놓고 알까기', d: '어라, 여긴 오목인데? 돌을 튕겨서 판 밖으로 날려버립니다!' },
  table: { n: '밥상 엎기', t: 'target', s: '3×3 섞기 · 턴 소모', d: '참다못해 밥상을 엎어버립니다! 주변 돌이 뒤죽박죽!' },
  cat: { n: '고양이 난입', t: 'instant', s: '3×3 고양이 · 쓰고 나서 둠', d: '고양이가 들이닥쳐 판을 흐트러뜨려 버립니다!' },
  brain: { n: '브레인 악셀!', t: 'instant', s: '3턴 · 4초 제한 · 승률 표시', d: '수를 놓는 제한시간이 4초로 줄어들지만 각 수의 승리 확률이 색깔로 보입니다!' },
  lonely: { n: '전 혼자 있고 싶은데요', t: 'passive', s: '외톨이 돌 5개면 승리', d: '주위 8칸에 아무 돌도 없는 돌의 개수가 5개일 시 승리합니다!' },
  neutral: { n: '중립국,중립국,중립국', t: 'target', s: '2×2 · 7턴 · 턴 소모', d: '바둑판은 또 다른 광장입니다! 2×2로 이루어진 구역을 원하는 위치에 생성하고, 중립 구역에서 이루어진 오목은 인정되지 않습니다!' },
  save: { n: '저축은 좋은 습관', t: 'instant', s: '4턴 뒤 2개 · 턴 소모', d: '저축을 하는 당신, 현명하십니다! 이번 턴에 돌 놓는 걸 포기하고 4턴 후 2개의 돌을 놓을 수 있습니다. 단, 그 턴에 오목을 완성할 수는 없습니다.' },
  stock: { n: '주식은 현명한 선택', t: 'instant', s: '2턴 뒤 0~2개 · 턴 소모', d: '주식은 현명한 선택이 될 수 있습니다. 폭락하면 지면 그만이야~ 2턴 뒤 일정한 확률로 돌을 0, 1, 2개로 돌려받을 수 있습니다.' },
  pawn: { n: '진짜 당신은 게임 잘못 찾아 오셨는데요', t: 'instant', s: '다음 돌이 폰', d: '다음에 두는 수가 체스의 폰으로 변신합니다! 폰의 역할을 수행하며 1턴당 1칸씩 돌을 놓는 대신 이동할 수 있고, 대각선에 위치한 돌을 잡을 수 있습니다! P.S. 맨 끝에서 맨 끝까지 이동한다면 특별한 일이 있을지도?' },
  faster: { n: '더더더빠른 증강', t: 'passive', s: '증강 주기 4수', d: '더더더 빠르게 게임을 굴리고 싶은 당신에게 좋은 선택지입니다. 다음 증강부터는 4수째 둘 때마다 증강을 선택할 수 있습니다.' },
  cham: { n: '나는야 카멜레온', t: 'instant', s: '다음 돌 위장', d: '상대를 교란시킬 수 있습니다. 다음에 두는 수가 상대에게는 상대방의 돌로 보이게 됩니다!' },
  rain: { n: '잔비', t: 'instant', s: '5턴 · 25% 미끄러짐', d: '추적추적 하늘에서 비가 내리네요... 5턴간 비가 내려 돌이 미끄러질 확률이 생깁니다!' },
  flip: { n: '흑백 반전', t: 'instant', s: '흑백 뒤집기 · 턴 소모', d: '막막하신가요? 이번 턴을 날리는 대신 흑과 백의 돌 위치가 바뀌게 됩니다!' },
  meal: { n: '밥 먹을 시간!', t: 'trap', s: '', d: '밥먹자!' },
  annoy: { n: '게임이란 자고로 상대방을 빡치게 하는...', t: 'instant', s: '상대 돌 무작위 이동', d: '게임이란 자고로 상대를 빡치게 하기 위한 것입니다! 1~3턴 중 무작위 턴 동안 상대방이 둔 돌이 무작위 위치로 이동합니다!' },
};
const KEYS = Object.keys(AUG);

/* ================= players and modes ================= */
// MODE: 'solo'(봇과 연습) | 'host'(방장) | 'guest'(참가자). 플레이어 번호 1 = 흑(먼저), 2 = 백. ME는 이 기기의 플레이어.
let MODE = 'solo', ME = 1, OP = 2, myName = '', oppName = '봇';
const who = (p) => (p === ME ? '나' : p === OP ? '상대' : '');
const nm = (p) => (p === ME ? '내' : '상대');
const colN = (p) => (p === 1 ? '흑' : '백');
const cleanName = (s) => String(s || '').replace(/[<>&"']/g, '').trim().slice(0, 8);

/* ================= state ================= */
let S = null, NZ = new Uint8Array(NN), view = null, fx = [], fxu = [], sparks = [], drag = null, GEN = 0;
const ui = { mode: 'play', sel: -1, arm: null, busy: true, acting: false, alkI: -1, aim: null, pawnI: -1, pend: -1, pick: null, flash: 0, land: false, toast: null, hits: [], hover: null, phase: 'menu' };
function fresh() {
  return { b: Array(NN).fill(0), m: Array(NN).fill(null), turn: 1, n: [0, 0, 0], hand: { 1: [], 2: [] }, pas: { 1: {}, 2: {} }, log: [], over: 0, why: '', win: null, last: -1, seq: 0,
    botAug: true, timerOff: false, pickAt: [0, 0, 0], every: [0, 5, 5], uid: 1, left: 1, noFive: false, phase: 'begin', zones: [], rain: null, brain: [0, 0, 0], due: [], curse: { 1: null, 2: null }, armPawn: [0, 0, 0], armCham: [0, 0, 0] };
}
function rebuildNZ() { NZ = new Uint8Array(NN); for (const z of S.zones) for (const i of z.cells) NZ[i] = 1; }

/* ================= rules ================= */
const WIN = [];
const LINES = [[1, 0], [0, 1], [1, 1], [1, -1]];
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (const [dx, dy] of LINES) { if (!inb(x + dx * 4, y + dy * 4)) continue; const w = []; for (let k = 0; k < 5; k++) w.push(I(x + dx * k, y + dy * k)); w.dx = dx; w.dy = dy; WIN.push(w); }
const colorAt = (b, x, y) => (inb(x, y) ? b[I(x, y)] : -1); // -1 = 판 밖
// 6목 불가: 5개 양 끝 바로 바깥에 같은 색 돌이 있으면(6목 이상) 승리로 안 쳐요
const exact = (b, w, c) => colorAt(b, X(w[0]) - w.dx, Y(w[0]) - w.dy) !== c && colorAt(b, X(w[4]) + w.dx, Y(w[4]) + w.dy) !== c;
function five(b, c) { for (const w of WIN) { let ok = true; for (const i of w) if (b[i] !== c || NZ[i]) { ok = false; break; } if (ok && exact(b, w, c)) return w; } return null; }
// 흑 33 금수: 한 수로 '열린 3'이 두 줄 이상 생기면 못 둬요 (그 수로 5목이 되면 예외).
// 열린 3 = 한 수 더 두면 양쪽이 다 정확한 5목으로 이어지는 열린 4가 되는 줄
const blackAt = (b, x, y) => inb(x, y) && b[I(x, y)] === 1 && !NZ[I(x, y)];
const openAt = (b, x, y) => inb(x, y) && !b[I(x, y)] && !NZ[I(x, y)];
function openThree(b, i, dx, dy) {
  const x = X(i), y = Y(i), at = (k) => [x + dx * k, y + dy * k];
  for (let s = -4; s <= 4; s++) { if (!s || !openAt(b, ...at(s))) continue; const e = I(...at(s)); b[e] = 1; let ok = false;
    for (let k = Math.max(0, s) - 3; k <= Math.min(0, s) && !ok; k++) {
      let four = true; for (let q = 0; q < 4; q++) if (!blackAt(b, ...at(k + q))) { four = false; break; }
      if (four && openAt(b, ...at(k - 1)) && openAt(b, ...at(k + 4)) && !blackAt(b, ...at(k - 2)) && !blackAt(b, ...at(k + 5))) ok = true; }
    b[e] = 0; if (ok) return true; }
  return false;
}
function isDoubleThree(i) {
  if (S.b[i] || NZ[i]) return false; const b = S.b; b[i] = 1; let n = 0;
  if (!five(b, 1)) for (const [dx, dy] of LINES) if (openThree(b, i, dx, dy) && ++n >= 2) break;
  b[i] = 0; return n >= 2;
}
let banKey = '', banSet = new Set();
function bans() { const key = S.b.join('') + NZ.join(''); if (key !== banKey) { banKey = key; banSet = new Set(); for (let i = 0; i < NN; i++) if (!S.b[i] && !NZ[i] && isDoubleThree(i)) banSet.add(i); } return banSet; }
const banned = (p, i) => p === 1 && bans().has(i);
const WM = [0, 2, 14, 100, 700], WO = [0, 2, 18, 260, 0];
function evalB(b, me) {
  let s = 0, opF = false; const myF = new Set();
  for (const w of WIN) { let m = 0, o = 0, e = -1, dead = false; for (const i of w) { if (NZ[i]) { dead = true; break; } const v = b[i]; if (v === me) m++; else if (v) o++; else e = i; }
    if (dead || (m && o)) continue; if (m === 5) { if (exact(b, w, me)) return 1e9; continue; } if (o === 5) { if (exact(b, w, 3 - me)) return -1e9; continue; } if (o === 4) { opF = true; continue; } if (m === 4) myF.add(e); s += m ? WM[m] : -WO[o]; }
  if (opF) return -1e8 + s; if (myF.size >= 2) return 1e7 + s; return s;
}
function outcome(b, me) { if (five(b, me)) return 1e9; if (five(b, 3 - me)) return -1e9; return evalB(b, me); }
function cands(b) {
  const out = []; if (!b.some((v) => v)) return [I(7, 7)];
  for (let i = 0; i < NN; i++) { if (b[i] || NZ[i]) continue; const x = X(i), y = Y(i); let near = false;
    for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) { if (inb(x + dx, y + dy) && b[I(x + dx, y + dy)]) { near = true; break; } } if (near) out.push(i); }
  return out;
}
function bestNormal(b, me, nf) { let best = { i: -1, v: -Infinity }; for (const i of cands(b)) { if (me === 1 && banned(1, i)) continue; b[i] = me; if (nf && five(b, me)) { b[i] = 0; continue; } const v = evalB(b, me) + rand() * 3; b[i] = 0; if (v > best.v) best = { i, v }; } return best; }
function around(i) { const x = X(i), y = Y(i), o = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if ((dx || dy) && inb(x + dx, y + dy)) o.push(I(x + dx, y + dy)); } return o; }
function lonelyCount(p) { let c = 0; for (let i = 0; i < NN; i++) { if (S.b[i] !== p) continue; const x = X(i), y = Y(i); if (!x || !y || x === N - 1 || y === N - 1) continue; if (around(i).every((j) => !S.b[j])) c++; } return c; }
const freeCells = () => { const o = []; for (let i = 0; i < NN; i++) if (!S.b[i] && !NZ[i]) o.push(i); return o; };
function makesFive(i, p) { S.b[i] = p; const f = !!five(S.b, p); S.b[i] = 0; return f; }
function fireApply(b, i, p) { const nb = b.slice(); nb[i] = p; const burned = around(i).filter((j) => nb[j]); for (const j of burned) nb[j] = 0; return { nb, burned }; }
function tableCells(c) { const x = Math.min(N - 2, Math.max(1, X(c))), y = Math.min(N - 2, Math.max(1, Y(c))); const o = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) o.push(I(x + dx, y + dy)); return o; }
function tableApply(b, m, c) {
  const cells = tableCells(c).filter((i) => !NZ[i]), nb = b.slice(), nm = m.slice(); const mv = cells.filter((i) => b[i]).map((i) => ({ from: i, c: b[i], m: m[i] }));
  const sh = shuffle(cells.slice()); for (const i of cells) { nb[i] = 0; nm[i] = null; } mv.forEach((q, k) => { q.to = sh[k]; nb[q.to] = q.c; nm[q.to] = q.m; });
  return { nb, nm, moves: mv, cells: tableCells(c) };
}
function zoneCells(c) { const x = Math.min(N - 2, X(c)), y = Math.min(N - 2, Y(c)); return [I(x, y), I(x + 1, y), I(x, y + 1), I(x + 1, y + 1)]; }
function catPlan(b, m) {
  const nb = b.slice(), nm = m.slice(), hz = rand() < 0.5, dir = rand() < 0.5 ? 1 : -1; const pt = (a, l) => (hz ? [a, l] : [l, a]);
  const busy = []; for (let L = 1; L < N - 1; L++) { let any = false; for (let a = 0; a < N && !any; a++) for (let d = -1; d <= 1; d++) { const [x, y] = pt(a, L + d); if (nb[I(x, y)]) { any = true; break; } } if (any) busy.push(L); }
  let L = busy.length ? busy[rnd(busy.length)] : 1 + rnd(N - 2); const path = [pt(dir > 0 ? -2 : N + 1, L)], hits = [];
  const push = (a, from, tryL) => { const i = I(...pt(a, from)); if (!nb[i]) return; const c = nb[i], mm = nm[i]; let res = null;
    for (const tl of tryL) { const [tx, ty] = pt(a, tl); if (!inb(tx, ty)) { res = { to: -1, tx, ty }; break; } const j = I(tx, ty); if (!nb[j] && !NZ[j]) { res = { to: j, tx, ty }; break; } }
    const [x, y] = pt(a, from); if (!res) res = { to: i, tx: x, ty: y }; hits.push({ step: path.length - 1, from: i, c, ...res }); nb[i] = 0; nm[i] = null; if (res.to >= 0) { nb[res.to] = c; nm[res.to] = mm; } };
  const visit = (a) => { path.push(pt(a, L)); push(a, L - 1, [L - 2]); push(a, L + 1, [L + 2]); const s = rand() < 0.5 ? 1 : -1; push(a, L, [L + 2 * s, L - 2 * s]); };
  for (let k = 0; k < N; k++) { const a = dir > 0 ? k : N - 1 - k; visit(a); if (k < N - 1 && rand() < 0.18) { const nl = L + (rand() < 0.5 ? 1 : -1); if (nl >= 1 && nl <= N - 2) { L = nl; visit(a); } } }
  path.push(pt(dir > 0 ? N + 1 : -2, L)); return { nb, nm, path, hits };
}
// 알까기 물리: 사칙연산과 sqrt만 써서 어느 브라우저에서나 똑같은 결과가 나와요
const MU = 6, DAMP = 0.5, REST = 0.9, DT = 1 / 120, VMIN = 4, VMAX = 24, RR = 0.46;
const len = (x, y) => Math.sqrt(x * x + y * y);
function bodiesFrom(b, m) { const a = []; for (let i = 0; i < NN; i++) if (b[i]) a.push({ x: X(i), y: Y(i), x0: X(i), y0: Y(i), vx: 0, vy: 0, c: b[i], m: m[i], out: false, outAt: -1, i, to: -1 }); return a; }
function simulate(bs, rec) {
  const frames = rec ? [] : null;
  for (let step = 0; step < 2400; step++) { const mv = [];
    for (let k = 0; k < bs.length; k++) { const a = bs[k]; if (a.out) continue; const sp = len(a.vx, a.vy); if (sp < 0.04) { a.vx = a.vy = 0; continue; }
      const ns = Math.max(0, sp - (MU + DAMP * sp) * DT); a.vx *= ns / sp; a.vy *= ns / sp; a.x += a.vx * DT; a.y += a.vy * DT; mv.push(k); }
    for (const k of mv) { const a = bs[k]; if (a.out) continue; for (let j = 0; j < bs.length; j++) { if (j === k) continue; const o = bs[j]; if (o.out) continue;
      const dx = o.x - a.x, dy = o.y - a.y, d2 = dx * dx + dy * dy; if (d2 >= 4 * RR * RR || d2 === 0) continue; const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, ov = 2 * RR - d;
      a.x -= (nx * ov) / 2; a.y -= (ny * ov) / 2; o.x += (nx * ov) / 2; o.y += (ny * ov) / 2;
      const rv = (o.vx - a.vx) * nx + (o.vy - a.vy) * ny; if (rv < 0) { const jj = (-(1 + REST) * rv) / 2; a.vx -= jj * nx; a.vy -= jj * ny; o.vx += jj * nx; o.vy += jj * ny; } } }
    for (const a of bs) { if (!a.out && (a.x < -0.5 || a.y < -0.5 || a.x > N - 0.5 || a.y > N - 0.5)) { a.out = true; a.outAt = step; } }
    if (rec && step % 2 === 0) frames.push(bs.map((a) => [a.x, a.y, a.out ? step - a.outAt : -1]));
    if (!mv.length && step > 0) break; }
  return frames;
}
function snap(bs) {
  const nb = Array(NN).fill(0), nmeta = Array(NN).fill(null);
  const al = bs.filter((a) => !a.out).map((a) => { const gx = Math.min(N - 1, Math.max(0, Math.round(a.x))), gy = Math.min(N - 1, Math.max(0, Math.round(a.y))); return { a, gx, gy, d: len(a.x - gx, a.y - gy) }; });
  al.sort((p, q) => p.d - q.d || p.a.i - q.a.i);
  for (const s of al) { let t = I(s.gx, s.gy); if (nb[t] || (NZ[t] && s.a.i !== t)) { let bd = 1e9; for (let i = 0; i < NN; i++) { if (nb[i] || NZ[i]) continue; const d = len(X(i) - s.a.x, Y(i) - s.a.y); if (d < bd) { bd = d; t = i; } } } nb[t] = s.a.c; nmeta[t] = s.a.m; s.a.to = t; }
  return { nb, nmeta };
}
function alkRun(b, m, i, p, vx, vy, rec) { const b2 = b.slice(); b2[i] = p; const bs = bodiesFrom(b2, m); const me = bs.find((a) => a.i === i); me.vx = vx; me.vy = vy; const frames = simulate(bs, rec); const r = snap(bs); return { nb: r.nb, nm: r.nmeta, bs, frames, me }; }
// 알까기 조준: 돌에서 누른 곳 쪽으로 날아가요. 돌에서 멀리 누를수록 세게. 손을 떼도 조준은 남고 '발사'로 쏴요.
const slide = (v) => (v - (MU / DAMP) * Math.log(1 + (DAMP * v) / MU)) / DAMP; // 아무것도 안 맞으면 미끄러지는 거리(칸)
function aimAt(gp) {
  const i = ui.alkI; if (i < 0) return; const dx = gp.x - X(i), dy = gp.y - Y(i), L = len(dx, dy); if (L < 0.3) return;
  let a = Math.atan2(dy, dx); const a8 = Math.round(a / (Math.PI / 4)) * (Math.PI / 4); if (Math.abs(a - a8) < 0.1) a = a8; // 가로·세로·대각선 근처면 딱 맞춰요
  ui.aim = { dx: Math.cos(a), dy: Math.sin(a), pw: Math.max(0, Math.min(1, (L - 0.4) / 4.2)) }; upd();
}
const aimV = () => VMIN + ui.aim.pw * (VMAX - VMIN);
// 점선 안내: 처음 맞을 돌, 판 밖으로 나가는 곳, 멈추는 곳 중 가장 가까운 곳까지
function aimGuide() {
  const i = ui.alkI, ox = X(i), oy = Y(i), { dx, dy } = ui.aim, D = slide(aimV()), r2 = 4 * RR * RR; let tHit = Infinity, hit = -1, tOut = Infinity;
  for (let j = 0; j < NN; j++) { if (!S.b[j] || j === i) continue; const cx = X(j) - ox, cy = Y(j) - oy, t = cx * dx + cy * dy; if (t <= 0) continue; const qx = cx - t * dx, qy = cy - t * dy, q2 = qx * qx + qy * qy; if (q2 >= r2) continue; const th = t - Math.sqrt(r2 - q2); if (th < tHit) { tHit = th; hit = j; } }
  for (const [o, d] of [[ox, dx], [oy, dy]]) { if (d > 1e-9) tOut = Math.min(tOut, (N - 0.5 - o) / d); else if (d < -1e-9) tOut = Math.min(tOut, (-0.5 - o) / d); }
  const t = Math.min(D, tHit, tOut); return { t, hit: tHit === t ? hit : -1, out: tOut === t && tHit !== t };
}
function fireAlk() {
  if (!myTurn() || ui.mode !== 'alk-aim' || !ui.aim || !ui.arm) return; const i = ui.alkI, it = ui.arm, v = aimV(), { dx, dy } = ui.aim;
  ui.mode = 'play'; ui.arm = null; ui.alkI = -1; ui.aim = null; ui.pend = i; submit({ k: 'alk', i, vx: dx * v, vy: dy * v, id: it.id });
}
function pawnMoves(i) {
  const p = S.b[i], pw = S.m[i] && S.m[i].pawn; if (!pw) return []; const x = X(i), y = Y(i), o = [];
  if (!pw.dir) { for (const [dx, dy] of DIR4) { const tx = x + dx, ty = y + dy; if (inb(tx, ty) && !S.b[I(tx, ty)] && !NZ[I(tx, ty)]) o.push({ to: I(tx, ty), dir: [dx, dy], cap: false }); } return o; }
  const [dx, dy] = pw.dir, fx_ = x + dx, fy = y + dy; if (inb(fx_, fy) && !S.b[I(fx_, fy)] && !NZ[I(fx_, fy)]) o.push({ to: I(fx_, fy), dir: pw.dir, cap: false });
  for (const s of [-1, 1]) { const tx = fx_ + (dy ? s : 0), ty = fy + (dx ? s : 0); if (inb(tx, ty) && S.b[I(tx, ty)] === 3 - p && !NZ[I(tx, ty)]) o.push({ to: I(tx, ty), dir: pw.dir, cap: true }); }
  return o;
}
function pawnWins(pw, to, dir) { const [dx, dy] = dir, ax = dx ? X : Y, d = dx || dy; const st = pw.start; return ax(st) === (d > 0 ? 0 : N - 1) && ax(to) === (d > 0 ? N - 1 : 0); }

/* ================= pixel art: stones, icons, sprites, cards ================= */
const STN = {};
function stoneSprite(c, d) {
  const key = c + ':' + d; if (STN[key]) return STN[key];
  const s = mk(d + 2, d + 2), g = s.getContext('2d'), r = d / 2, cx = r + 1, cy = r + 1;
  const T = c === 1 ? ['#100e15', '#221f2b', '#353140', '#4e4a5e'] : ['#b2aabb', '#d6d0db', '#eeeae6', '#ffffff'];
  for (let y = 0; y < d + 2; y++) for (let x = 0; x < d + 2; x++) { const dx = x + 0.5 - cx, dy = y + 0.5 - cy, dd = Math.hypot(dx, dy); if (dd > r) continue;
    const l = (-dx * 0.6 - dy * 0.75) / r + (1 - dd / r) * 0.35; const k = l > 0.45 ? 3 : l > 0.1 ? 2 : l > -0.3 ? 1 : 0;
    g.fillStyle = dd > r - 0.9 ? (c === 1 ? '#0a090d' : '#8e8699') : T[k]; g.fillRect(x, y, 1, 1); }
  if (d >= 9) { g.fillStyle = c === 1 ? '#8c88a3' : '#fff'; g.fillRect(Math.round(cx - r * 0.45), Math.round(cy - r * 0.55), 2, 1); }
  return (STN[key] = s);
}
function pix(g) {
  const R = (c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const disc = (cx, cy, r, c) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) R(c, cx + x, cy + y); };
  const line = (x0, y0, x1, y1, c, w = 1) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1; for (let k = 0; k <= n; k++) R(c, Math.round(x0 + ((x1 - x0) * k) / n), Math.round(y0 + ((y1 - y0) * k) / n), w, w); };
  return { R, disc, line };
}
const ICON = {}, ICONURL = {};
function drawIcon(k) {
  const c = mk(24, 24), g = c.getContext('2d'), { R: r, disc, line } = pix(g); const BK = '#262330', WT = '#f4efe4';
  switch (k) {
    case 'fire': disc(12, 15, 6, BK); r('#4e4a5e', 9, 12, 2, 1); r('#ff7a22', 8, 5, 8, 5); r('#ff7a22', 9, 2, 2, 3); r('#ff7a22', 13, 1, 2, 4); r('#ff7a22', 6, 7, 2, 3); r('#ffd84a', 10, 6, 4, 4); r('#fff2a8', 11, 8, 2, 2); break;
    case 'alk': disc(15, 12, 6, BK); r('#4e4a5e', 12, 9, 2, 1); r('#5ab0ff', 1, 8, 6, 1); r('#5ab0ff', 0, 12, 7, 1); r('#5ab0ff', 1, 16, 6, 1); disc(21, 4, 2, WT); break;
    case 'table': line(3, 15, 19, 8, '#8a5a2b', 2); line(5, 15, 8, 21, '#6b4320', 2); line(17, 9, 20, 15, '#6b4320', 2); disc(6, 5, 2, WT); disc(15, 3, 2, BK); r('#ffd84a', 11, 1); r('#ffd84a', 2, 10); break;
    case 'cat': disc(12, 14, 7, '#e8913a'); r('#e8913a', 5, 4, 3, 6); r('#e8913a', 16, 4, 3, 6); r('#f6c08a', 6, 6, 1, 3); r('#f6c08a', 17, 6, 1, 3); r('#2a1a0a', 9, 12, 2, 2); r('#2a1a0a', 14, 12, 2, 2); r('#f2809a', 12, 15, 1, 1); r('#c46f22', 9, 8, 2, 1); r('#c46f22', 13, 8, 2, 1); r('#fff', 2, 15, 4, 1); r('#fff', 18, 15, 4, 1); break;
    case 'brain': r('#16202c', 2, 9, 20, 2); r('#38e1ff', 3, 11, 8, 5); r('#38e1ff', 13, 11, 8, 5); r('#16202c', 11, 11, 2, 2); r('#fff', 4, 12, 2, 1); r('#fff', 14, 12, 2, 1); r('#9ff3ff', 3, 15, 8, 1); r('#9ff3ff', 13, 15, 8, 1); r('#ffe066', 19, 2, 1, 5); r('#ffe066', 17, 4, 5, 1); break;
    case 'lonely': for (const [a, b] of [[4, 4], [12, 3], [20, 4], [3, 12], [21, 12], [4, 20], [12, 21], [20, 20]]) { r('#8e8699', a - 1, b - 1, 3, 3); r('#2b2240', a, b, 1, 1); } disc(12, 12, 4, WT); r('#8e8699', 14, 14, 2, 1); break;
    case 'neutral': r('#5a4a3a', 5, 2, 2, 20); r('#e8e8ee', 7, 3, 14, 9); r('#9aa3b5', 7, 3, 4, 3); r('#9aa3b5', 15, 3, 4, 3); r('#9aa3b5', 11, 6, 4, 3); r('#9aa3b5', 7, 9, 4, 3); r('#9aa3b5', 15, 9, 4, 3); r('#3d3550', 3, 21, 6, 2); break;
    case 'save': disc(12, 14, 7, '#f4a6c8'); r('#e07aa5', 18, 12, 3, 4); r('#9a3a6a', 19, 13, 1, 1); r('#e07aa5', 7, 8, 3, 2); r('#2a1a2a', 10, 12, 1, 1); r('#7a2f55', 11, 8, 4, 1); r('#e07aa5', 8, 20, 2, 3); r('#e07aa5', 14, 20, 2, 3); disc(13, 3, 2, '#ffd84a'); r('#c9962a', 13, 2, 1, 2); break;
    case 'stock': r('#cfc6dc', 3, 3, 1, 18); r('#cfc6dc', 3, 20, 19, 1); line(5, 17, 9, 11, '#ff5a5a', 2); line(9, 11, 13, 14, '#ff5a5a', 2); line(13, 14, 19, 5, '#ff5a5a', 2); r('#ff5a5a', 16, 4, 5, 1); r('#ff5a5a', 20, 4, 1, 5); break;
    case 'pawn': disc(12, 6, 3, WT); r(WT, 10, 9, 5, 2); r(WT, 9, 11, 7, 1); r(WT, 10, 12, 5, 5); r(WT, 8, 17, 9, 2); r(WT, 6, 19, 13, 3); r('#b9b0c6', 14, 12, 1, 5); r('#b9b0c6', 6, 21, 13, 1); break;
    case 'faster': for (const o of [2, 9, 16]) { line(o, 4, o + 5, 12, '#ffd84a', 2); line(o + 5, 12, o, 20, '#ffd84a', 2); } break;
    case 'cham': disc(12, 12, 8, WT); for (let y = 0; y < 24; y++) for (let x = 0; x < 12; x++) { const dx = x - 12, dy = y - 12; if (dx * dx + dy * dy <= 68) r(BK, x, y); } disc(12, 12, 3, '#7bd65a'); r('#1a3a10', 12, 10, 1, 5); break;
    case 'rain': disc(8, 8, 4, '#b8c4dc'); disc(14, 7, 5, '#b8c4dc'); disc(18, 9, 3, '#b8c4dc'); r('#b8c4dc', 5, 9, 16, 4); r('#5ab0ff', 6, 15, 1, 3); r('#5ab0ff', 11, 17, 1, 3); r('#5ab0ff', 16, 15, 1, 3); r('#5ab0ff', 19, 19, 1, 3); r('#5ab0ff', 8, 20, 1, 3); break;
    case 'flip': disc(12, 12, 9, WT); for (let y = 0; y < 24; y++) for (let x = 12; x < 24; x++) { const dx = x - 12, dy = y - 12; if (dx * dx + dy * dy <= 86) r(BK, x, y); } disc(12, 7, 2, BK); disc(12, 17, 2, WT); r('#ffd84a', 1, 2, 4, 1); r('#ffd84a', 4, 1, 1, 3); r('#ffd84a', 19, 21, 4, 1); r('#ffd84a', 19, 20, 1, 3); break;
    case 'meal': r('#8a5a2b', 4, 13, 16, 5); r('#6b4320', 6, 18, 12, 2); r('#fff', 5, 10, 14, 3); r('#fff', 7, 9, 10, 1); line(14, 2, 20, 12, '#d9a066'); line(17, 2, 22, 11, '#d9a066'); r('#e8e8ee', 7, 4, 1, 3); r('#e8e8ee', 10, 3, 1, 3); break;
    case 'unknown': r('#8a6a3a', 4, 1, 16, 22); r('#e9c98a', 5, 2, 14, 20); r('#3d2c66', 6, 3, 12, 18); r('#5a4590', 7, 4, 10, 16); r('#e9c98a', 9, 7, 6, 2); r('#e9c98a', 8, 8, 2, 2); r('#e9c98a', 14, 8, 2, 4); r('#e9c98a', 11, 12, 4, 2); r('#e9c98a', 11, 13, 2, 3); r('#e9c98a', 11, 17, 2, 2); break;
    case 'annoy': r('#ff4d4d', 4, 4, 6, 2); r('#ff4d4d', 4, 4, 2, 6); r('#ff4d4d', 14, 4, 6, 2); r('#ff4d4d', 18, 4, 2, 6); r('#ff4d4d', 4, 18, 6, 2); r('#ff4d4d', 4, 14, 2, 6); r('#ff4d4d', 14, 18, 6, 2); r('#ff4d4d', 18, 14, 2, 6); disc(12, 12, 3, BK); break;
  }
  return c;
}
for (const k of [...KEYS, 'unknown']) { ICON[k] = drawIcon(k); ICONURL[k] = ICON[k].toDataURL(); }
const OPPC = {};
function oppSprite(pose, mood, gl) {
  const key = pose + mood + gl; if (OPPC[key]) return OPPC[key]; const c = mk(40, 52), g = c.getContext('2d'), { R: r } = pix(g);
  const D = '#1c1922', D2 = '#3a3546', SK = '#f3cfa7', SK2 = '#dcae86', RB = '#3d4178', RB2 = '#555ca3', RB3 = '#2a2d57', WH = '#f4efe4', RD = '#c94b6b', BR = '#3a2f2a';
  for (let y = 30; y < 52; y++) { const t = (y - 30) / 21, l = Math.round(8 - 5 * t), q = Math.round(31 + 5 * t); r(RB, l, y, q - l + 1); r(RB2, l, y, 2); r(RB3, q - 1, y, 2); }
  r(RB, 10, 29, 20, 1); for (let k = 0; k < 10; k++) r(WH, 14 + k, 29 + k, 2); for (let k = 0; k < 6; k++) r(WH, 25 - k, 29 + k, 2);
  r(RD, 22, 38, 4, 2); r(RD, 23, 40, 1, 5); r(RD, 25, 40, 1, 4); r(SK2, 17, 26, 6, 4);
  r(SK, 12, 14, 16, 12); r(SK, 13, 26, 14, 1); r(SK, 14, 27, 12, 1); r(SK2, 26, 15, 2, 11); r(D, 12, 14, 16, 2); r(D, 11, 15, 2, 6); r(D, 27, 15, 2, 6);
  r(D, 15, 1, 10, 1); r(D, 14, 2, 12, 9); r(D2, 16, 3, 1, 7); r(D, 6, 11, 28, 1); r(D, 3, 12, 34, 1); r(D, 6, 13, 28, 1); r(D2, 9, 12, 8, 1);
  for (let y = 16; y < 30; y += 2) { r('#7a5ca0', 10, y); r('#7a5ca0', 29, y); }
  if (mood === 'happy') { r(D, 15, 20); r(D, 16, 19); r(D, 17, 20); r(D, 23, 20); r(D, 24, 19); r(D, 25, 20); r('#a0524a', 18, 23, 4); r('#a0524a', 17, 22); r('#a0524a', 22, 22); }
  else if (mood === 'sad') { r(D, 15, 19, 3); r(D, 23, 19, 3); r('#6ec6ff', 16, 20, 1, 3); r('#6ec6ff', 24, 20, 1, 3); r('#a0524a', 18, 24, 4); r('#a0524a', 17, 25); r('#a0524a', 22, 25); }
  else { const ly = pose === 'think' ? 18 : 19, lx = pose === 'think' ? 1 : 0; r(D, 15 + lx, ly, 2, 2); r(D, 23 + lx, ly, 2, 2); r('#fff', 15 + lx, ly); r('#fff', 23 + lx, ly); r('#a0524a', 19, 24, 2); }
  r(BR, 14, 17, 4); r(BR, 22, 17, 4); r('#f2a0a0', 13, 22, 2); r('#f2a0a0', 25, 22, 2);
  if (gl) { r('#16202c', 12, 18, 16); r('#38e1ff', 13, 19, 5, 2); r('#38e1ff', 22, 19, 5, 2); r('#16202c', 18, 19, 4); r('#fff', 13, 19); r('#fff', 22, 19); r('#9ff3ff', 13, 21, 5); r('#9ff3ff', 22, 21, 5); }
  if (pose === 'think') { r(RB3, 26, 31, 6, 12); r(RB, 27, 32, 4, 10); r(SK, 23, 25, 4, 4); r(SK2, 23, 28, 4, 1); r(RB3, 9, 42, 10, 6); r(SK, 17, 45, 4, 3); }
  else if (pose === 'reach') { r(RB3, 9, 42, 11, 6); r(SK, 18, 45, 3, 3); }
  else if (pose === 'cast') { r(RB3, 4, 30, 6, 12); r(SK, 5, 26, 4, 4); r(RB3, 30, 30, 6, 12); r(SK, 31, 26, 4, 4); r('#ffe066', 3, 23); r('#ffe066', 35, 22); r('#ffe066', 2, 25); r('#ffe066', 37, 25); }
  else { r(RB3, 9, 42, 10, 6); r(RB3, 21, 42, 10, 6); r(SK, 17, 45, 6, 3); }
  return (OPPC[key] = c);
}
const MEC = {};
function meSprite(gl, flash) {
  const key = gl + ':' + flash; if (MEC[key]) return MEC[key]; const c = mk(24, 24), g = c.getContext('2d'), { R: r } = pix(g); const D = '#1c1922', SK = '#f3cfa7';
  r('#6b4fa3', 4, 19, 16, 5); r('#f4efe4', 10, 19, 4, 2); r('#dcae86', 10, 17, 4, 2); r(SK, 6, 7, 12, 10); r('#dcae86', 16, 8, 2, 9); r(D, 5, 3, 14, 5); r(D, 5, 7, 2, 5); r(D, 17, 7, 2, 5); r('#e0504a', 5, 6, 14, 1);
  r(D, 9, 11, 1, 2); r(D, 14, 11, 1, 2); r('#a0524a', 11, 14, 2, 1); r('#f2a0a0', 7, 13, 1, 1); r('#f2a0a0', 16, 13, 1, 1);
  if (gl) { r('#16202c', 7, 10, 10, 1); r(flash ? '#ffffff' : '#38e1ff', 7, 11, 4, 2); r(flash ? '#ffffff' : '#38e1ff', 13, 11, 4, 2); r('#16202c', 11, 11, 2, 1); }
  return (MEC[key] = c);
}
/* ornate card pieces */
function cloudPuff(g, cx, cy, s, flip) {
  const { disc } = pix(g); const o = Math.round(s);
  for (const [dx, dy, rr] of [[0, 0, o], [o, -1, o - 1], [-o + 1, 1, o - 1], [Math.round(o * 1.7), 1, Math.max(1, o - 2)]]) disc(cx + (flip ? -dx : dx), cy + dy, rr + 1, '#6f5aa8');
  for (const [dx, dy, rr] of [[0, 0, o], [o, -1, o - 1], [-o + 1, 1, o - 1], [Math.round(o * 1.7), 1, Math.max(1, o - 2)]]) disc(cx + (flip ? -dx : dx), cy + dy, rr, '#f4eeff');
  g.fillStyle = '#c9b8ef'; g.fillRect(cx - o, cy + Math.ceil(o * 0.4), o * 2, Math.max(1, Math.floor(o * 0.5)));
  g.fillStyle = '#a58fd8'; g.fillRect(cx - 1, cy - 1, 2, 1); g.fillRect(cx + 1, cy, 1, 1);
}
function sparkle(g, x, y, c = '#ffe9a8') { g.fillStyle = c; g.fillRect(x, y - 2, 1, 5); g.fillRect(x - 2, y, 5, 1); g.fillStyle = '#fff'; g.fillRect(x, y, 1, 1); }
function shieldPath(g, x, y, w, h) { g.beginPath(); g.moveTo(x + 6, y); g.lineTo(x + w - 6, y); g.lineTo(x + w, y + 6); g.lineTo(x + w, y + h - 16); g.lineTo(x + w / 2, y + h); g.lineTo(x, y + h - 16); g.lineTo(x, y + 6); g.closePath(); }

/* ================= text (갈무리 도트 글꼴) ================= */
// 글씨는 도트 글꼴 대신 기기 기본 한글 글꼴로, 화면 해상도 그대로 선명하게 그려요 (그림만 도트)
const FAM = '"Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", "Noto Sans CJK KR", "Malgun Gothic", system-ui, sans-serif';
const FONT = { 9: `500 9px ${FAM}`, 11: `600 11px ${FAM}`, 22: `800 22px ${FAM}` };
function wrap(g, str, maxW, size) {
  g.font = FONT[size]; const out = []; let line = '';
  for (const ch of String(str)) { const t = line + ch; if (g.measureText(t).width > maxW && line) { out.push(line.trimEnd()); line = ch === ' ' ? '' : ch; } else line = t; }
  if (line) out.push(line); return out;
}
function txt(g, str, x, y, o = {}) {
  const size = o.size || 11, t = GT; t.font = FONT[size]; t.textBaseline = 'middle'; t.textAlign = o.align || 'left'; t.globalAlpha = g.globalAlpha;
  const yy = y + size * 0.56;
  if (o.outline) { t.lineJoin = 'round'; t.lineWidth = size > 11 ? 5 : 3; t.strokeStyle = o.outline; t.strokeText(str, x, yy); }
  t.fillStyle = o.color || '#f6eee2'; t.fillText(str, x, yy); t.textAlign = 'left'; t.globalAlpha = 1;
}
function lines(g, arr, x, y, o = {}) { const lh = o.lh || (o.size === 9 ? 11 : 13); arr.forEach((l, k) => txt(g, l, x, y + k * lh, o)); return y + arr.length * lh; }

/* ================= board ================= */
const P = (v) => BM + v * BC;
const B2X = BOARD2.x, B2Y = BOARD2.y;

/* ================= rendering ================= */
// 그림은 480×270 도트 캔버스(art)에 그리고, 화면 캔버스(#ov)에는 그걸 정수배로 키워 깔고 글씨만 기기 해상도로 얹어요
const ov = $('ov'), GT = ov.getContext('2d'), art = mk(FW, FH), g0 = art.getContext('2d'); g0.imageSmoothingEnabled = false;
let OS = 1; ov.width = FW; ov.height = FH;
const tex = mk(BS, BS), tg = tex.getContext('2d'); tg.imageSmoothingEnabled = false;
// 카멜레온 돌은 상대 화면에서 상대 자신의 돌 색으로 보여요 (대국이 끝나면 공개)
const dispStone = (c, meta) => (c === OP && meta && meta.cham && !S.over ? ME : c);
const shown = (i) => dispStone(S.b[i], S.m[i]);
const dispNext = (p) => (p === OP && S.armCham[p] ? ME : p);
function still() { const o = []; for (let i = 0; i < NN; i++) if (S.b[i]) o.push({ x: X(i), y: Y(i), c: shown(i), i, a: 1, s: 1 }); return o; }
const live = () => !view && S.turn === ME && !ui.busy && !S.over && !ui.pick;
let heat = null, heatKey = '';
function heatmap() {
  const key = S.b.join('') + NZ.join('') + ME; if (key === heatKey) return heat; heatKey = key; heat = [];
  for (const i of cands(S.b)) { if (banned(ME, i)) continue; S.b[i] = ME; let p; if (five(S.b, ME)) p = 1; else { const v = evalB(S.b, ME); p = v <= -1e7 ? 0 : v >= 1e7 ? 0.99 : 1 / (1 + Math.exp(-v / 220)); } S.b[i] = 0; heat.push([i, p]); }
  return heat;
}
const heatCol = (p) => (p >= 0.8 ? '#e0402a' : p >= 0.6 ? '#f08a24' : p >= 0.4 ? '#f2c230' : p >= 0.2 ? '#33b5a5' : '#4a7bd8');
const cellR = (g, i, col) => { g.fillStyle = col; g.fillRect(P(X(i)) - BC / 2, P(Y(i)) - BC / 2, BC, BC); };
function arrow(g, x, y, dx, dy, pw) {
  const L = 1 + pw * 3.6; g.fillStyle = '#ff4d4d'; for (let t = 0.6; t < L; t += 0.35) g.fillRect(Math.round(P(x + dx * t)) - 1, Math.round(P(y + dy * t)) - 1, 3, 3);
  const ex = x + dx * L, ey = y + dy * L; for (let k = 0; k < 6; k++) { const a = 0.35 - k * 0.06; g.fillRect(Math.round(P(ex - dx * k * 0.1 - dy * a)) - 1, Math.round(P(ey - dy * k * 0.1 + dx * a)) - 1, 2, 2); g.fillRect(Math.round(P(ex - dx * k * 0.1 + dy * a)) - 1, Math.round(P(ey - dy * k * 0.1 - dx * a)) - 1, 2, 2); }
}
function catSprite(g, c) {
  g.save(); g.translate(P(c.x), P(c.y)); g.rotate(c.ang); g.scale(1.25, 1.25); const st = Math.sin(c.t * 14); const O = '#e8913a', O2 = '#c46f22';
  g.fillStyle = 'rgba(60,30,20,.3)'; g.beginPath(); g.ellipse(2, 4, 22, 11, 0, 0, 7); g.fill();
  g.strokeStyle = O; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(-15, 0); g.quadraticCurveTo(-24, st * 8, -29, st * 3 - 3); g.stroke();
  g.fillStyle = O2; for (const [lx, ly, ph] of [[8, -8, 1], [8, 8, -1], [-8, -8, -1], [-8, 8, 1]]) { g.beginPath(); g.ellipse(lx + st * 3 * ph, ly, 3.5, 2.5, 0, 0, 7); g.fill(); }
  g.fillStyle = O; g.beginPath(); g.ellipse(0, 0, 16, 9, 0, 0, 7); g.fill(); g.strokeStyle = O2; g.lineWidth = 2; for (const sx of [-9, -3, 3]) { g.beginPath(); g.moveTo(sx, -8); g.lineTo(sx + 2, 8); g.stroke(); }
  g.fillStyle = O; g.beginPath(); g.moveTo(14, -6); g.lineTo(23, -10); g.lineTo(21, -2); g.closePath(); g.moveTo(14, 6); g.lineTo(23, 10); g.lineTo(21, 2); g.closePath(); g.fill(); g.beginPath(); g.arc(17, 0, 8, 0, 7); g.fill();
  g.fillStyle = '#f6c08a'; g.beginPath(); g.ellipse(22, 0, 2.5, 3.5, 0, 0, 7); g.fill(); g.fillStyle = '#2a1a0a'; g.fillRect(19, -4, 2, 2); g.fillRect(19, 2, 2, 2); g.restore();
}
// 판 위의 평면 레이어: 격자, 중립 구역, 표시, 효과, 돌
function drawTex() {
  const g = tg, now = performance.now(); g.clearRect(0, 0, BS, BS);
  g.fillStyle = '#8c4f32'; for (let k = 0; k < N; k++) { g.fillRect(BM, P(k), BC * 14 + 1, 1); g.fillRect(P(k), BM, 1, BC * 14 + 1); }
  g.fillStyle = '#6e3a22'; for (const a of [3, 7, 11]) for (const b of [3, 7, 11]) g.fillRect(P(a) - 1, P(b) - 1, 3, 3);
  for (const z of S.zones) { for (const i of z.cells) { g.fillStyle = 'rgba(236,240,248,.82)'; g.fillRect(P(X(i)) - BC / 2, P(Y(i)) - BC / 2, BC, BC); g.fillStyle = 'rgba(150,160,190,.5)'; for (let k = 0; k < BC; k += 4) g.fillRect(P(X(i)) - BC / 2 + k, P(Y(i)) - BC / 2, 2, BC); }
    const x0 = P(X(z.cells[0])) - BC / 2, y0 = P(Y(z.cells[0])) - BC / 2; g.fillStyle = '#6a5a8a'; for (let k = 0; k < 2 * BC; k += 3) { g.fillRect(x0 + k, y0, 2, 1); g.fillRect(x0 + k, y0 + 2 * BC - 1, 2, 1); g.fillRect(x0, y0 + k, 1, 2); g.fillRect(x0 + 2 * BC - 1, y0 + k, 1, 2); }
    g.fillStyle = '#4a3a2a'; g.fillRect(x0 + 1, y0 - 6, 1, 8); g.fillStyle = '#fff'; g.fillRect(x0 + 2, y0 - 6, 5, 3); g.fillStyle = '#5a7bd8'; g.fillRect(x0 + 4, y0 - 6, 1, 3); }
  for (const f of fxu) f(g);
  if (live()) {
    if (S.brain[ME] && ui.mode === 'play') { const blink = Math.floor(now / 250) % 2; for (const [i, p] of heatmap()) { if (p >= 1 && blink) continue; g.globalAlpha = 0.2 + 0.55 * p; cellR(g, i, heatCol(p)); } g.globalAlpha = 1; }
    if (ui.sel >= 0) { let cells = null, col = ''; if (ui.mode === 'fire') { cells = around(ui.sel); col = 'rgba(255,95,30,.4)'; } else if (ui.mode === 'table') { cells = tableCells(ui.sel); col = 'rgba(110,70,30,.38)'; } else if (ui.mode === 'neutral') { cells = zoneCells(ui.sel); col = 'rgba(230,236,250,.7)'; } if (cells) for (const j of cells) cellR(g, j, col); }
    if (ui.mode === 'pawn' && ui.pawnI >= 0) { cellR(g, ui.pawnI, 'rgba(56,225,255,.35)'); for (const mv of pawnMoves(ui.pawnI)) cellR(g, mv.to, mv.cap ? 'rgba(255,80,80,.45)' : 'rgba(120,230,140,.45)'); if (ui.sel >= 0) cellR(g, ui.sel, 'rgba(255,255,255,.35)'); }
  }
  const list = view ? view.st : still(); for (const s of list) drawStoneAt(g, P(s.x), P(s.y), s.c, s.a ?? 1, s.s ?? 1, 15);
  if (!view) marks(g);
  if (live() && ME === 1 && (ui.mode === 'play' || ui.mode === 'confirm')) { g.fillStyle = 'rgba(255,77,77,.9)'; for (const i of bans()) { const x = P(X(i)), y = P(Y(i)); for (let k = -3; k <= 3; k++) { g.fillRect(x + k, y + k, 1, 1); g.fillRect(x + k, y - k, 1, 1); } } }
  if (!view && ui.pend >= 0 && !S.b[ui.pend]) drawStoneAt(g, P(X(ui.pend)), P(Y(ui.pend)), ME, 0.75, 1, 15);
  if (live() && ui.mode === 'alk-aim' && ui.alkI >= 0) {
    const x0 = P(X(ui.alkI)), y0 = P(Y(ui.alkI)), pulse = 11 + (Math.floor(now / 180) % 3);
    g.fillStyle = '#38e1ff'; for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; g.fillRect(Math.round(x0 + Math.cos(a) * pulse), Math.round(y0 + Math.sin(a) * pulse), 1, 1); }
    if (ui.aim) {
      const { dx, dy, pw } = ui.aim, gd = aimGuide(), ex = x0 + dx * gd.t * BC, ey = y0 + dy * gd.t * BC;
      g.fillStyle = '#ffe066'; for (let t = 0.7; t < gd.t; t += 0.32) g.fillRect(Math.round(x0 + dx * t * BC) - 1, Math.round(y0 + dy * t * BC) - 1, 2, 2);
      if (gd.hit >= 0) { const hx = P(X(gd.hit)), hy = P(Y(gd.hit)); g.fillStyle = shown(gd.hit) === ME ? '#38e1ff' : '#ff4d4d'; for (let k = 0; k < 28; k++) { const a = (k / 28) * Math.PI * 2; g.fillRect(Math.round(hx + Math.cos(a) * 10), Math.round(hy + Math.sin(a) * 10), 2, 2); } }
      if (gd.out) { g.fillStyle = '#ff4d4d'; for (let k = -4; k <= 4; k++) { g.fillRect(Math.round(ex) + k, Math.round(ey) + k, 2, 2); g.fillRect(Math.round(ex) + k, Math.round(ey) - k, 2, 2); } }
      else if (gd.hit < 0) { g.globalAlpha = 0.45; drawStoneAt(g, ex, ey, ME, 0.45, 1, 15); g.globalAlpha = 1; }
      arrow(g, X(ui.alkI), Y(ui.alkI), dx, dy, pw);
      g.fillStyle = '#120d1a'; g.fillRect(x0 - 11, y0 + 11, 22, 4); g.fillStyle = pw > 0.7 ? '#ff4d4d' : pw > 0.35 ? '#ffd84a' : '#7bd65a'; g.fillRect(x0 - 10, y0 + 12, Math.max(1, Math.round(20 * pw)), 2);
    }
    drawStoneAt(g, x0, y0, ME, 1, 1, 15);
  }
  if (live() && ui.sel >= 0 && ['play', 'fire', 'alk-place'].includes(ui.mode)) { drawStoneAt(g, P(X(ui.sel)), P(Y(ui.sel)), ME, 0.5, 1, 15); if (ui.mode !== 'play') { g.fillStyle = ui.mode === 'fire' ? '#ff6a1a' : '#3a8cff'; const x = P(X(ui.sel)), y = P(Y(ui.sel)); for (let k = -8; k <= 8; k += 4) { g.fillRect(x + k, y - 10, 2, 1); g.fillRect(x + k, y + 10, 2, 1); g.fillRect(x - 10, y + k, 1, 2); g.fillRect(x + 10, y + k, 1, 2); } } }
  if (S.win && !view) { g.fillStyle = 'rgba(255,70,70,.95)'; const a = S.win[0], b = S.win[4]; for (let k = 0; k <= 48; k++) { const x = P(X(a) + ((X(b) - X(a)) * k) / 48), y = P(Y(a) + ((Y(b) - Y(a)) * k) / 48); g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3); } }
  for (const f of fx) f(g);
  sparks = sparks.filter((s) => now - s.t0 < 300); for (const s of sparks) { const t = (now - s.t0) / 300, x = P(s.x), y = P(s.y); g.fillStyle = `rgba(255,255,255,${1 - t})`; for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4, d = 6 + t * 8; g.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d), 2, 2); } }
}
function drawStoneAt(g, x, y, c, a = 1, s = 1, base = 15, sq = 1) {
  if (a <= 0 || s <= 0) return; let d = Math.max(4, Math.round(base * s)); if (d % 2 === 0) d--; const sp = stoneSprite(c, d), hh = Math.max(3, Math.round((d + 2) * sq));
  g.globalAlpha = Math.min(1, a); g.fillStyle = 'rgba(70,30,15,.35)'; g.fillRect(Math.round(x - d / 2 + 1), Math.round(y + hh / 2 - 1), d - 1, Math.max(1, Math.round(d / 7)));
  g.drawImage(sp, 0, 0, d + 2, d + 2, Math.round(x - (d + 2) / 2), Math.round(y - hh / 2), d + 2, hh); g.globalAlpha = 1;
}
function marks(g) {
  for (let i = 0; i < NN; i++) { if (!S.b[i] || !S.m[i]) continue; const m = S.m[i], x = P(X(i)), y = P(Y(i));
    if (m.pawn) { g.fillStyle = shown(i) === 1 ? '#e9c98a' : '#6b4a8a'; g.fillRect(x - 1, y - 3, 3, 2); g.fillRect(x - 1, y - 1, 3, 2); g.fillRect(x - 2, y + 1, 5, 2); }
    if (m.cham && (S.b[i] === ME || S.over)) { g.fillStyle = '#7bd65a'; g.fillRect(x + 2, y - 4, 2, 2); } }
  if (S.last >= 0 && S.b[S.last]) { g.fillStyle = '#ff4d4d'; g.fillRect(P(X(S.last)) - 1, P(Y(S.last)) - 1, 2, 2); }
}
/* petals and rain */
const petals = Array.from({ length: 22 }, (_, k) => ({ x: Math.random() * FW, y: Math.random() * FH, v: 0.3 + Math.random() * 0.4, ph: Math.random() * 6, c: k % 3 ? '#f6b6d2' : '#ffe0ee' }));
function drawPetals(g, dt) { for (const p of petals) { p.y += p.v * dt * 18; p.x += (0.5 + Math.sin(p.ph + p.y / 20) * 0.6) * dt * 14; if (p.y > FH + 4 || p.x > FW + 4) { p.y = -4; p.x = Math.random() * FW * 1.1 - 40; } g.fillStyle = p.c; const f = Math.floor((p.y + p.ph * 10) / 9) % 2; g.fillRect(Math.round(p.x), Math.round(p.y), f ? 2 : 1, f ? 1 : 2); } }
let drops = [];
function drawRain(g) { if (drops.length < 90) for (let k = drops.length; k < 90; k++) drops.push({ x: Math.random() * FW, y: Math.random() * FH, v: 3 + Math.random() * 3 }); g.fillStyle = 'rgba(40,60,120,.14)'; g.fillRect(0, 0, FW, FH); g.fillStyle = 'rgba(200,225,255,.75)';
  for (const d of drops) { d.y += d.v; d.x -= d.v * 0.3; if (d.y > FH) { d.y = -4; d.x = Math.random() * FW * 1.2; } g.fillRect(Math.round(d.x), Math.round(d.y), 1, 3); } }

/* ================= HUD (가로 화면) ================= */
function hit(id, x, y, w, h, fn) { ui.hits.push({ id, x, y, w, h, fn }); }
function pbtn(g, id, x, y, w, h, label, fn, o = {}) {
  const hov = ui.hover === id, dis = !!o.disabled; g.fillStyle = '#120d1a'; g.fillRect(x, y + 1, w, h);
  g.fillStyle = dis ? '#3a3046' : o.hot ? (hov ? '#a54b70' : '#8a3c5c') : hov ? '#4c3d70' : '#3b2f58'; g.fillRect(x, y, w, h);
  g.fillStyle = dis ? '#6a5a70' : '#e9c98a'; g.fillRect(x, y, w, 1); g.fillRect(x, y + h - 1, w, 1); g.fillRect(x, y, 1, h); g.fillRect(x + w - 1, y, 1, h);
  txt(g, label, x + w / 2, y + Math.round((h - 11) / 2), { align: 'center', color: dis ? '#9a8aa8' : '#f6eee2' }); if (!dis) hit(id, x, y, w, h, fn);
}
function panel(g, x, y, w, h) { g.fillStyle = 'rgba(29,23,39,.9)'; g.fillRect(x, y, w, h); g.fillStyle = '#b8945a'; g.fillRect(x, y, w, 1); g.fillRect(x, y + h - 1, w, 1); g.fillRect(x, y, 1, h); g.fillRect(x + w - 1, y, 1, h); g.fillStyle = '#3b2f58'; g.fillRect(x + 1, y + 1, w - 2, 1); }
const fit = (g, s, w, size) => wrap(g, s, w, size)[0] || '';
function drawHud(g) {
  const mine = myTurn(), over = !!S.over;
  // 왼쪽: 상대 (상대 증강은 대국이 끝날 때까지 비공개)
  panel(g, 4, 4, 108, 262); g.drawImage(oppSprite('idle', S.over === OP ? 'happy' : S.over === ME ? 'sad' : '', S.brain[OP] ? 1 : 0), 4, 0, 32, 30, 8, 8, 32, 30);
  txt(g, fit(g, `${oppName} · ${colN(OP)}`, 62, 11), 44, 10); if (!over) txt(g, `증강까지 ${Math.max(0, S.pickAt[OP] - S.n[OP])}수`, 44, 24, { size: 9, color: '#b8a8cc' });
  if (timerOwner() === OP) { const f = timerFrac(); g.fillStyle = '#120d1a'; g.fillRect(44, 36, 64, 5); g.fillStyle = brainOn() ? '#ff4df0' : f < 0.3 ? '#ff6b5a' : '#38e1ff'; g.fillRect(45, 37, Math.round(62 * f), 3); }
  let y = 46; const opp = S.hand[OP].map((h) => [h.k, AUG[h.k].n + (h.k === 'fire' ? ' ' + h.left : '')]).concat(Object.keys(S.pas[OP]).map((k) => [k, AUG[k].n]));
  if (!opp.length) { txt(g, '증강 없음', 10, y, { size: 9, color: '#b8a8cc' }); y += 13; }
  else if (!over) { opp.slice(0, 6).forEach((_, k) => g.drawImage(ICON.unknown, 0, 0, 24, 24, 8 + k * 16, y, 16, 16)); y += 18; txt(g, `증강 ${opp.length}개 · 비공개`, 8, y, { size: 9, color: '#b8a8cc' }); y += 13; }
  else for (const [k, n] of opp.slice(0, 6)) { g.drawImage(ICON[k], 0, 0, 24, 24, 8, y, 16, 16); txt(g, wrap(g, n, 80, 9)[0], 27, y + 3, { size: 9 }); y += 18; }
  const ofx = fxList(OP); if (ofx.length) y = lines(g, wrap(g, ofx.join(' · '), 96, 9).slice(0, 3), 8, y + 2, { size: 9, color: '#f4a6c8' });
  g.fillStyle = '#3b2f58'; g.fillRect(8, 158, 100, 1); txt(g, '기록', 8, 162, { size: 9, color: '#e9c98a' });
  let ly = 175; for (const l of S.log.filter(seen).slice(0, 6)) { const ls = wrap(g, logText(l), 98, 9).slice(0, 2); if (ly + ls.length * 11 > 244) break; ly = lines(g, ls, 8, ly, { size: 9, color: '#b8a8cc' }); }
  pbtn(g, 'leave', 8, 246, 100, 16, '나가기', () => tryLeave(), { disabled: ui.acting && !over });
  // 오른쪽: 나
  panel(g, 368, 4, 108, 262);
  if (MODE === 'solo') { pbtn(g, 'test', 372, 8, 48, 16, '테스트', () => openTest()); pbtn(g, 'new', 424, 8, 48, 16, '새 게임', () => tryNew(), { disabled: ui.acting && !over }); }
  else if (over) pbtn(g, 'res', 372, 8, 100, 16, '결과 보기', () => showOver(), { hot: true });
  else txt(g, `방 ${roomCode}`, 420, 11, { size: 9, align: 'center', color: '#b8a8cc' });
  g.drawImage(meSprite(!!S.brain[ME], ui.flash), 372, 28); txt(g, `${fit(g, myName || '나', 44, 11)} · ${colN(ME)}`, 398, 30);
  const mt = timerOwner() === ME; txt(g, S.timerOff ? '∞' : mt && TM.kind === 'move' ? Math.ceil(timeLeft()) + '초' : '', 472, 44, { align: 'right', size: 9 });
  const f = mt ? timerFrac() : 0; g.fillStyle = '#120d1a'; g.fillRect(398, 44, 54, 6); g.fillStyle = brainOn() ? '#ff4df0' : f < 0.3 ? '#ff6b5a' : '#38e1ff'; g.fillRect(399, 45, Math.round(52 * f), 4);
  let ry = 56; const mfx = fxList(ME); if (mfx.length) ry = lines(g, wrap(g, mfx.join(' · '), 100, 9).slice(0, 3), 372, ry, { size: 9, color: '#f4a6c8' }) + 2;
  ry = lines(g, wrap(g, hintText(), 100, 9).slice(0, 6), 372, ry, { size: 9, color: '#f6eee2' }) + 3;
  if (mine && ui.mode === 'confirm') { pbtn(g, 'use', 372, ry, 48, 16, '사용', () => useArmed(), { hot: true }); pbtn(g, 'cancel', 424, ry, 48, 16, '취소', () => cancelArm()); ry += 20; }
  else if (mine && ui.mode === 'alk-aim') { pbtn(g, 'fire', 372, ry, 48, 16, '발사!', () => fireAlk(), { hot: true, disabled: !ui.aim }); pbtn(g, 'cancel', 424, ry, 48, 16, '취소', () => cancelArm()); ry += 20; }
  else if (mine && (ui.arm || ui.mode === 'pawn')) { pbtn(g, 'cancel', 372, ry, 100, 16, '취소', () => cancelArm()); ry += 20; }
  const cards = S.hand[ME].map((h) => ({ h, k: h.k, pas: false })).concat(Object.keys(S.pas[ME]).map((k) => ({ k, pas: true })));
  if (!cards.length) txt(g, '증강 없음', 372, ry + 2, { size: 9, color: '#b8a8cc' });
  for (const c of cards) { if (ry > 242) break; const sel = c.h && ui.arm && ui.arm.id === c.h.id, dis = c.pas || !mine || ui.mode === 'alk-aim', id = c.h ? 'card' + c.h.id : 'pas' + c.k;
    g.fillStyle = sel ? '#33507a' : ui.hover === id && !dis ? '#3b2f58' : '#2b2240'; g.fillRect(372, ry, 100, 23); g.fillStyle = sel ? '#38e1ff' : c.pas ? '#6a5a80' : '#b8945a'; g.fillRect(372, ry, 100, 1); g.fillRect(372, ry + 22, 100, 1); g.fillRect(372, ry, 1, 23); g.fillRect(471, ry, 1, 23);
    g.globalAlpha = dis && !c.pas && !sel ? 0.55 : 1; g.drawImage(ICON[c.k], 0, 0, 24, 24, 375, ry + 3, 16, 16); txt(g, fit(g, AUG[c.k].n, 76, 9), 394, ry + 2, { size: 9 });
    txt(g, fit(g, c.pas ? '적용 중' : c.k === 'fire' ? c.h.left + '턴 남음' : AUG[c.k].s.split(' · ')[0], 76, 9), 394, ry + 12, { size: 9, color: '#b8a8cc' }); g.globalAlpha = 1;
    if (!dis && c.h) hit(id, 372, ry, 100, 23, () => armCard(c.h)); ry += 25; }
}

/* ================= pick screen ================= */
function drawPick(g) {
  const pk = ui.pick; g.fillStyle = 'rgba(28,18,52,.58)'; g.fillRect(0, 0, FW, FH);
  const land = ui.land, vx = land ? 0 : 105, vw = land ? FW : 270, cx = vx + vw / 2;
  // plaque
  const pw = land ? 190 : 170, ph = land ? 26 : 22, px = Math.round(cx - pw / 2), py = 6;
  g.fillStyle = '#e9c98a'; g.beginPath(); g.arc(cx, py + ph + 2, ph + 6, Math.PI, 0); g.lineTo(cx + ph + 3, py + ph + 2); g.arc(cx, py + ph + 2, ph + 3, 0, Math.PI, true); g.fill();
  cloudPuff(g, px + 2, py + ph / 2 + 2, 6, true); cloudPuff(g, px + pw - 2, py + ph / 2 + 2, 6, false);
  g.fillStyle = '#8a6a3a'; g.fillRect(px - 1, py - 1, pw + 2, ph + 2); g.fillStyle = '#e9c98a'; g.fillRect(px, py, pw, ph); g.fillStyle = '#241a36'; g.fillRect(px + 2, py + 2, pw - 4, ph - 4); g.fillStyle = '#4a3a6a'; g.fillRect(px + 3, py + 3, pw - 6, 1);
  for (const sx of [px + 6, px + pw - 7]) { g.fillStyle = '#e9c98a'; g.fillRect(sx, py + ph / 2 - 1, 2, 2); }
  txt(g, '증강을 선택하세요', cx, py + Math.round((ph - 11) / 2), { align: 'center', color: '#fff4dc', outline: '#120d1a' });
  sparkle(g, px + 16, py - 2); sparkle(g, px + pw - 18, py + ph + 3, '#e9c98a');
  // cards
  const n = pk.offer.length, cw = land ? 124 : 82, ch = land ? 192 : 124, gap = land ? 16 : 5, x0 = Math.round(cx - (n * cw + (n - 1) * gap) / 2), y0 = land ? 46 : 40;
  pk.offer.forEach((k, j) => { const sel = pk.sel === j, hov = ui.hover === 'pk' + j, x = x0 + j * (cw + gap), y = y0 - (sel ? 3 : 0); drawCard(g, x, y, cw, ch, k, sel, hov, land); hit('pk' + j, x, y, cw, ch, () => pickCard(j)); });
  if (!land) { // description panel under the cards
    const k = pk.offer[pk.sel], dy = y0 + ch + 6, dw = 262, dx = Math.round(cx - dw / 2), ls = wrap(g, AUG[k].d, dw - 12, 9).slice(0, 5);
    g.fillStyle = '#8a6a3a'; g.fillRect(dx - 1, dy - 1, dw + 2, 68); g.fillStyle = '#1d1530'; g.fillRect(dx, dy, dw, 66); g.fillStyle = '#b8945a'; g.fillRect(dx + 1, dy + 1, dw - 2, 1);
    txt(g, wrap(g, AUG[k].n, dw - 12, 11)[0], dx + 6, dy + 4, { color: '#e9c98a' }); lines(g, ls, dx + 6, dy + 18, { size: 9, color: '#efe6f6' });
  }
  const by = land ? 248 : 240, bw = land ? 300 : 190, bx = Math.round(cx - (bw + 56) / 2), f = S.timerOff ? 1 : Math.max(0, 1 - TM.el / TM.lim);
  g.fillStyle = '#120d1a'; g.fillRect(bx, by + 4, bw, 8); g.fillStyle = '#b8945a'; g.fillRect(bx, by + 4, bw, 1); g.fillStyle = f < 0.3 ? '#ff6b5a' : '#38e1ff'; g.fillRect(bx + 1, by + 6, Math.round((bw - 2) * f), 5);
  pbtn(g, 'pkgo', bx + bw + 6, by, 50, 18, pk.sent ? '…' : '고르기', () => pickGo(), { hot: true, disabled: pk.sent });
}
function drawCard(g, x, y, w, h, k, sel, hov, full) {
  // stepped glow, then the shield body
  for (const [d, c] of [[3, sel ? '#ffe2a0' : '#7a5cc0'], [2, sel ? '#fff4cc' : hov ? '#d8c4ff' : '#b89cff']]) { g.fillStyle = c; shieldPath(g, x - d, y - d, w + d * 2, h + d * 2); g.fill(); }
  g.fillStyle = '#8a6a3a'; shieldPath(g, x - 1, y - 1, w + 2, h + 2); g.fill(); g.fillStyle = '#e9c98a'; shieldPath(g, x, y, w, h); g.fill();
  const bands = ['#4a3a72', '#3e3062', '#332852', '#2a2144', '#231b3a']; g.save(); shieldPath(g, x + 2, y + 2, w - 4, h - 4); g.clip(); bands.forEach((c, i) => { g.fillStyle = c; g.fillRect(x, y + Math.round((h * i) / bands.length), w, Math.ceil(h / bands.length) + 1); }); g.restore();
  // clouds at the shoulders and the foot
  const s = full ? 6 : 4; cloudPuff(g, x + 2, y + (full ? 30 : 20), s, false); cloudPuff(g, x + w - 2, y + (full ? 30 : 20), s, true);
  cloudPuff(g, x + 3, y + h - (full ? 30 : 22), s - 1, false); cloudPuff(g, x + w - 3, y + h - (full ? 30 : 22), s - 1, true);
  // medallion
  const mr = full ? 18 : 13, mx = Math.round(x + w / 2), my = y + mr + (full ? 4 : 3), { disc } = pix(g);
  cloudPuff(g, mx - mr - 2, my + 2, s - 1, true); cloudPuff(g, mx + mr + 2, my + 2, s - 1, false);
  disc(mx, my, mr + 1, '#8a6a3a'); disc(mx, my, mr, '#e9c98a'); g.fillStyle = '#b8945a'; g.fillRect(mx - mr + 2, my + 2, mr * 2 - 3, Math.floor(mr / 3)); disc(mx, my, mr - 3, '#3d2c66'); disc(mx, my - 1, mr - 5, '#5a4590'); disc(mx, my - 2, Math.max(2, mr - 9), '#6e57a8');
  const isz = full ? 24 : 18; g.drawImage(ICON[k], 0, 0, 24, 24, mx - isz / 2, my - isz / 2, isz, isz);
  sparkle(g, mx + mr + 1, my - mr + 2); sparkle(g, mx - mr - 3, my - mr + 6, '#e9c98a');
  // name banner (ribbon)
  const nl = wrap(g, AUG[k].n, w - 18, full ? 11 : 9).slice(0, 3), lh = full ? 13 : 11, bh = nl.length * lh + 6, by = my + mr + 4;
  g.fillStyle = '#8a6a3a'; g.fillRect(x + 2, by - 1, w - 4, bh + 2); g.fillStyle = '#211932'; g.fillRect(x + 3, by, w - 6, bh); g.fillStyle = '#e9c98a'; g.fillRect(x + 3, by, w - 6, 1); g.fillRect(x + 3, by + bh - 1, w - 6, 1);
  g.fillStyle = '#8a6a3a'; for (const sx of [x - 2, x + w - 4]) { g.fillRect(sx, by + 2, 6, bh - 4); } g.fillStyle = '#211932'; g.fillRect(x - 1, by + 3, 3, bh - 6); g.fillRect(x + w - 2, by + 3, 3, bh - 6);
  nl.forEach((l, i) => txt(g, l, x + w / 2, by + 3 + i * lh, { align: 'center', size: full ? 11 : 9, color: '#fff4dc' }));
  if (full) { const dy = by + bh + 5, dh = y + h - 30 - dy, ls = wrap(g, AUG[k].d, w - 20, 9); g.fillStyle = '#1b1430'; g.fillRect(x + 8, dy, w - 16, dh); g.fillStyle = '#6a5590'; g.fillRect(x + 8, dy, w - 16, 1); lines(g, ls.slice(0, Math.floor((dh - 4) / 11)), x + 11, dy + 3, { size: 9, color: '#efe6f6' }); }
  g.fillStyle = '#e9c98a'; g.fillRect(x + w / 2 - 1, y + h - 8, 3, 3);
}

/* ================= frame loop ================= */
let lastT = performance.now();
// 게임 시간(타이머·애니메이션·네트워크 처리)은 화면 그리기와 따로 돌아서, 탭이 뒤로 가도 멈추지 않아요
function step(now) {
  const dt = Math.min(0.25, Math.max(0, (now - lastT) / 1000)); lastT = now; tickTimer(dt);
  for (let k = TW.length - 1; k >= 0; k--) { const w = TW[k], t = Math.min(1, (now - w.t0) / w.ms); w.fn(t); if (t >= 1) { TW.splice(k, 1); w.res(); } }
  netPump(); return dt;
}
function frame(now) {
  const dt = step(now), g = g0; g.clearRect(0, 0, FW, FH); ui.hits = [];
  GT.setTransform(1, 0, 0, 1, 0, 0); GT.globalAlpha = 1; GT.clearRect(0, 0, ov.width, ov.height); GT.setTransform(OS, 0, 0, OS, 0, 0);
  if (S) {
    drawTex(); g.drawImage(tex, B2X, B2Y);
    drawPetals(g, dt); if (S.rain) drawRain(g);
    const pickMine = myPick();
    if (ui.land && ui.phase === 'game' && !pickMine) drawHud(g);
    if (pickMine) drawPick(g);
    if (ui.toast) { const t = (now - ui.toast.t0) / 1500; if (t >= 1) ui.toast = null; else { const yy = (ui.land ? 36 : 40) - Math.round(Math.max(0, t - 0.7) * 30); g.globalAlpha = t < 0.1 ? t / 0.1 : t > 0.8 ? (1 - t) / 0.2 : 1; txt(g, ui.toast.s, 240, yy, { size: 22, align: 'center', color: ui.toast.c, outline: '#2a1f3d' }); g.globalAlpha = 1; } }
  }
  // 도트 그림을 글씨 아래에 깔기 (확대할 때 흐려지지 않게 최근접 보간)
  GT.globalCompositeOperation = 'destination-over'; GT.imageSmoothingEnabled = false; GT.globalAlpha = 1; GT.drawImage(art, 0, 0, FW, FH); GT.globalCompositeOperation = 'source-over';
  requestAnimationFrame(frame);
}
setInterval(() => { if (document.hidden) step(performance.now()); }, 100);
const TW = []; function tween(ms, fn) { if (RM) ms = Math.min(ms, 90); return new Promise((res) => TW.push({ t0: performance.now(), ms, fn, res })); }
function toast(s, c = '#fff') { ui.toast = { s, c, t0: performance.now() }; }
let app = null;

/* ================= timer ================= */
// 수 15초, 증강 7초. 방장(혼자 연습이면 이 기기)이 시간 초과를 판정하고, 참가자 화면은 표시만 해요.
const TM = { kind: null, el: 0, lim: 15, cut: false };
function startTimer(kind) { TM.kind = kind; TM.el = 0; TM.lim = kind === 'pick' ? 7 : 15; TM.cut = false; }
const myTurn = () => S && ui.phase === 'game' && S.turn === ME && !S.over && !ui.busy && !ui.pick;
const myPick = () => !!(ui.pick && ui.pick.p === ME && S && !S.over);
function timerOwner() { if (!S || S.over || !TM.kind) return 0; if (TM.kind === 'pick') return ui.pick ? ui.pick.p : 0; return S.phase === 'act' ? S.turn : 0; }
const brainOn = () => TM.kind === 'move' && S && S.brain[S.turn] && !TM.cut;
const timeLeft = () => Math.max(0, (brainOn() ? 4 : TM.lim) - TM.el);
const timerFrac = () => (S && S.timerOff ? 1 : TM.kind ? timeLeft() / (brainOn() ? 4 : TM.lim) : 0);
function tickTimer(dt) {
  if (!TM.kind || !S || S.over || S.timerOff || ui.phase !== 'game') { showTimer(); return; }
  const run = TM.kind === 'pick' ? !!ui.pick : S.phase === 'act' && !ui.acting; if (!run) { showTimer(); return; }
  TM.el += dt; const auth = MODE !== 'guest', p = timerOwner();
  if (TM.kind === 'move' && S.brain[p] && !TM.cut && TM.el >= 4) { TM.cut = true; if (auth) doAction(p, { k: 'brainfail' }); }
  if (TM.el >= TM.lim) { if (auth) { const k = TM.kind; TM.kind = null; doAction(p, { k: k === 'pick' ? 'tpick' : 'tmove' }); } else TM.el = TM.lim; }
  showTimer();
}
function showTimer() {
  const mt = timerOwner() === ME, f = mt ? timerFrac() : 0; const bar = $('tBar'); bar.style.width = (f * 100).toFixed(1) + '%'; bar.style.background = mt && brainOn() ? '#ff4df0' : f < 0.3 ? 'var(--red)' : 'var(--cyan)';
  $('tTxt').textContent = S && S.timerOff ? '∞' : mt && TM.kind === 'move' ? Math.ceil(timeLeft()) + '초' : '';
  const ot = timerOwner() === OP && !S.timerOff; $('oppStat').textContent = !S || S.over || ui.phase !== 'game' ? '' : ot ? `${TM.kind === 'pick' ? '증강 고르는 중' : '두는 중'} ${Math.ceil(timeLeft())}초` : S.turn === OP ? '두는 중' : '';
}
function brainFail(p) { if (!S.brain[p]) return; S.brain[p] = 0; TM.cut = true; log(p, '<b>브레인 악셀!</b> 4초를 넘겨서 압수됐어요'); if (p === ME) toast('브레인 악셀 압수!', '#ff4df0'); upd(); }
function moveTimeout(p) {
  if (S.over || S.turn !== p) return; log(p, '시간 초과로 이번 턴이 넘어갔어요');
  if (p === ME) { toast('시간 초과!', '#ff6b5a'); ui.mode = 'play'; ui.arm = null; ui.sel = -1; ui.alkI = -1; ui.aim = null; ui.pawnI = -1; ui.pend = -1; drag = null; }
  endTurn(p);
}

/* ================= flow ================= */
// 기록: { p: 누가, h: 내용, v: 1이면 본인에게만 보임(증강 획득 등) }. {me}/{op}는 보는 사람 기준으로 '내'/'상대'가 돼요.
function log(p, h, priv) { S.log.unshift(priv ? { p, h, v: 1 } : { p, h }); if (S.log.length > 60) S.log.length = 60; }
const seen = (l) => !l.v || l.p === ME || !!S.over;
const logHtml = (l) => { const h = l.h.replaceAll('{me}', nm(l.p)).replaceAll('{op}', nm(3 - l.p)); return l.p ? `<b>${who(l.p)}</b> · ${h}` : h; };
const logText = (l) => logHtml(l).replace(/<[^>]+>/g, '');
function give(p, k) {
  const a = AUG[k]; if (a.t === 'trap') { log(p, '<b>밥 먹을 시간!</b> 밥 먹으러 갔어요. 아무 일도 없어요', true); if (p === ME) toast('밥먹자!', '#ffd84a'); return; }
  if (a.t === 'passive') { S.pas[p][k] = 1; if (k === 'faster') { S.every[p] = 4; S.pickAt[p] = Math.min(S.pickAt[p], S.n[p] + 4); } log(p, `<b>${a.n}</b> 적용`, true); return; }
  S.hand[p].push(k === 'fire' ? { id: S.uid++, k, left: 3 } : { id: S.uid++, k }); log(p, `<b>${a.n}</b> 획득`, true);
}
function take(p, item) { if (item) S.hand[p] = S.hand[p].filter((h) => h.id !== item.id); }
function over(p, line, why) { S.over = p; S.win = line; S.why = why; ui.busy = true; ui.mode = 'play'; ui.arm = null; ui.sel = -1; ui.pend = -1; TM.kind = null; log(p === 3 ? 0 : p, why); upd(); const gen = GEN; setTimeout(() => { if (gen === GEN) showOver(); }, RM ? 100 : 1200); return true; }
function checkWins(p) {
  for (const q of [p, 3 - p]) { const w = five(S.b, q); if (w) return over(q, w, '5목 완성!'); }
  for (const q of [p, 3 - p]) if (S.pas[q].lonely && lonelyCount(q) >= 5) return over(q, null, '외톨이 돌 5개 달성!');
  if (S.b.every((v, i) => v || NZ[i])) return over(3, null, '판이 꽉 차서 무승부'); return false;
}
function tick(p) {
  for (const h of S.hand[p]) if (h.k === 'fire') h.left--; const gone = S.hand[p].filter((h) => h.k === 'fire' && h.left <= 0); if (gone.length) { S.hand[p] = S.hand[p].filter((h) => !gone.includes(h)); log(p, '<b>불타는 돌</b>이 3턴 동안 안 써서 꺼졌어요', true); }
  const n1 = S.n[p] + 1; if (S.brain[p] && n1 >= S.brain[p]) { S.brain[p] = 0; log(p, '<b>브레인 악셀!</b> 효과가 끝났어요'); }
  if (S.rain && S.rain.owner === p && n1 >= S.rain.until) { S.rain = null; drops = []; log(p, '비가 그쳤어요'); }
  const z0 = S.zones.length; S.zones = S.zones.filter((z) => z.owner !== p || n1 < z.until); if (S.zones.length !== z0) { rebuildNZ(); log(p, '중립 구역이 사라졌어요'); }
  const cu = S.curse[p]; if (cu && n1 >= cu.start + 3) S.curse[p] = null;
}
function endTurn(p) { tick(p); S.n[p]++; S.turn = 3 - p; S.left = 0; S.noFive = false; ui.sel = -1; ui.mode = 'play'; ui.arm = null; ui.pawnI = -1; ui.alkI = -1; ui.aim = null; beginTurn(); }
async function beginTurn() {
  const p = S.turn, gen = GEN; if (S.over) return; S.phase = 'begin';
  if (S.n[p] >= S.pickAt[p]) { if (MODE === 'solo' && p !== ME) { botPick(); await sleep(500); } else await pickFlow(p); }
  if (S.over || gen !== GEN) return;
  let cnt = 1, nf = false, bonus = 0; const due = S.due.filter((d) => d.p === p && d.at <= S.n[p]); S.due = S.due.filter((d) => !due.includes(d));
  const sv = due.filter((d) => d.k === 'save').length; if (sv) { cnt = 1 + sv; /* 저축 하나당 그 턴에 돌 1개 더 (총 2개) */ nf = true; log(p, `<b>저축은 좋은 습관</b> 만기! 이번 턴에 돌 ${cnt}개`); if (p === ME) toast('저축 만기!', '#ffd84a'); }
  for (const d of due.filter((d) => d.k === 'stock')) { const r = rand(), k = r < 0.3 ? 0 : r < 0.7 ? 1 : 2; bonus += k; log(p, `<b>주식은 현명한 선택</b> ${k === 0 ? '폭락… 돌 0개' : k === 1 ? '본전, 돌 1개' : '떡상! 돌 2개'} 돌려받음`); toast(k === 0 ? '주가 폭락!' : k === 1 ? '본전!' : '떡상!', k === 0 ? '#5ab0ff' : k === 1 ? '#fff' : '#ff5a5a'); }
  S.left = cnt + bonus; S.noFive = nf; S.phase = 'act';
  if (p === ME) { ui.busy = false; ui.mode = 'play'; ui.arm = null; startTimer('move'); }
  else { ui.busy = true; if (MODE === 'solo') TM.kind = null; else startTimer('move'); }
  upd(); hostSync();
  if (p !== ME && MODE === 'solo') botTurn();
}
// 증강 고르기: 두 기기 모두 같은 시드로 같은 후보 3장을 만들지만, 화면에는 고르는 사람에게만 보여요
function pickFlow(p) {
  return new Promise((res) => {
    const offer = shuffle(KEYS.slice()).slice(0, 3); ui.pick = { p, offer, sel: 0, res, sent: false };
    if (p === ME) { document.body.classList.add('picking'); ui.busy = true; }
    startTimer('pick'); upd(); hostSync();
  });
}
function pickCard(j) { if (!myPick() || ui.pick.sent) return; if (ui.pick.sel === j) pickGo(); else ui.pick.sel = j; }
function pickGo() { if (!myPick() || ui.pick.sent) return; submit({ k: 'pick', j: ui.pick.sel }); }
function choose(j) {
  const pk = ui.pick; if (!pk) return; const k = pk.offer[j]; ui.pick = null; TM.kind = null; document.body.classList.remove('picking');
  give(pk.p, k); S.pickAt[pk.p] = S.n[pk.p] + S.every[pk.p]; if (pk.p === ME) toast(AUG[k].n.length > 12 ? '증강 획득!' : AUG[k].n, '#ffe2a0'); upd(); pk.res();
}
function pickTimeout() { const pk = ui.pick; if (!pk) return; log(pk.p, '시간이 지나 증강을 무작위로 골랐어요'); choose(rnd(pk.offer.length)); }
function botPick() { const offer = shuffle(KEYS.slice()).slice(0, 3), k = offer[rnd(3)]; give(2, k); S.pickAt[2] = S.n[2] + S.every[2]; upd(); }

/* ================= actions ================= */
async function act(p, fn) {
  ui.acting = true; ui.busy = true; ui.sel = -1; ui.pend = -1; upd(); let r;
  try { r = await fn(); } finally { ui.acting = false; }
  if (S.over) { upd(); return 'over'; }
  if (r === 'free') { if (p === ME) { ui.busy = false; ui.mode = 'play'; ui.arm = null; } upd(); hostSync(); return r; }
  if (r === 'placed') { S.left--; if (S.left > 0) { TM.el = 0; TM.cut = false; if (p === ME) { ui.busy = false; ui.mode = 'play'; ui.arm = null; } upd(); hostSync(); return 'more'; } }
  endTurn(p); return 'end';
}
function putStone(p, i) { S.b[i] = p; S.m[i] = null; if (S.armPawn[p]) { S.m[i] = { pawn: { dir: null, start: i } }; S.armPawn[p] = 0; log(p, '다음 돌이 <b>폰</b>이 됐어요'); } if (S.armCham[p]) { S.m[i] = Object.assign(S.m[i] || {}, { cham: 1 }); S.armCham[p] = 0; } }
async function dropAt(p, i) { const d = { x: X(i), y: Y(i), c: dispNext(p), s: 1.4, a: 0 }; view = { st: [...still(), d] }; await tween(170, (t) => { d.s = 1.4 - 0.4 * ease(t); d.a = Math.min(1, t * 2.5); }); view = null; }
async function placeStone(p, i) {
  let at = i;
  if (S.rain && rand() < 0.25) { const nb = around(i).filter((j) => !S.b[j] && !NZ[j]); if (nb.length) { const j = nb[rnd(nb.length)]; const d = { x: X(i), y: Y(i), c: dispNext(p) }; view = { st: [...still(), d] }; await tween(140, () => {}); await tween(260, (t) => { d.x = X(i) + (X(j) - X(i)) * ease(t); d.y = Y(i) + (Y(j) - Y(i)) * ease(t); }); view = null; sparks.push({ x: X(j), y: Y(j), t0: performance.now() }); at = j; log(p, '빗길에 돌이 미끄러졌어요'); } else await dropAt(p, i); } else await dropAt(p, i);
  putStone(p, at);
  const cu = S.curse[p]; if (cu && cu.hits.includes(S.n[p] - cu.start)) { const free = freeCells(); if (free.length) { const j = free[rnd(free.length)], c = S.b[at], mm = S.m[at]; const d = { x: X(at), y: Y(at), c: shown(at), s: 1, a: 1 }; S.b[at] = 0; S.m[at] = null; view = { st: [...still(), d] };
    await tween(220, (t) => { d.s = 1 - 0.8 * t; d.a = 1 - t; }); sparks.push({ x: X(at), y: Y(at), t0: performance.now() }); d.x = X(j); d.y = Y(j); await tween(220, (t) => { d.s = 0.2 + 0.8 * ease(t); d.a = t; }); view = null; S.b[j] = c; S.m[j] = mm; at = j; log(p, '<b>빡침!</b> 둔 돌이 엉뚱한 곳으로 옮겨졌어요'); toast('빡침!', '#ff4d4d'); } }
  S.last = at; if (p === ME && S.brain[ME]) { ui.flash = 1; upd(); setTimeout(() => { ui.flash = 0; upd(); }, 260); } return at;
}
async function placeAct(p, i) { await placeStone(p, i); return checkWins(p) ? 'over' : 'placed'; }
async function fireAct(p, i, item) {
  take(p, item); upd(); toast('불타는 돌!', '#ff8a3a');
  const { nb, burned } = fireApply(S.b, i, p); const mine = burned.filter((j) => S.b[j] === p).length, theirs = burned.length - mine; const set = new Set(burned), st = still(), d = { x: X(i), y: Y(i), c: p, s: 1.4, a: 0 }; view = { st: [...st, d] };
  await tween(220, (t) => { d.s = 1.4 - 0.4 * ease(t); d.a = Math.min(1, t * 2); });
  const seeds = around(i).map((j) => ({ x: X(j), y: Y(j), r: Math.random() * 6 })), burn = st.filter((s) => set.has(s.i)); let ft = 0;
  fx = [(g) => { const k = Math.sin(Math.PI * Math.min(1, ft * 1.15)); const now = performance.now(); for (const s of seeds) for (let q = 0; q < 7; q++) { const h = Math.floor((5 + ((now / 60 + s.r * 7 + q * 3) % 7)) * k), x = P(s.x) - 6 + q * 2; g.fillStyle = q % 3 ? '#ff7a22' : '#ffd84a'; g.fillRect(x, P(s.y) + 5 - h, 2, h); g.fillStyle = '#fff2a8'; g.fillRect(x, P(s.y) + 5 - Math.floor(h / 3), 2, 1); } }];
  await tween(1000, (t) => { ft = t; for (const s of burn) s.a = 1 - ease(Math.max(0, (t - 0.3) / 0.7)); }); fx = []; view = null;
  S.b = nb; for (const j of burned) S.m[j] = null; S.b[i] = 0; putStone(p, i); S.last = i; log(p, `<b>불타는 돌</b>: {me} 돌 ${mine}개, {op} 돌 ${theirs}개가 탔어요`); return checkWins(p) ? 'over' : 'placed';
}
async function tableAct(p, c, item) {
  take(p, item); upd(); toast('밥상 엎기!', '#e8b060'); const r = tableApply(S.b, S.m, c), mv = new Set(r.moves.map((m) => m.from)); const base = still().filter((s) => !mv.has(s.i));
  const fl = r.moves.map((m) => ({ x: X(m.from), y: Y(m.from), c: dispStone(m.c, m.m), a: 1, s: 1, fx: X(m.from), fy: Y(m.from), tx: X(m.to), ty: Y(m.to) })); const cx = X(r.cells[4]), cy = Y(r.cells[4]); let pt = 0; view = { st: [...base, ...fl] };
  fxu = [(g) => { if (pt >= 1) return; g.save(); g.translate(P(cx), P(cy) - pt * 16); g.rotate(-pt * 0.9); g.globalAlpha = 0.9 * (1 - pt); g.fillStyle = '#8a5a2b'; g.fillRect(-26, -26, 52, 52); g.fillStyle = '#5e3a18'; g.fillRect(-26, -26, 52, 3); g.fillRect(-26, 23, 52, 3); g.restore(); }];
  await tween(340, (t) => { pt = t; for (const s of fl) { s.s = 1 + 0.4 * ease(t); s.y = s.fy - 0.6 * ease(t); s.x = s.fx + Math.sin(t * 9 + s.fx) * 0.08; } });
  await tween(560, (t) => { pt = 1; const e = ease(t); for (const s of fl) { s.x = s.fx + (s.tx - s.fx) * e; s.y = s.fy - 0.6 + (s.ty - s.fy + 0.6) * e - Math.sin(Math.PI * t) * 0.9; s.s = 1.4 - 0.4 * t; } });
  fxu = []; view = null; S.b = r.nb; S.m = r.nm; S.last = -1; log(p, `<b>밥상 엎기</b>: 돌 ${r.moves.length}개를 섞었어요`); return checkWins(p) ? 'over' : 'end';
}
async function neutralAct(p, c, item) {
  take(p, item); upd(); toast('중립국!', '#e8eef8'); const cells = zoneCells(c); const z = { cells, owner: p, until: S.n[p] + 7 };
  let pt = 0; fx = [(g) => { g.globalAlpha = pt; for (const i of cells) { g.fillStyle = '#fff'; g.fillRect(P(X(i)) - BC / 2, P(Y(i)) - BC / 2, BC, BC); } g.globalAlpha = 1; }]; await tween(400, (t) => { pt = Math.sin(Math.PI * t); }); fx = [];
  S.zones.push(z); rebuildNZ(); log(p, '<b>중립국,중립국,중립국</b>: 2×2 중립 구역 생성 (7턴)'); return checkWins(p) ? 'over' : 'end';
}
async function alkAct(p, i, vx, vy, item) {
  take(p, item); upd(); toast('알까기!', '#5ab0ff');
  await dropAt(p, i); putStone(p, i); const sp = len(vx, vy); fx = [(g) => arrow(g, X(i), Y(i), vx / sp, vy / sp, (sp - VMIN) / (VMAX - VMIN))]; await sleep(700); fx = [];
  const r = alkRun(S.b, S.m, i, p, vx, vy, true), bs = r.bs, F = r.frames; const st = bs.map((a) => ({ x: a.x0, y: a.y0, c: dispStone(a.c, a.m), a: 1, s: 1 })); view = { st };
  await tween((F.length * 1000) / 60, (t) => { const f = F[Math.min(F.length - 1, Math.floor(t * (F.length - 1)))]; f.forEach((q, k) => { st[k].x = q[0]; st[k].y = q[1]; if (q[2] >= 0) { const z = Math.min(1, q[2] / 40); st[k].s = 1 - 0.5 * z; st[k].a = 1 - z; } }); });
  const from = st.map((s) => ({ x: s.x, y: s.y })); await tween(200, (t) => { bs.forEach((a, k) => { if (a.out) { st[k].a = 0; return; } const e = ease(t); st[k].x = from[k].x + (X(a.to) - from[k].x) * e; st[k].y = from[k].y + (Y(a.to) - from[k].y) * e; }); });
  view = null; S.b = r.nb; S.m = r.nm; S.last = r.me.out ? -1 : r.me.to; const lost = bs.filter((a) => a.out), om = lost.filter((a) => a.c === p).length, ot = lost.length - om;
  log(p, `<b>게임 잘못 찾아오셨어요!</b> 알까기: ${lost.length ? `{op} 돌 ${ot}개${om ? `, {me} 돌 ${om}개` : ''} 아웃` : '아웃된 돌 없음'}`); return checkWins(p) ? 'over' : 'placed';
}
async function useCat(p) {
  toast('고양이 난입!', '#e8913a'); const plan = catPlan(S.b, S.m), st = still(), byI = new Map(st.map((s) => [s.i, s])); view = { st };
  const cat = { x: plan.path[0][0], y: plan.path[0][1], ang: 0, t: 0 }; fx = [(g) => catSprite(g, cat)]; const seg = RM ? 10 : 90, pend = []; let hi = 0;
  for (let k = 1; k < plan.path.length; k++) { const a = plan.path[k - 1], b = plan.path[k]; cat.ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    await tween(seg * len(b[0] - a[0], b[1] - a[1]), (t) => { cat.x = a[0] + (b[0] - a[0]) * t; cat.y = a[1] + (b[1] - a[1]) * t; cat.t += 0.03; });
    while (hi < plan.hits.length && plan.hits[hi].step === k) { const h = plan.hits[hi++], s = byI.get(h.from); if (!s) continue; byI.delete(h.from); if (h.to >= 0) byI.set(h.to, s); sparks.push({ x: s.x, y: s.y, t0: performance.now() }); const x0 = s.x, y0 = s.y;
      pend.push(tween(220, (t) => { const e = ease(t); s.x = x0 + (h.tx - x0) * e; s.y = y0 + (h.ty - y0) * e; if (h.to < 0) { s.a = 1 - t; s.s = 1 - 0.45 * t; } })); } }
  await Promise.all(pend); fx = []; view = null; S.b = plan.nb; S.m = plan.nm; S.last = -1; const moved = plan.hits.filter((h) => h.to >= 0 && h.to !== h.from).length, fell = plan.hits.filter((h) => h.to < 0).length;
  log(p, `<b>고양이 난입</b>: ${plan.hits.length ? `돌 ${moved}개를 쳐냈고 ${fell}개가 판 밖으로 떨어졌어요` : '고양이가 돌을 하나도 못 건드렸어요'}`); return checkWins(p) ? 'over' : 'free';
}
async function flipAct(p) {
  toast('흑백 반전!', '#fff'); const st = still(); view = { st };
  await tween(500, (t) => { for (const s of st) { s.s = Math.abs(Math.cos(Math.PI * t)) + 0.02; if (t >= 0.5) s.c = dispStone(3 - S.b[s.i], S.m[s.i]); } }); view = null;
  S.b = S.b.map((v) => (v ? 3 - v : 0)); log(p, '<b>흑백 반전</b>: 판 위의 흑돌과 백돌이 바뀌었어요'); return checkWins(p) ? 'over' : 'end';
}
async function pawnAct(p, from, mv) {
  const pw = S.m[from].pawn, c = S.b[from]; if (!pw.dir) { pw.dir = mv.dir; pw.start = from; }
  const d = { x: X(from), y: Y(from), c: shown(from) }; const st = still().filter((s) => s.i !== from && !(mv.cap && s.i === mv.to)); const cap = mv.cap ? { x: X(mv.to), y: Y(mv.to), c: shown(mv.to), a: 1, s: 1 } : null; view = { st: [...st, ...(cap ? [cap] : []), d] };
  await tween(260, (t) => { d.x = X(from) + (X(mv.to) - X(from)) * ease(t); d.y = Y(from) + (Y(mv.to) - Y(from)) * ease(t); if (cap) { cap.a = 1 - t; cap.s = 1 + t * 0.4; } }); view = null; if (cap) sparks.push({ x: X(mv.to), y: Y(mv.to), t0: performance.now() });
  S.b[mv.to] = c; S.m[mv.to] = S.m[from]; S.b[from] = 0; S.m[from] = null; S.last = mv.to; log(p, `<b>폰</b>이 ${mv.cap ? '상대 돌을 잡고 ' : ''}한 칸 움직였어요`);
  if (pawnWins(pw, mv.to, pw.dir)) { toast('폰 승진!', '#ffd84a'); over(p, null, '폰이 끝에서 끝까지 갔어요! 특수 승리'); return 'over'; }
  return checkWins(p) ? 'over' : 'placed';
}
async function instantAct(p, item) {
  const k = item.k; take(p, item); upd();
  switch (k) {
    case 'cat': return useCat(p);
    case 'brain': S.brain[p] = S.n[p] + 3; TM.el = 0; TM.cut = false; toast('브레인 악셀!', '#38e1ff'); log(p, '<b>브레인 악셀!</b> 3턴 동안 AI 안경 착용'); return 'free';
    case 'rain': S.rain = { owner: p, until: S.n[p] + 5 }; toast('추적추적…', '#9fc8ff'); log(p, '<b>잔비</b>: 5턴 동안 비가 내려요'); return 'free';
    case 'annoy': { const q = 3 - p, subs = [[0], [1], [2], [0, 1], [0, 2], [1, 2], [0, 1, 2]]; S.curse[q] = { start: S.n[q], hits: subs[rnd(7)] }; toast('빡치게 해주마!', '#ff4d4d'); log(p, '<b>게임이란 자고로…</b> {op} 다음 3턴 중 일부가 저주받았어요'); return 'free'; }
    case 'pawn': S.armPawn[p] = 1; toast('다음 돌은 폰!', '#f4efe4'); log(p, '<b>진짜 당신은 게임 잘못 찾아 오셨는데요</b> 발동'); return 'free';
    case 'cham': S.armCham[p] = 1; if (p === ME) toast('카멜레온!', '#7bd65a'); log(p, '<b>나는야 카멜레온</b> 발동: 다음 돌이 위장해요', true); return 'free';
    case 'flip': return flipAct(p);
    case 'save': S.due.push({ p, k: 'save', at: S.n[p] + 4 }); toast('저축!', '#ffd84a'); log(p, '<b>저축은 좋은 습관</b>: 4턴 뒤 돌 2개'); return checkWins(p) ? 'over' : 'end';
    case 'stock': S.due.push({ p, k: 'stock', at: S.n[p] + 2 }); toast('매수!', '#ff5a5a'); log(p, '<b>주식은 현명한 선택</b>: 2턴 뒤 결과 발표'); return checkWins(p) ? 'over' : 'end';
  }
  return 'free';
}

/* ================= actions as data (멀티에서 주고받는 형태) ================= */
// { k:'place', i } · { k:'fire', i, id } · { k:'alk', i, vx, vy, id } · { k:'table'|'neutral', c, id } · { k:'inst', id }
// { k:'pawn', from, to } · { k:'pick', j } · 시간 초과: { k:'tmove' } { k:'tpick' } { k:'brainfail' }
const hasItem = (p, id, k) => { const h = S.hand[p].find((x) => x.id === id); return h && (!k || h.k === k) ? h : null; };
const cellOk = (i) => Number.isInteger(i) && i >= 0 && i < NN && !S.b[i] && !NZ[i];
function valid(p, a) {
  if (!S || !a || S.over || ui.acting || ui.phase !== 'game') return false;
  if (a.k === 'pick' || a.k === 'tpick') return !!ui.pick && ui.pick.p === p && (a.k === 'tpick' || (Number.isInteger(a.j) && a.j >= 0 && a.j < ui.pick.offer.length));
  if (ui.pick || S.turn !== p || S.phase !== 'act') return false;
  switch (a.k) {
    case 'tmove': return true;
    case 'brainfail': return !!S.brain[p];
    case 'place': return cellOk(a.i) && !(S.noFive && makesFive(a.i, p)) && !banned(p, a.i);
    case 'fire': return cellOk(a.i) && !!hasItem(p, a.id, 'fire');
    case 'alk': return cellOk(a.i) && !!hasItem(p, a.id, 'alk') && Number.isFinite(a.vx) && Number.isFinite(a.vy) && len(a.vx, a.vy) <= VMAX + 1e-6 && len(a.vx, a.vy) >= VMIN - 1e-6;
    case 'table': case 'neutral': return Number.isInteger(a.c) && a.c >= 0 && a.c < NN && !!hasItem(p, a.id, a.k);
    case 'inst': { const h = hasItem(p, a.id); return !!h && AUG[h.k].t === 'instant'; }
    case 'pawn': return Number.isInteger(a.from) && a.from >= 0 && a.from < NN && S.b[a.from] === p && !!(S.m[a.from] && S.m[a.from].pawn) && pawnMoves(a.from).some((m) => m.to === a.to);
  }
  return false;
}
function runAction(p, a) {
  switch (a.k) {
    case 'pick': return choose(a.j);
    case 'tpick': return pickTimeout();
    case 'brainfail': return brainFail(p);
    case 'tmove': return moveTimeout(p);
    case 'place': return act(p, () => placeAct(p, a.i));
    case 'fire': return act(p, () => fireAct(p, a.i, hasItem(p, a.id)));
    case 'alk': return act(p, () => alkAct(p, a.i, a.vx, a.vy, hasItem(p, a.id)));
    case 'table': return act(p, () => tableAct(p, a.c, hasItem(p, a.id)));
    case 'neutral': return act(p, () => neutralAct(p, a.c, hasItem(p, a.id)));
    case 'inst': return act(p, () => instantAct(p, hasItem(p, a.id)));
    case 'pawn': { const mv = pawnMoves(a.from).find((m) => m.to === a.to); return act(p, () => pawnAct(p, a.from, mv)); }
  }
}
function apply(p, a, s) { S.seq++; seed(s); runAction(p, a); }
// 이 기기 플레이어의 입력. 참가자는 방장에게 보내고, 방장·혼자 연습은 바로 처리해요.
function submit(a) {
  if (MODE === 'guest') {
    if (!link || !link.connected) { toast('연결이 끊겼어요', '#ff6b5a'); return; }
    link.send({ t: 'in', a, sq: S.seq }); ui.busy = true; ui.sel = -1; if (a.k === 'pick' && ui.pick) ui.pick.sent = true; if (a.i != null && a.k !== 'alk') ui.pend = a.i; upd(); return;
  }
  doAction(ME, a);
}
function doAction(p, a) {
  if (!valid(p, a)) return false; const s = newSeed();
  if (MODE === 'host' && link) link.send({ t: 'do', p, a, s, sq: S.seq });
  apply(p, a, s); return true;
}

/* ================= bot (혼자 연습) ================= */
function botAlk(b) {
  const ht = new Map(); for (const w of WIN) { let m = 0, o = 0; for (const i of w) { if (b[i] === 2) m++; else if (b[i] === 1) o++; } if (m || o < 2) continue; for (const i of w) if (b[i] === 1) ht.set(i, (ht.get(i) || 0) + WO[o]); }
  const tgts = [...ht.entries()].sort((p, q) => q[1] - p[1]).slice(0, 10).map((e) => e[0]); let best = null;
  for (const t of tgts) for (const [dx, dy] of DIR8) { const px = X(t) - dx, py = Y(t) - dy; if (!inb(px, py) || b[I(px, py)] || NZ[I(px, py)]) continue; const L = len(dx, dy);
    for (const sp of [9, 15]) { const vx = (dx / L) * sp, vy = (dy / L) * sp, r = alkRun(b, S.m, I(px, py), 2, vx, vy, false), v = outcome(r.nb, 2); if (!best || v > best.v) best = { i: I(px, py), vx, vy, v }; } }
  return best;
}
function botChoose() {
  const h = S.hand[2], on = S.botAug, nf = S.noFive, bn = bestNormal(S.b, 2, nf), opts = []; if (bn.i >= 0) opts.push({ v: bn.v, go: () => placeAct(2, bn.i) });
  for (let i = 0; i < NN; i++) { if (S.b[i] !== 2 || !S.m[i] || !S.m[i].pawn) continue; for (const mv of pawnMoves(i)) { const nb = S.b.slice(); nb[mv.to] = 2; nb[i] = 0; const pw = S.m[i].pawn; let v = outcome(nb, 2); if (pawnWins(pw.dir ? pw : { start: i }, mv.to, mv.dir)) v = 2e9; opts.push({ v: v - 4, go: () => pawnAct(2, i, mv) }); } }
  if (on && bn.v < 1e9) { const one = S.left === 1;
    const f = h.find((x) => x.k === 'fire'); if (f && !nf) { let best = null; for (let i = 0; i < NN; i++) { if (S.b[i] || NZ[i]) continue; const r = fireApply(S.b, i, 2); if (!r.burned.some((j) => S.b[j] === 1)) continue; const v = outcome(r.nb, 2); if (!best || v > best.v) best = { i, v }; }
      const last = f.left <= 1; if (best && best.v > (last ? Math.max(-1e7, bn.v - 2000) : bn.v + 40)) opts.push({ v: last ? Math.max(best.v, bn.v + 1) : best.v, go: () => fireAct(2, best.i, f) }); }
    const a = h.find((x) => x.k === 'alk'); if (a && !nf) { const best = botAlk(S.b); if (best && best.v > bn.v + 40) opts.push({ v: best.v - 30, go: () => alkAct(2, best.i, best.vx, best.vy, a) }); }
    const t = h.find((x) => x.k === 'table'); if (t && one) { let best = null; for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const c = I(x, y); if (tableCells(c).filter((i) => S.b[i] === 1).length < 2) continue; let sum = 0; for (let k = 0; k < 6; k++) sum += Math.max(-1e6, outcome(tableApply(S.b, S.m, c).nb, 2)); if (!best || sum / 6 > best.v) best = { c, v: sum / 6 }; }
      if (best && best.v > bn.v + 60) opts.push({ v: best.v - 60, go: () => tableAct(2, best.c, t) }); }
    const z = h.find((x) => x.k === 'neutral'); if (z && one) { let best = null; for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) { const cells = zoneCells(I(x, y)); const old = cells.map((i) => NZ[i]); for (const i of cells) NZ[i] = 1; const v = Math.max(-1e6, outcome(S.b, 2)); cells.forEach((i, k) => { NZ[i] = old[k]; }); if (!best || v > best.v) best = { c: I(x, y), v }; }
      if (best && best.v > bn.v + 100) opts.push({ v: best.v - 50, go: () => neutralAct(2, best.c, z) }); }
    const fl = h.find((x) => x.k === 'flip'); if (fl && one) { const v = outcome(S.b.map((q) => (q ? 3 - q : 0)), 2); if (v > bn.v + 300) opts.push({ v: v - 100, go: () => instantAct(2, fl) }); }
    const calm = bn.v > -30 && bn.v < 200; for (const k of ['save', 'stock']) { const it = h.find((x) => x.k === k); if (it && one && calm && rand() < 0.3) opts.push({ v: bn.v + 5, go: () => instantAct(2, it) }); } }
  if (!opts.length) return async () => 'end'; opts.sort((p, q) => q.v - p.v); return opts[0].go;
}
function botWants(k) { const cnt = S.b.filter((v) => v).length; switch (k) { case 'brain': case 'annoy': return true; case 'pawn': return !S.armPawn[2] && !S.m.some((m, i) => m && m.pawn && S.b[i] === 2); case 'cham': return !S.armCham[2] && rand() < 0.6; case 'rain': return !S.rain && rand() < 0.3; case 'cat': return cnt >= 6 && (evalB(S.b, 2) < -150 || rand() < 0.35); } return false; }
async function botTurn() {
  const gen = GEN, alive = () => gen === GEN && !S.over && S.turn === 2;
  await sleep(850); if (!alive()) return;
  if (S.botAug) for (const k of ['brain', 'annoy', 'pawn', 'cham', 'rain', 'cat']) { const it = S.hand[2].find((x) => x.k === k); if (!it || !botWants(k)) continue; const r = await act(2, () => instantAct(2, it)); if (r === 'over' || !alive()) return; await sleep(350); if (!alive()) return; }
  while (alive()) { await sleep(250); if (!alive()) return; const step_ = botChoose(); const r = await act(2, step_); if (r !== 'more') break; await sleep(350); }
}

/* ================= ui text + DOM hud (세로 화면) ================= */
function hintText() {
  if (S.over) return S.why + (MODE === 'solo' ? ' 새 게임을 눌러 다시 해보세요.' : ' 결과 보기에서 한 판 더 할 수 있어요.');
  if (ui.pick) return ui.pick.p === ME ? '증강을 고르세요. 한 번 누르면 선택, 한 번 더 누르면 결정이에요.' : '상대가 증강을 고르는 중이에요…';
  if (S.turn !== ME) return '상대가 두는 중이에요…'; if (ui.busy) return '…';
  const s = ui.sel >= 0, more = S.left > 1 ? ` (이번 턴 남은 돌 ${S.left}개)` : '';
  switch (ui.mode) {
    case 'fire': return s ? '한 번 더 누르면 불타는 돌을 놓아요.' : '불타는 돌을 놓을 칸을 고르세요.';
    case 'alk-place': return '알까기할 돌을 놓을 칸을 누르세요.';
    case 'alk-aim': { if (!ui.aim) return '날릴 쪽을 누르거나 끌어 보세요. 돌에서 멀리 누를수록 세게 날아가요.'; const gd = aimGuide();
      return `힘 ${Math.round(ui.aim.pw * 100)}% · 점선이 돌이 갈 길이에요.${gd.out ? ' 이대로면 내 돌이 판 밖으로 나가요!' : gd.hit >= 0 ? ' 동그라미 친 돌에 맞아요.' : ''} 정했으면 발사!`; }
    case 'table': return s ? '한 번 더 누르면 엎어요. 이번 턴은 끝나요.' : '엎을 3×3 구역의 가운데를 고르세요.';
    case 'neutral': return s ? '한 번 더 누르면 중립 구역을 만들어요.' : '2×2 중립 구역의 왼쪽 위 칸을 고르세요.';
    case 'pawn': return s ? '한 번 더 누르면 폰이 움직여요.' : '초록 칸으로 이동, 빨강 칸은 잡기예요.';
    case 'confirm': return `${AUG[ui.arm.k].n}: ${AUG[ui.arm.k].s}. 사용을 누르세요.`;
    default: return (s ? '한 번 더 누르면 놓아요.' : '빈칸을 누르면 미리 보이고, 한 번 더 누르면 놓아요.') + more + (S.noFive ? ' 이번 턴엔 5목 금지.' : '') + (ME === 1 && bans().size ? ' 빨간 X는 33 금수 자리예요.' : '');
  }
}
// 진행 중인 효과. 상대의 숨은 효과(외톨이, 증강 주기, 카멜레온)는 대국이 끝날 때까지 안 보여요.
function fxList(p) {
  const o = [], n = S.n[p], hide = p !== ME && !S.over; if (S.brain[p]) o.push(`브레인 악셀 ${S.brain[p] - n}턴`); if (S.rain && S.rain.owner === p) o.push(`잔비 ${S.rain.until - n}턴`); for (const z of S.zones) if (z.owner === p) o.push(`중립국 ${z.until - n}턴`);
  for (const d of S.due) if (d.p === p) o.push(`${d.k === 'save' ? '저축 만기' : '주식 발표'} ${d.at - n}턴 뒤`);
  if (!hide) { if (S.pas[p].lonely) o.push(`외톨이 돌 ${lonelyCount(p)}/5`); if (S.pas[p].faster) o.push('증강 주기 4수'); if (S.armCham[p]) o.push('다음 돌: 카멜레온'); }
  if (S.armPawn[p]) o.push('다음 돌: 폰'); if (S.curse[p]) o.push('빡침 주의'); return o;
}
function faceTo(id, src, sx, sy, sw, sh) { const c = $(id), g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, c.width, c.height); g.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height); }
function upd() {
  if (!S) return; const mine = myTurn(), solo = MODE === 'solo', over = !!S.over;
  $('oppWho').textContent = `${oppName} · ${colN(OP)}`; $('meWho').textContent = `${myName || '나'} · ${colN(ME)}`;
  const oh = S.hand[OP].map((h) => [h.k, AUG[h.k].n + (h.k === 'fire' ? ' ' + h.left : '')]).concat(Object.keys(S.pas[OP]).map((k) => [k, AUG[k].n]));
  $('oppHand').innerHTML = !oh.length ? '<span class="empty">증강 없음</span>' : over ? oh.map(([k, n]) => `<span class="chip"><img src="${ICONURL[k]}" alt="">${n}</span>`).join('')
    : oh.map(() => `<span class="chip"><img src="${ICONURL.unknown}" alt="">?</span>`).join('') + `<span class="empty">비공개 ${oh.length}개</span>`;
  const tl = (p) => fxList(p).map((t) => `<span>${t}</span>`).join('') + (over ? '' : `<span style="color:var(--soft)">다음 증강까지 ${Math.max(0, S.pickAt[p] - S.n[p])}수</span>`);
  $('oppFx').innerHTML = tl(OP); $('meFx').innerHTML = tl(ME);
  const cards = S.hand[ME].map((h) => `<button class="card" type="button" data-id="${h.id}" aria-pressed="${!!(ui.arm && ui.arm.id === h.id)}"${mine && ui.mode !== 'alk-aim' ? '' : ' disabled'}><img src="${ICONURL[h.k]}" alt=""><b>${AUG[h.k].n}</b><em>${h.k === 'fire' ? h.left + '턴 남음 · ' : ''}${AUG[h.k].s}</em></button>`)
    .concat(Object.keys(S.pas[ME]).map((k) => `<button class="card pas" type="button" disabled><img src="${ICONURL[k]}" alt=""><b>${AUG[k].n}</b><em>적용 중 · ${AUG[k].s}</em></button>`));
  $('hand').innerHTML = cards.join('') || `<p class="empty">증강이 없어요.${solo ? ' 위의 테스트 버튼으로 바로 받아볼 수도 있어요.' : ' 5수마다 하나씩 골라요.'}</p>`;
  $('hintTxt').textContent = hintText(); const aiming = mine && ui.mode === 'alk-aim';
  $('useBtn').style.display = mine && (ui.mode === 'confirm' || aiming) ? 'inline-block' : 'none'; $('useBtn').textContent = aiming ? '발사!' : '사용'; $('useBtn').disabled = aiming && !ui.aim;
  $('cancel').style.display = mine && (ui.arm || ui.mode === 'pawn') ? 'inline-block' : 'none';
  $('log').innerHTML = S.log.filter(seen).map((l) => `<li>${logHtml(l)}</li>`).join('') || '<li>아직 기록이 없어요.</li>';
  $('botAug').checked = S.botAug; $('tOff').checked = S.timerOff;
  $('testBtn').hidden = !solo; $('newBtn').hidden = !solo && !over; $('newBtn').textContent = solo ? '새 게임' : '결과'; $('newBtn').disabled = solo && ui.acting && !over; $('leaveBtn').disabled = ui.acting && !over;
  $('tag').textContent = over ? '대국 끝' : S.turn === ME ? '내 차례' : '상대 차례';
  $('sub').textContent = solo ? '벚꽃 정자 대국 · 봇과 연습' : `벚꽃 정자 대국 · 방 ${roomCode} · ${oppName}님과 대결`;
  faceTo('meFace', meSprite(!!S.brain[ME], ui.flash), 0, 0, 24, 24); faceTo('oppFace', oppSprite('idle', S.over === OP ? 'happy' : S.over === ME ? 'sad' : '', S.brain[OP] ? 1 : 0), 4, 0, 32, 32);
  showTimer();
}
function showOver() {
  if (!S || !S.over) return; $('overT').textContent = S.over === ME ? '이겼어요!' : S.over === OP ? '졌어요' : '무승부'; $('overS').textContent = S.why; renderOver(); $('overM').classList.add('on');
}
function renderOver() {
  const solo = MODE === 'solo', on = !!(link && link.connected && oppOn);
  $('againBtn').textContent = solo ? '다시 하기' : meReady ? '상대를 기다리는 중… (취소)' : '한 판 더';
  $('againBtn').disabled = !solo && !on; $('againBtn').classList.toggle('on', !solo && meReady);
  $('overR').textContent = solo ? '' : !on ? '상대와 연결이 끊겼어요' : oppReady ? `${oppName}님이 한 판 더 하고 싶어 해요!` : '한 판 더 하면 흑백이 바뀌어요';
}
function resetUi() {
  GEN++; view = null; fx = []; fxu = []; drag = null; ui.pick = null; heatKey = ''; drops = []; TM.kind = null; ui.acting = false; ui.busy = true;
  ui.mode = 'play'; ui.arm = null; ui.sel = -1; ui.alkI = -1; ui.aim = null; ui.pawnI = -1; ui.pend = -1; ui.toast = null; document.body.classList.remove('picking');
  for (const m of ['overM', 'testM']) $(m).classList.remove('on'); rebuildNZ();
}
function newGame() { const keep = S ? { botAug: S.botAug, timerOff: S.timerOff } : {}; MODE = 'solo'; ME = 1; OP = 2; oppName = '봇'; S = fresh(); Object.assign(S, keep); resetUi(); ui.phase = 'game'; showScreen(null); seed(newSeed()); beginTurn(); }
function tryNew() { if (MODE !== 'solo') { showOver(); return; } if (ui.acting && !S.over) return; newGame(); }
function openTest() { if (MODE === 'solo') $('testM').classList.add('on'); }
function armCard(h) { if (!myTurn() || ui.mode === 'alk-aim') return; if (ui.arm && ui.arm.id === h.id) { ui.arm = null; ui.mode = 'play'; } else { ui.arm = h; ui.mode = { fire: 'fire', alk: 'alk-place', table: 'table', neutral: 'neutral' }[h.k] || 'confirm'; } ui.sel = -1; upd(); }
function useArmed() { if (!myTurn() || ui.mode !== 'confirm' || !ui.arm) return; const it = ui.arm; ui.mode = 'play'; ui.arm = null; submit({ k: 'inst', id: it.id }); }
function cancelArm() { ui.arm = null; ui.mode = 'play'; ui.sel = -1; ui.pawnI = -1; ui.alkI = -1; ui.aim = null; drag = null; upd(); }

/* ================= input ================= */
function toPx(e) { const r = ov.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * FW, y: ((e.clientY - r.top) / r.height) * FH }; }
const toG = (p) => ({ x: (p.x - B2X - BM) / BC, y: (p.y - B2Y - BM) / BC });
function hitAt(p) { for (let k = ui.hits.length - 1; k >= 0; k--) { const h = ui.hits[k]; if (p.x >= h.x && p.y >= h.y && p.x < h.x + h.w && p.y < h.y + h.h) return h; } return null; }
function onTap(gp) {
  if (!myTurn()) return; const x = Math.round(gp.x), y = Math.round(gp.y); if (!inb(x, y)) return; const i = I(x, y), m = ui.mode;
  const conf = () => { if (ui.sel !== i) { ui.sel = i; upd(); return false; } ui.sel = -1; return true; };
  if (m === 'play' || m === 'confirm') { if (m === 'confirm') { ui.arm = null; ui.mode = 'play'; }
    if (S.b[i]) { if (S.b[i] === ME && S.m[i] && S.m[i].pawn) { ui.mode = 'pawn'; ui.pawnI = i; ui.sel = -1; upd(); } return; }
    if (NZ[i]) { toast('중립 구역!', '#e8eef8'); return; } if (S.noFive && makesFive(i, ME)) { toast('5목 금지 턴!', '#ffd84a'); return; } if (banned(ME, i)) { toast('33 금수!', '#ff4d4d'); ui.sel = -1; return; }
    if (conf()) submit({ k: 'place', i }); return; }
  if (m === 'pawn') { if (i === ui.pawnI) { ui.mode = 'play'; ui.pawnI = -1; ui.sel = -1; upd(); return; } const mv = pawnMoves(ui.pawnI).find((q) => q.to === i); if (!mv) return; if (conf()) { const f = ui.pawnI; ui.mode = 'play'; ui.pawnI = -1; submit({ k: 'pawn', from: f, to: i }); } return; }
  const it = ui.arm; if (!it) return;
  if (m === 'fire') { if (S.b[i] || NZ[i]) return; if (conf()) { ui.mode = 'play'; ui.arm = null; submit({ k: 'fire', i, id: it.id }); } return; }
  if (m === 'table') { if (conf()) { ui.mode = 'play'; ui.arm = null; submit({ k: 'table', c: i, id: it.id }); } return; }
  if (m === 'neutral') { if (conf()) { ui.mode = 'play'; ui.arm = null; submit({ k: 'neutral', c: i, id: it.id }); } return; }
  if (m === 'alk-place') { if (S.b[i] || NZ[i]) return; ui.sel = -1; ui.mode = 'alk-aim'; ui.alkI = i; ui.aim = null; toast('날릴 쪽을 눌러요!', '#5ab0ff'); upd(); }
}
ov.addEventListener('pointerdown', (e) => {
  const p = toPx(e), h = hitAt(p); if (h) { drag = { hit: h }; return; }
  if (!myTurn()) return; const g = toG(p);
  if (ui.mode === 'alk-aim') { if (ui.land && (p.x < 116 || p.x > 364)) return; drag = { aim: true }; aimAt(g); try { ov.setPointerCapture(e.pointerId); } catch (_) { /* */ } e.preventDefault(); return; }
  drag = { tap: true };
});
ov.addEventListener('pointermove', (e) => { const p = toPx(e), h = hitAt(p); ui.hover = h ? h.id : null; if (drag && drag.aim && myTurn() && ui.mode === 'alk-aim') aimAt(toG(p)); });
// 조준하는 동안 손가락으로 끌어도 페이지가 스크롤되지 않게 (스크롤되면 터치가 취소돼요)
for (const t of ['touchstart', 'touchmove']) ov.addEventListener(t, (e) => { if (myTurn() && ui.mode === 'alk-aim') e.preventDefault(); }, { passive: false });
ov.addEventListener('pointerup', (e) => {
  if (!drag) return; const d = drag; drag = null; const p = toPx(e);
  if (d.hit) { const h = hitAt(p); if (h && h.id === d.hit.id) h.fn(); return; }
  if (d.aim || !myTurn()) return; if (d.tap) onTap(toG(p));
});
ov.addEventListener('pointercancel', () => { drag = null; }); ov.addEventListener('contextmenu', (e) => e.preventDefault());
$('hand').addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (!b || b.disabled) return; const h = S.hand[ME].find((x) => String(x.id) === b.dataset.id); if (h) armCard(h); });
$('useBtn').addEventListener('click', () => (ui.mode === 'alk-aim' ? fireAlk() : useArmed())); $('cancel').addEventListener('click', cancelArm);
$('tk').innerHTML = KEYS.map((k) => `<option value="${k}">${AUG[k].n}</option>`).join('');
$('giveMe').addEventListener('click', () => { if (MODE === 'solo') { give(ME, $('tk').value); upd(); } }); $('giveBot').addEventListener('click', () => { if (MODE === 'solo') { give(OP, $('tk').value); upd(); } });
$('botAug').addEventListener('change', (e) => { S.botAug = e.target.checked; }); $('tOff').addEventListener('change', (e) => { S.timerOff = e.target.checked; });
$('testBtn').addEventListener('click', openTest); $('testClose').addEventListener('click', () => $('testM').classList.remove('on')); $('testM').addEventListener('click', (e) => { if (e.target.id === 'testM') $('testM').classList.remove('on'); });
$('newBtn').addEventListener('click', tryNew); $('leaveBtn').addEventListener('click', () => tryLeave());
$('againBtn').addEventListener('click', () => { if (MODE === 'solo') { newGame(); return; } meReady = !meReady; sendSt(); renderOver(); maybeStart(); });
$('viewBtn').addEventListener('click', () => $('overM').classList.remove('on')); $('leave2').addEventListener('click', () => tryLeave(true));

/* ================= multiplayer ================= */
// 방장: 참가자의 입력을 받아 검사하고 { t:'do', p, a, s }로 돌려보내요. 턴이 시작될 때마다 { t:'sync', S }로 상태를 맞춰요.
// 참가자: 'do'를 받은 순서대로 재생해요. 시간 초과도 방장이 정해요.
let link = null, roomCode = '', meReady = false, oppReady = false, oppOn = false, matchNo = 0, netStage = '';
const hostIn = [], guestIn = [];
function netPump() {
  if (!S || ui.phase !== 'game') return;
  if (MODE === 'host') { if (hostIn.length && !ui.acting) { const d = hostIn.shift(); if (!doAction(OP, d.a) && link) link.send({ t: 'no' }); } return; }
  if (MODE !== 'guest' || ui.acting || !guestIn.length) return;
  const m = guestIn.shift();
  if (m.t === 'do') { if (m.sq !== S.seq) console.warn('[omok] 순서가 어긋났어요', m.sq, S.seq); ui.pend = -1; apply(m.p, m.a, m.s); }
  else if (m.t === 'sync' && m.sq === S.seq) { if (JSON.stringify(m.S) !== JSON.stringify(S)) { console.warn('[omok] 방장 상태로 맞췄어요'); S = m.S; rebuildNZ(); heatKey = ''; upd(); } }
}
function hostSync() { if (MODE === 'host' && link && link.connected && ui.phase === 'game') link.send({ t: 'sync', S, sq: S.seq }); }
function sendSt() { if (link && link.connected) link.send({ t: 'st', n: myName, rd: meReady }); }
function readName() { const n = cleanName($('name').value) || '기사' + ((Math.random() * 90 + 10) | 0); myName = n; $('name').value = n; try { localStorage.setItem('omok.name', n); } catch (_) { /* */ } }
function showScreen(id) { for (const s of ['menu', 'lobby']) $(s).classList.toggle('on', s === id); }
function wire(l) {
  l.on('data', onData);
  l.on('close', onLost);
}
function startHost() {
  readName(); MODE = 'host'; roomCode = ''; meReady = oppReady = oppOn = false; matchNo = 0; netStage = '방을 만드는 중…'; ui.phase = 'lobby'; showScreen('lobby'); renderLobby();
  link = createLink('host', null, PEER_OPTIONS); wire(link);
  link.on('stage', (t) => { netStage = t; renderLobby(); });
  link.on('open', (code) => { roomCode = code; netStage = ''; renderLobby(); });
  link.on('peer', () => { oppOn = true; oppReady = false; sendSt(); renderLobby(); });
  link.on('error', (e) => { if (!roomCode) leaveToMenu(e); else { netStage = e; renderLobby(); } });
}
function startGuest(code) {
  readName(); MODE = 'guest'; roomCode = code; meReady = oppReady = oppOn = false; netStage = '연결하는 중…'; ui.phase = 'lobby'; showScreen('lobby'); renderLobby();
  link = createLink('guest', code, PEER_OPTIONS); wire(link);
  link.on('stage', (t) => { netStage = t; renderLobby(); });
  link.on('peer', () => { oppOn = true; netStage = ''; sendSt(); renderLobby(); });
  link.on('error', (e) => { if (!link || !link.connected) leaveToMenu(e); });
}
function onData(d) {
  if (!d || typeof d !== 'object') return;
  if (d.t === 'full') { leaveToMenu('방이 꽉 찼어요'); return; }
  if (d.t === 'st') { oppName = cleanName(d.n) || '상대'; oppReady = !!d.rd; oppOn = true; renderLobby(); if ($('overM').classList.contains('on')) renderOver(); upd(); maybeStart(); return; }
  if (d.t === 'bye') { onLost(); return; }
  if (MODE === 'host') { if (d.t === 'in' && ui.phase === 'game' && d.a && typeof d.a === 'object') hostIn.push(d); return; }
  if (d.t === 'start') { startMatch(d.S, 3 - d.hp, d.s); return; }
  if (d.t === 'do' || d.t === 'sync') { if (ui.phase === 'game') guestIn.push(d); return; }
  if (d.t === 'no') { ui.pend = -1; if (ui.pick) ui.pick.sent = false; if (S.turn === ME && S.phase === 'act' && !ui.acting && !S.over) ui.busy = false; toast('다시 해 주세요', '#ffd84a'); upd(); }
}
function maybeStart() {
  if (MODE !== 'host' || !meReady || !oppReady || !oppOn || !link || !link.connected) return;
  if (ui.phase === 'lobby' || (ui.phase === 'game' && S && S.over)) {
    matchNo++; const hp = matchNo % 2 === 1 ? 1 : 2, s = newSeed(), S0 = fresh(); // 판마다 흑백(선공)을 바꿔요
    if (QS.has('fastaug')) S0.every = [0, 1, 1]; // 테스트용: 매 수마다 증강
    link.send({ t: 'start', S: S0, hp, s }); startMatch(S0, hp, s);
  }
}
function startMatch(S0, me, s) {
  meReady = oppReady = false; hostIn.length = 0; guestIn.length = 0;
  S = S0; ME = me; OP = 3 - me; resetUi(); ui.phase = 'game'; showScreen(null);
  seed(s); toast(ME === 1 ? '흑 · 내가 먼저!' : '백 · 상대가 먼저', '#ffe2a0'); beginTurn();
}
async function onLost() {
  oppOn = false; oppReady = false; renderLobby(); renderOver();
  if (ui.phase === 'lobby' && MODE === 'host') { netStage = '상대가 나갔어요. 다른 사람을 기다리는 중…'; renderLobby(); return; }
  if (ui.phase === 'lobby') { leaveToMenu('방장이 방을 닫았어요'); return; }
  if (ui.phase !== 'game' || !S) return;
  while (ui.acting) await sleep(30);
  if (!S.over) { GEN++; ui.pick = null; document.body.classList.remove('picking'); over(ME, null, '상대가 나가서 대국이 끝났어요'); }
  else renderOver();
}
function tryLeave(force) { if (ui.phase === 'game' && S && !S.over && MODE !== 'solo' && !force && !confirmLeave()) return; leaveToMenu(); }
function confirmLeave() { return window.confirm('지금 나가면 대국이 끝나요. 나갈까요?'); }
async function leaveToMenu(msg) {
  if (link) { try { link.send({ t: 'bye' }); } catch (_) { /* */ } const l = link; link = null; setTimeout(() => l.close(), 150); }
  while (ui.acting) await sleep(30);
  MODE = 'solo'; ME = 1; OP = 2; oppName = '봇'; roomCode = ''; meReady = oppReady = oppOn = false; hostIn.length = guestIn.length = 0;
  S = fresh(); resetUi(); ui.phase = 'menu'; showScreen('menu'); $('menuErr').textContent = msg || ''; upd();
}
function renderLobby() {
  if (ui.phase !== 'lobby') return;
  $('roomCode').textContent = roomCode || '····'; $('bCopy').disabled = !roomCode || MODE !== 'host'; $('bCopy').hidden = MODE !== 'host';
  const rows = [{ n: (myName || '나') + ' (나)', st: meReady ? '준비 완료' : '준비 전', ok: meReady }, oppOn ? { n: oppName, st: oppReady ? '준비 완료' : '준비 전', ok: oppReady } : { n: MODE === 'host' ? '상대를 기다리는 중…' : '방장과 연결하는 중…', st: '', ok: false }];
  $('plist').innerHTML = rows.map((r) => `<li class="${r.ok ? 'ok' : ''}"><span>${r.n}</span><em>${r.st}</em></li>`).join('');
  $('bReady').disabled = !oppOn; $('bReady').textContent = meReady ? '준비 완료! (취소)' : '준비'; $('bReady').classList.toggle('on', meReady);
  $('lobbyMsg').textContent = netStage || (!oppOn ? (MODE === 'host' ? '방 코드나 초대 링크를 상대에게 보내 주세요' : '') : meReady && !oppReady ? '상대가 준비하길 기다리는 중…' : '둘 다 준비하면 시작해요. 첫 판은 방장이 흑(먼저)이에요');
}
$('code').addEventListener('input', () => { $('code').value = $('code').value.replace(/\D/g, '').slice(0, 4); });
$('code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('bJoin').click(); });
$('bHost').addEventListener('click', () => { $('menuErr').textContent = ''; startHost(); });
$('bJoin').addEventListener('click', () => { const c = $('code').value.trim(); if (!/^\d{4}$/.test(c)) { $('menuErr').textContent = '방 코드 4자리를 넣어 주세요'; $('code').focus(); return; } $('menuErr').textContent = ''; startGuest(c); });
$('bSolo').addEventListener('click', () => { readName(); newGame(); });
$('bReady').addEventListener('click', () => { meReady = !meReady; sendSt(); renderLobby(); maybeStart(); });
$('bLeave').addEventListener('click', () => leaveToMenu());
$('bCopy').addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}?room=${roomCode}${QS.has('local') ? '&local' : ''}`;
  try { await navigator.clipboard.writeText(url); $('bCopy').textContent = '복사했어요!'; } catch (_) { $('bCopy').textContent = url; }
  setTimeout(() => { $('bCopy').textContent = '초대 링크 복사'; }, 2500);
});
addEventListener('beforeunload', () => { if (link) { try { link.send({ t: 'bye' }); } catch (_) { /* */ } } });

/* ================= layout ================= */
// 가로 화면: 화면 전체가 도트 화면(HUD도 도트). 세로 화면: 판 부분만 크게 보이고 정보는 아래에.
function layout() {
  const land = innerWidth / innerHeight >= 1.25; ui.land = land; document.body.classList.toggle('land', land);
  const dpr = devicePixelRatio || 1, visW = land ? FW : 270;
  const availW = land ? innerWidth : Math.min(innerWidth - 20, 600), availH = land ? innerHeight : availW;
  const k = Math.max(1, Math.floor(Math.min((availW * dpr) / visW, (availH * dpr) / FH)));
  const cw = (FW * k) / dpr, chh = (FH * k) / dpr, st = $('stage');
  st.style.width = (visW * k) / dpr + 'px'; st.style.height = chh + 'px';
  for (const c of [$('view'), ov]) { c.style.width = cw + 'px'; c.style.height = chh + 'px'; c.style.left = land ? '0px' : (-105 * k) / dpr + 'px'; }
  OS = Math.min(6, k); if (ov.width !== FW * OS) { ov.width = FW * OS; ov.height = FH * OS; }
}
addEventListener('resize', layout); layout();

/* ================= boot ================= */
window.omokState = () => JSON.parse(JSON.stringify(S));
window.omokUI = () => ({ offer: myPick() ? ui.pick.offer : null, mode: ui.mode, busy: ui.busy, acting: ui.acting, pick: !!ui.pick, pickMine: myPick(), timer: TM.kind, land: ui.land, phase: ui.phase, net: MODE, me: ME, room: roomCode, seq: S && S.seq, hits: ui.hits.map((h) => [h.id, h.x, h.y, h.w, h.h]) });
window.omokBest = () => bestNormal(S.b.slice(), ME, S.noFive).i;
if (QS.has('rulestest')) window.omokRules = { five: (b, c) => !!five(b, c), bans: (b) => { const o = S.b; S.b = b; banKey = ''; const r = [...bans()]; S.b = o; banKey = ''; return r; }, load: (b) => { S.b = b.slice(); S.m = Array(NN).fill(null); banKey = ''; heatKey = ''; upd(); } };
async function boot() {
  if (!QS.has('q')) { try { const u = new URL(location.href); u.searchParams.set('q', 'auto'); history.replaceState(null, '', u); } catch (_) { /* keep the url */ } }
  try { $('name').value = localStorage.getItem('omok.name') || ''; } catch (_) { /* */ }
  const qr = QS.get('room'); if (qr && /^\d{4}$/.test(qr)) $('code').value = qr;
  S = fresh(); upd();
  try { await Promise.race([Promise.all([document.fonts.load(FONT[11]), document.fonts.load(FONT[9])]), sleep(2500)]); } catch (_) { /* fonts optional */ }
  requestAnimationFrame(frame);
  if (QS.has('solo')) { readName(); newGame(); } else showScreen('menu');
  if (!QS.has('noengine')) try {
    app = await createApp({ canvas: $('view'), width: FW, height: FH, seed: 7, scenes: { v2: sceneV2() }, initial: 'v2', input: { preset: 'menu' } });
    app.start();
  } catch (err) { console.error(err); $('load').textContent = '이 기기에서 장면을 그리지 못했어요 (WebGL2 필요). 게임은 그대로 할 수 있어요.'; setTimeout(() => $('load').classList.add('off'), 2500); return; }
  $('load').classList.add('off');
}
boot();
