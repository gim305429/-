import * as THREE from '../lib/three.module.min.js';
import { GLTFLoader } from '../lib/addons/loaders/GLTFLoader.js';
import { clone as skClone } from '../lib/addons/utils/SkeletonUtils.js';
import { createLink } from './net.js';
import { PEER_OPTIONS } from './config.js';
import { sfx, audioInit } from './audio.js';
import { GRADES, GRADE_COLOR, A_RANK, S_RANK, MAX_ARMY, rollGrade, goldenRoll, typeName, abilityText, encodeRoster, decodeRoster, BattleSim, BattleView, DT as BDT, INTRO as BINTRO, LIMIT as BLIMIT } from './battle.js';

/* =========================================================
   규칙 상수
   ========================================================= */
const N = 8;            // 원판 위 틀 개수
const DONE = 5;         // 한 면이 익는 시간(초)
const GOOD = 8;         // 이 시간까지면 "황금" (딱 알맞음)
const BURN = 12;        // 이 시간을 넘기면 탐
const DUR = 180;        // 한 판 3분
const PRICE = 1000;     // 붕어빵 1개 가격
const SLOTS = 4;        // 손님이 설 수 있는 자리
const EDGE = 10;        // 손님이 들어오고 나가는 길 끝
const WALK = 2.1;       // 손님 걷는 속도
const STREET_Z = -3.0;  // 손님이 서는 길 가운데
const OPP_Z = -6.0;     // 상대 가게 위치
const TAU = Math.PI * 2, RING = 0.84, MS = 0.36;
const HOST_SPACING = 1.27;
const MODEL_FILES = ['knight', 'barbarian', 'mage', 'rogue', 'rogue_hooded', 'robot'];
const ANIM = {
  kay: { walk: 'Walking_A', idle: 'Unarmed_Idle', happy: 'Cheer', angry: 'Hit_A' },
  robot: { walk: 'Walking', idle: 'Idle', happy: 'ThumbsUp', angry: 'No', wave: 'Wave' }
};

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mod = (a, n) => ((a % n) + n) % n;
const won = n => n.toLocaleString('ko-KR') + '원';
const rnd = (a, b) => a + Math.random() * (b - a);
const cleanName = s => String(s ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 10) || '손님';

/* =========================================================
   렌더러 · 장면 · 카메라
   ========================================================= */
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0f24);
scene.fog = new THREE.Fog(0x0a0f24, 11, 32);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 90);
scene.add(new THREE.HemisphereLight(0x8fa4ff, 0x2a1c10, 0.6));
const moon = new THREE.DirectionalLight(0xaabbff, 0.4); moon.position.set(-5, 10, 4); scene.add(moon);

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const radial = (inner, outer) => canvasTex(64, 64, (x) => {
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, inner); g.addColorStop(1, outer);
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
});
const puffTex = radial('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
const blobTex = radial('rgba(0,0,0,.55)', 'rgba(0,0,0,0)');
const stripeTex = (c1) => canvasTex(256, 64, (x, w, h) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#f6ead6' : c1; x.fillRect(i * 32, 0, 32, h); } });

/* ---------- 재질 ---------- */
const MAT = {
  iron: new THREE.MeshStandardMaterial({ color: 0x3b3734, metalness: 0.65, roughness: 0.5 }),
  ironDark: new THREE.MeshStandardMaterial({ color: 0x1b1918, metalness: 0.3, roughness: 0.8 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x8d9097, metalness: 0.8, roughness: 0.35 }),
  steelDark: new THREE.MeshStandardMaterial({ color: 0x3c3e44, metalness: 0.7, roughness: 0.45 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x7a4a2a, roughness: 0.85 }),
  woodLight: new THREE.MeshStandardMaterial({ color: 0xa8754a, roughness: 0.7 }),
  knob: new THREE.MeshStandardMaterial({ color: 0x5a3018, roughness: 0.6 }),
  pat: new THREE.MeshStandardMaterial({ color: 0x5a1d1a, roughness: 0.6 }),
  cho: new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.5 }),
  flame: new THREE.MeshBasicMaterial({ color: 0x5aa8ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
  bulb: new THREE.MeshBasicMaterial({ color: 0xffd9a0 }),
  frame: new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.7, depthWrite: false }),
  glass: new THREE.MeshStandardMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.1, depthWrite: false }),
  bun: new THREE.MeshStandardMaterial({ color: 0xd99a42, roughness: 0.7 })
};

/* ---------- 익은 정도 → 색 ---------- */
const STOPS = [[0, 0xf4e4b5], [DONE, 0xe4a84c], [GOOD, 0xba6e2a], [BURN, 0x502b12], [BURN + 4, 0x18110e]].map(([v, c]) => [v, new THREE.Color(c)]);
const _c = new THREE.Color();
function dcol(v, out = _c) {
  for (let i = 1; i < STOPS.length; i++) if (v <= STOPS[i][0]) {
    const [a, ca] = STOPS[i - 1], [b, cb] = STOPS[i];
    return out.copy(ca).lerp(cb, (v - a) / (b - a));
  }
  return out.copy(STOPS[STOPS.length - 1][1]);
}
const dcss = v => '#' + dcol(v).getHexString();

/* ---------- 붕어빵 모양 ---------- */
function fishShape(l) {
  const s = new THREE.Shape(), rx = l * 0.36, ry = l * 0.23, cx = -l * 0.1;
  for (let k = 0; k <= 28; k++) {
    const a = 0.6 + k / 28 * (TAU - 1.2), x = cx + rx * Math.cos(a), y = ry * Math.sin(a);
    k ? s.lineTo(x, y) : s.moveTo(x, y);
  }
  s.lineTo(l * 0.47, -l * 0.21);
  s.quadraticCurveTo(l * 0.38, 0, l * 0.47, l * 0.21);
  s.closePath();
  return s;
}
const FISH_L = MS * 0.8;
const fishFlat = new THREE.ShapeGeometry(fishShape(FISH_L), 10); fishFlat.rotateX(-Math.PI / 2);
const fishThick = new THREE.ExtrudeGeometry(fishShape(FISH_L), { depth: 0.016, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 10 });
fishThick.rotateX(-Math.PI / 2);
const G = {
  base: new THREE.BoxGeometry(MS, 0.06, MS),
  lid: new THREE.BoxGeometry(MS, 0.044, MS),
  handle: new THREE.CylinderGeometry(0.013, 0.013, 0.16, 8),
  knob: new THREE.CylinderGeometry(0.024, 0.024, 0.09, 10),
  blob: new THREE.SphereGeometry(1, 14, 10),
  flame: new THREE.ConeGeometry(0.03, 0.1, 8),
  bulb: new THREE.SphereGeometry(0.035, 8, 6)
};

/* =========================================================
   붕어빵 기계 (회전 원판 + 무쇠 틀 8개)
   ========================================================= */
function makeMold() {
  const root = new THREE.Group(), flip = new THREE.Group(); root.add(flip);
  const base = new THREE.Mesh(G.base, MAT.iron); base.position.y = 0.03; flip.add(base);
  const cav = new THREE.Mesh(fishFlat, MAT.ironDark); cav.position.y = 0.0605; flip.add(cav);
  const bot = new THREE.Mesh(fishThick, new THREE.MeshStandardMaterial({ color: 0xf4e4b5, roughness: 0.8 }));
  bot.position.y = 0.058; bot.scale.set(0.93, 0.7, 0.93); flip.add(bot);
  const fill = new THREE.Mesh(G.blob, MAT.pat); fill.scale.set(0.065, 0.016, 0.04); fill.position.set(-FISH_L * 0.08, 0.078, 0); flip.add(fill);
  const top = new THREE.Mesh(fishThick, new THREE.MeshStandardMaterial({ color: 0xf6e8c0, roughness: 0.7 }));
  top.position.y = 0.076; top.scale.set(0.93, 0.7, 0.93); flip.add(top);
  const hinge = new THREE.Group(); hinge.position.set(0, 0.062, -MS / 2); flip.add(hinge);
  const lid = new THREE.Mesh(G.lid, MAT.iron); lid.position.set(0, 0.022, MS / 2); hinge.add(lid);
  const emb = new THREE.Mesh(fishThick, new THREE.MeshStandardMaterial({ color: 0x4a4541, metalness: 0.5, roughness: 0.5 }));
  emb.position.set(0, 0.044, MS / 2); emb.scale.set(0.9, 0.55, 0.9); hinge.add(emb);
  const handle = new THREE.Mesh(G.handle, MAT.steel); handle.rotation.x = Math.PI / 2; handle.position.set(0, 0.022, MS + 0.07); hinge.add(handle);
  const knob = new THREE.Mesh(G.knob, MAT.knob); knob.rotation.x = Math.PI / 2; knob.position.set(0, 0.022, MS + 0.17); hinge.add(knob);
  return { root, flip, base, cav, bot, fill, top, hinge, lid, emb, handle, knob, lidA: 0, flipT: -1, pulse: 0 };
}

function buildMachine() {
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.26, 0.14, 44), MAT.steelDark); base.position.y = 0.07; group.add(base);
  const well = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.02, 32), new THREE.MeshBasicMaterial({ color: 0x0a0806 })); well.position.y = 0.15; group.add(well);
  const flames = [], flameM = MAT.flame.clone();
  for (let k = 0; k < 14; k++) {
    const a = k / 14 * TAU, f = new THREE.Mesh(G.flame, flameM);
    f.position.set(Math.sin(a) * 0.32, 0.2, Math.cos(a) * 0.32); group.add(f); flames.push(f);
  }
  const glow = new THREE.PointLight(0x5aa0ff, 1.4, 2.2, 1.5); glow.position.y = 0.35; group.add(glow);
  const turn = new THREE.Group(); turn.position.y = 0.15; group.add(turn);
  const plate = new THREE.Mesh(new THREE.RingGeometry(0.5, 1.15, 48), MAT.steelDark); plate.rotation.x = -Math.PI / 2; turn.add(plate);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.05, 48, 1, true), MAT.steel); rim.position.y = -0.02; turn.add(rim);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.3, 16), MAT.steel); hub.position.y = 0.1; turn.add(hub);
  const molds = [];
  for (let i = 0; i < N; i++) {
    const v = makeMold(), a = i / N * TAU;
    v.root.position.set(Math.sin(a) * RING, 0.004, Math.cos(a) * RING); v.root.rotation.y = a;
    turn.add(v.root); molds.push(v);
  }
  const frame = new THREE.Mesh(new THREE.PlaneGeometry(MS + 0.11, MS + 0.11), MAT.frame);
  frame.rotation.x = -Math.PI / 2; frame.position.set(0, 0.152, RING); group.add(frame);
  // 꽁꽁 얼리기에 맞으면 씌워지는 얼음 덮개
  const ice = new THREE.Mesh(new THREE.CylinderGeometry(1.34, 1.34, 0.46, 36), new THREE.MeshStandardMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.5, roughness: 0.1, metalness: 0.1, emissive: 0x2a6a8a, emissiveIntensity: 0.5, depthWrite: false }));
  ice.position.y = 0.38; ice.visible = false; group.add(ice);
  return { group, turn, molds, flames, flameM, glow, frame, ice, rot: 0 };
}

/* =========================================================
   거리 · 가게
   ========================================================= */
function buildStall(color, mine) {
  const g = new THREE.Group();
  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.0, 1.3), MAT.wood); counter.position.y = 0.5; g.add(counter);
  const skirt = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.55), new THREE.MeshStandardMaterial({ map: stripeTex(color), roughness: 0.9 }));
  skirt.position.set(0, 0.62, -0.66); skirt.rotation.y = Math.PI; g.add(skirt);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(3.72, 0.06, 1.42), MAT.woodLight); slab.position.y = 1.03; g.add(slab);
  const machine = buildMachine(); machine.group.position.set(0, 1.06, 0.05); g.add(machine.group);

  // 보온통(유리 진열장) - 다 구운 붕어빵이 쌓여요
  const warmer = new THREE.Group(); warmer.position.set(-1.45, 1.06, 0.1); g.add(warmer);
  const wb = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.5), MAT.steel); wb.position.y = 0.03; warmer.add(wb);
  const wg = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 0.5), MAT.glass); wg.position.y = 0.23; warmer.add(wg);
  const buns = [];
  for (let k = 0; k < 12; k++) {
    const b = new THREE.Mesh(fishThick, MAT.bun);
    b.position.set(-0.2 + (k % 3) * 0.2, 0.065 + Math.floor(k / 6) * 0.045, -0.12 + (Math.floor(k / 3) % 2) * 0.22);
    b.rotation.y = (k % 2 ? 0.25 : -0.2); b.scale.setScalar(0.62); b.visible = false; warmer.add(b); buns.push(b);
  }
  // 반죽 주전자 · 소스 통 (장식)
  const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.26, 18), MAT.steel); kettle.position.set(1.35, 1.19, 0.25); g.add(kettle);
  const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 12), MAT.cho); b1.position.set(1.55, 1.18, -0.05); g.add(b1);
  const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 12), MAT.pat); b2.position.set(1.38, 1.18, -0.12); g.add(b2);
  const bags = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.26), new THREE.MeshStandardMaterial({ color: 0xd9b37a, roughness: 0.95 })); bags.position.set(1.6, 1.11, 0.35); g.add(bags);

  // 기둥 · 천막 · 전구
  const poleG = new THREE.CylinderGeometry(0.035, 0.035, 2.7, 8);
  for (const x of [-1.8, 1.8]) for (const z of mine ? [-0.62] : [-0.62, 0.62]) {
    const p = new THREE.Mesh(poleG, MAT.steelDark); p.position.set(x, 1.35, z); g.add(p);
  }
  const bulbs = [];
  if (!mine) {
    const roofTex = stripeTex(color); roofTex.wrapS = THREE.RepeatWrapping; roofTex.repeat.set(2, 1);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.05, 1.95), new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.9 }));
    roof.position.set(0, 2.72, 0); roof.rotation.x = -0.12; g.add(roof);
    const val = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.28, 0.03), new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.9 }));
    val.position.set(0, 2.68, -0.98); g.add(val);
  }
  const wire = mine ? 2.62 : 2.5;
  for (let k = 0; k < 13; k++) {
    const b = new THREE.Mesh(G.bulb, MAT.bulb); b.position.set(-1.8 + k * 0.3, wire - Math.sin(k / 12 * Math.PI) * 0.12, -0.64); g.add(b); bulbs.push(b);
  }
  const lamp = new THREE.PointLight(0xffb36b, mine ? 9 : 7, 7, 1.6); lamp.position.set(0, 2.3, mine ? 0.3 : -0.2); g.add(lamp);

  let sign = null;
  if (!mine) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    sign = { c, tex, key: '' };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.45), new THREE.MeshBasicMaterial({ map: tex }));
    m.position.set(0, 2.66, -1.01); m.rotation.y = Math.PI; g.add(m);
  }
  return { g, machine, buns, sign, lamp };
}

function drawSign(sign, name, value) {
  const key = name + '|' + value; if (sign.key === key) return; sign.key = key;
  const x = sign.c.getContext('2d');
  x.fillStyle = '#1b2a55'; x.fillRect(0, 0, 512, 128);
  x.strokeStyle = '#ffd27a'; x.lineWidth = 6; x.strokeRect(5, 5, 502, 118);
  x.fillStyle = '#ffd27a'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '46px Jua, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  x.fillText(`${name}네 붕어빵`, 256, 46, 480);
  x.fillStyle = '#fff'; x.font = '34px Jua, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  x.fillText(value, 256, 96, 480);
  sign.tex.needsUpdate = true;
}

function buildWorld() {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ color: 0x1c1f28, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  const walkM = new THREE.MeshStandardMaterial({ color: 0x3a3d47, roughness: 0.9 });
  for (const z of [0.4, OPP_Z - 0.4]) { const s = new THREE.Mesh(new THREE.BoxGeometry(40, 0.1, 2.6), walkM); s.position.set(0, 0.05, z); scene.add(s); }
  const lineM = new THREE.MeshBasicMaterial({ color: 0x5a5a48 });
  for (let x = -18; x < 18; x += 2.2) { const l = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.08), lineM); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.005, STREET_Z + 0.95); scene.add(l); }

  // 뒤쪽 건물들 (불 켜진 창문)
  const winTex = () => canvasTex(128, 256, (x, w, h) => {
    x.fillStyle = '#121830'; x.fillRect(0, 0, w, h);
    for (let yy = 12; yy < h - 10; yy += 26) for (let xx = 10; xx < w - 10; xx += 28) {
      x.fillStyle = Math.random() < 0.45 ? `hsl(${35 + Math.random() * 15},90%,${55 + Math.random() * 20}%)` : '#1d2444';
      x.fillRect(xx, yy, 16, 14);
    }
  });
  for (let k = -4; k <= 4; k++) {
    const h = rnd(5, 11), w = rnd(3.4, 4.6);
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 3), new THREE.MeshStandardMaterial({ map: winTex(), emissive: 0xffffff, emissiveIntensity: 0.55, emissiveMap: null, roughness: 1 }));
    b.material.emissiveMap = b.material.map;
    b.position.set(k * 4.8 + rnd(-0.4, 0.4), h / 2, OPP_Z - 6.5 - rnd(0, 2)); scene.add(b);
  }
  // 가로등
  for (const x of [-4.2, 4.2]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.2, 8), MAT.steelDark); p.position.set(x, 2.1, STREET_Z - 1.35); scene.add(p);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), MAT.bulb); head.position.set(x, 4.2, STREET_Z - 1.35); scene.add(head);
    const l = new THREE.PointLight(0xffc27a, 10, 9, 1.7); l.position.set(x, 4.0, STREET_Z - 1.1); scene.add(l);
  }
  // 눈
  const n = 900, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = rnd(-14, 14); pos[i * 3 + 1] = rnd(0, 9); pos[i * 3 + 2] = rnd(-16, 5); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const snow = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.05, transparent: true, opacity: 0.85, depthWrite: false }));
  scene.add(snow);
  return snow;
}

const snow = buildWorld();
const myStall = buildStall('#c4432b', true); scene.add(myStall.g);
const oppStall = buildStall('#2f63c4', false); oppStall.g.position.z = OPP_Z; oppStall.g.rotation.y = Math.PI; scene.add(oppStall.g);
oppStall.machine.glow.visible = false; // 모바일 성능: 먼 쪽 불빛은 생략
const pickMolds = [];
myStall.machine.molds.forEach((v, i) => { for (const o of [v.base, v.lid, v.emb, v.handle, v.knob]) { o.userData.mi = i; pickMolds.push(o); } });

/* ---------- 김 · 연기 ---------- */
const puffs = [];
for (let i = 0; i < 90; i++) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 }));
  s.visible = false; scene.add(s); puffs.push({ s, life: 0, max: 1, v: new THREE.Vector3(), kind: 'steam' });
}
function puff(pos, kind) {
  const p = puffs.find(p => p.life <= 0); if (!p) return;
  p.s.position.copy(pos).add(new THREE.Vector3(rnd(-0.08, 0.08), 0.08, rnd(-0.08, 0.08)));
  p.life = p.max = kind === 'smoke' ? 1.7 : 1.1; p.kind = kind;
  p.v.set(rnd(-0.06, 0.06), rnd(0.3, 0.5), rnd(-0.06, 0.06));
  p.s.material.color.setHex(kind === 'smoke' ? 0x2a2522 : 0xffffff);
  p.s.scale.setScalar(0.1); p.s.visible = true;
}

/* =========================================================
   손님 3D 캐릭터
   ========================================================= */
const models = [];
let modelsReady = false;
async function loadModels() {
  const loader = new GLTFLoader(); let done = 0;
  await Promise.all(MODEL_FILES.map(async (f, i) => {
    try {
      const g = await loader.loadAsync(`models/${f}.glb`);
      g.scene.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
      g.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(g.scene, true), hgt = (box.max.y - box.min.y) || 1;
      const kind = f === 'robot' ? 'robot' : 'kay';
      models[i] = { scene: g.scene, anims: g.animations, kind, scale: (kind === 'robot' ? 1.3 : 1.45) / hgt };
    } catch (e) { console.warn('모델을 못 불러왔어요:', f, e); models[i] = null; }
    done++; $('load').textContent = `캐릭터 불러오는 중… ${done}/${MODEL_FILES.length}`;
  }));
  modelsReady = true;
  $('load').textContent = models.some(Boolean) ? '' : '캐릭터를 못 불러와서 간단한 모양으로 보여줘요';
  setupVendor();
}
const pickModel = i => models[i] || models.find(Boolean) || null;

function makeActor(model) {
  const M = pickModel(model);
  if (!M) {
    const o = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.8, 4, 10), new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(Math.random(), 0.5, 0.55) }));
    body.position.y = 0.7; o.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), new THREE.MeshStandardMaterial({ color: 0xf3cfa8 })); head.position.y = 1.45; o.add(head);
    return { obj: o, mixer: null, acts: {}, kind: 'none' };
  }
  const obj = skClone(M.scene); obj.scale.setScalar(M.scale);
  const mixer = new THREE.AnimationMixer(obj), acts = {};
  for (const [k, name] of Object.entries(ANIM[M.kind])) {
    const clip = THREE.AnimationClip.findByName(M.anims, name);
    if (!clip) continue;
    const a = mixer.clipAction(clip);
    if (k === 'happy' || k === 'angry' || k === 'wave') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    acts[k] = a;
  }
  return { obj, mixer, acts, kind: M.kind };
}
function playAct(actor, k, fade = 0.25) {
  const a = actor.acts[k]; if (!a || actor.cur === a) return;
  a.reset().setEffectiveWeight(1).fadeIn(fade).play();
  if (actor.cur) actor.cur.fadeOut(fade);
  actor.cur = a;
}

let spacing = HOST_SPACING;
const mir = () => (role === 'guest' ? -1 : 1);
const slotX = s => (s - (SLOTS - 1) / 2) * spacing * mir();
const pickCusts = [];
const fishSvg = fill => `<svg viewBox="0 0 40 26"><use href="#fish"/><circle cx="17" cy="13.5" r="3.6" fill="${fill === 'pat' ? '#5a1d1a' : '#ffd23f'}"/></svg>`;

class CustVis {
  constructor(d) {
    this.id = d.id; this.d = d;
    this.root = new THREE.Group(); scene.add(this.root);
    this.actor = makeActor(d.model); this.root.add(this.actor.obj);
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.012; this.root.add(blob);
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.6, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    hit.position.y = 0.8; hit.userData.cid = d.id; this.root.add(hit); this.hit = hit; pickCusts.push(hit);
    this.x = d.side * EDGE * mir(); this.mode = 'in'; this.face = 0;
    if (d.st !== 'walk') { this.x = slotX(d.slot); this.mode = d.st === 'wait' ? 'wait' : 'out'; }
    this.root.position.set(this.x, 0, STREET_Z);
    this.root.rotation.y = this.mode === 'in' ? Math.sign(slotX(d.slot) - this.x) * Math.PI / 2 : 0;
    playAct(this.actor, this.mode === 'wait' ? 'idle' : 'walk', 0);
    if (this.mode === 'out') this.outDir = this.x >= 0 ? 1 : -1;
    // 주문 말풍선
    const b = document.createElement('div'); b.className = 'bub';
    const items = []; for (let k = 0; k < d.o.pat; k++) items.push('pat'); for (let k = 0; k < d.o.cho; k++) items.push('cho');
    const kind = d.kind | 0;
    if (kind) b.classList.add(kind === 1 ? 'vip' : 'hurry');
    b.innerHTML = (kind ? `<div class="kind">${kind === 1 ? 'VIP' : '급해요!'}</div>` : '') +
      `<div class="ord${items.length < 3 ? ' one' : ''}">${items.map(fishSvg).join('')}</div><div class="pat"><i></i></div><div class="tag">탭해서 판매</div>`;
    if (kind === 1) {   // VIP 손님 머리 위 왕관
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.13, 8, 1, true), new THREE.MeshStandardMaterial({ color: 0xffc531, metalness: 0.8, roughness: 0.3, emissive: 0x553300, side: THREE.DoubleSide }));
      crown.position.y = 1.52; this.root.add(crown);
    }
    b.addEventListener('pointerdown', e => { e.stopPropagation(); audioInit(); sellLocal(this.id); });
    $('labels').appendChild(b); this.bub = b; this.bar = b.querySelector('.pat i');
  }
  react(kind) {
    this.mode = 'react'; this.timer = kind === 'happy' ? 1.7 : 1.5;
    playAct(this.actor, kind, 0.15);
    this.bub.classList.add('done'); this.bub.style.opacity = '0';
    const em = document.createElement('div'); em.className = 'emote'; em.textContent = kind === 'happy' ? '♥ 고마워요!' : '흥!';
    if (kind === 'happy') em.style.color = '#ff8fb1';
    $('labels').appendChild(em); this.emote = em;
  }
  startOut() {
    this.mode = 'out'; this.outDir = this.x >= 0 ? 1 : -1; playAct(this.actor, 'walk');
    this.bub.style.opacity = '0'; this.bub.classList.add('done');
    if (this.emote) { this.emote.remove(); this.emote = null; }
  }
  update(dt, d) {
    if (d) this.d = d;
    const st = d ? d.st : 'bye';
    if (this.mode === 'in' || this.mode === 'wait') {
      if (st === 'srv') this.react('happy');
      else if (st === 'gone') this.react('angry');
      else if (st === 'bye') this.startOut();
    }
    if (this.mode === 'in') {
      const tx = slotX(this.d.slot), dx = tx - this.x;
      const W = WALK * custMul(), sp = st === 'wait' ? Math.max(W, Math.abs(dx) / 0.35) : W;
      if (Math.abs(dx) <= sp * dt) { this.x = tx; this.mode = 'wait'; playAct(this.actor, 'idle'); }
      else { this.x += Math.sign(dx) * sp * dt; this.face = Math.sign(dx) * Math.PI / 2; }
    } else if (this.mode === 'wait') {
      this.x += (slotX(this.d.slot) - this.x) * Math.min(1, dt * 6); this.face = 0;
    } else if (this.mode === 'react') {
      this.face = 0; this.timer -= dt; if (this.timer <= 0) this.startOut();
    } else if (this.mode === 'out') {
      this.x += this.outDir * WALK * custMul() * 1.15 * dt; this.face = this.outDir * Math.PI / 2;
      if (Math.abs(this.x) > EDGE + 0.5) this.dead = true;
    }
    this.root.position.x = this.x;
    let da = this.face - this.root.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da));
    this.root.rotation.y += da * Math.min(1, dt * 10);
    if (this.actor.mixer) this.actor.mixer.update(dt);
  }
  dispose() {
    scene.remove(this.root); const i = pickCusts.indexOf(this.hit); if (i >= 0) pickCusts.splice(i, 1);
    this.bub.remove(); if (this.emote) this.emote.remove();
  }
}
const custVis = new Map();

/* ---------- 상대 가게 주인 (로봇) ---------- */
let vendor = null;
function setupVendor() {
  vendor = makeActor(5);
  vendor.obj.position.set(0, 0.55, 0.95); vendor.obj.rotation.y = Math.PI;
  if (vendor.kind === 'robot') vendor.obj.scale.multiplyScalar(1.1);
  const step = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.55, 0.8), MAT.wood); step.position.set(0, 0.275, 0.95); oppStall.g.add(step);
  oppStall.g.add(vendor.obj); playAct(vendor, 'idle', 0);
  if (vendor.mixer) vendor.mixer.addEventListener('finished', () => playAct(vendor, 'idle'));
}
function vendorCheer() { if (vendor) { vendor.cur = null; playAct(vendor, 'happy', 0.15); } }

/* =========================================================
   게임 상태
   ========================================================= */
let role = null;       // 'host' | 'guest' | 'solo'
let link = null;
let phase = 'menu';    // menu | lobby | count | play | end
let tl = DUR, cd = 0, spawnT = 0, nextId = 1, oppLeft = false, roomCode = '';
let custs = [];        // 손님 목록 (방장이 결정, 참가자는 받은 것을 그대로 씀)
let bot = null;

// 게임 설정 (방장이 정하고, 참가자는 받아서 그대로 써요)
const cfg = { battle: false, fastCust: false, fastCook: false, shake: true };   // shake: 진동(화면 흔들림)
const custMul = () => (cfg.fastCust && !cfg.battle ? 2 : 1);   // 손님 2배속
const cookMul = () => (cfg.fastCook ? 2 : 1);                   // 굽기 2배속
let battle = null, battleInit = null, battleAcc = 0, battleEndT = 0, bres = null, pendingBt = null;
const myTeam = () => (role === 'guest' ? 1 : 0);
const FILL = { pat: ['팥', '기사 파우더'], cho: ['슈크림', '마법 파우더'] };
const fillName = k => FILL[k][cfg.battle ? 1 : 0];

// 방해 아이템 (장사 대결): 붕어빵을 ITEM_EVERY개 팔 때마다 하나
const ITEM_EVERY = 5;
// w: 나올 확률 가중치 (클수록 자주) · self: 나한테 쓰는 아이템
const ITEMS = {
  freeze: { name: '꽁꽁 얼리기', w: 12, dur: 3.5, hit: '3.5초 동안 아무것도 못 해요' },
  fire: { name: '불 폭주', w: 12, dur: 6, hit: '6초 동안 2.5배 빨리 익어요 · 타기 전에 꺼내요!' },
  smoke: { name: '연막탄', w: 12, dur: 5, hit: '5초 동안 앞이 안 보여요' },
  spin: { name: '빙글빙글', w: 12, dur: 3, hit: '3초 동안 원판이 멋대로 돌아가요' },
  spill: { name: '반죽 엎기', w: 10, dur: 0, hit: '' },
  flipscr: { name: '화면 뒤집기', w: 10, dur: 3.5, hit: '3.5초 동안 화면이 거꾸로!' },
  discount: { name: '할인 전단지', w: 10, dur: 6, hit: '6초 동안 붕어빵이 반값에 팔려요' },
  autoflip: { name: '자동 뒤집개', w: 12, dur: 10, self: true, msg: '10초 동안 아랫면이 익으면 알아서 뒤집어요' },
  mirror: { name: '반사 거울', w: 6, dur: 0, self: true, msg: '다음 방해 아이템 하나를 상대에게 되돌려요' }
};
const ITEM_KEYS = Object.keys(ITEMS);
const pickItem = () => { let x = Math.random() * ITEM_KEYS.reduce((a, k) => a + ITEMS[k].w, 0); for (const k of ITEM_KEYS) { x -= ITEMS[k].w; if (x < 0) return k; } return ITEM_KEYS[0]; };
const oppEff = { freeze: 0, fire: 0, smoke: 0, spin: 0 };   // 내가 상대에게 건 효과 (상대 가게 연출용)
const OVERLAY_FX = ['freeze', 'fire', 'smoke'];
let rushShown = false;

const newMold = () => ({ st: 'closed', layers: 0, fill: null, a: 0, b: 0, down: 0, burnS: 0 });
const newPlayer = () => ({ molds: Array.from({ length: N }, newMold), rot: 0, target: 0, drag: false, inv: { pat: 0, cho: 0 }, buns: [], money: 0, sold: 0, gold: 0, burnt: 0, pending: null,
  fx: { freeze: 0, fire: 0, smoke: 0, spin: 0, flipscr: 0, discount: 0, autoflip: 0 }, mirror: false, spinT: 0, spinDir: 1, gauge: 0, item: null });
const me = Object.assign({ name: '', ready: false }, newPlayer());
const opp = { name: '상대', ready: false, on: false, money: 0, sold: 0, gold: 0, burnt: 0, rot: 0, ml: 'cccccccc', bn: 0, bg: -1, ro: '', mirror: false };
const resetMe = () => Object.assign(me, newPlayer());
const front = () => mod(Math.round(me.target), N);
const sides = m => ({ up: m.down ? m.a : m.b, dn: m.down ? m.b : m.a });
const isAuth = () => role === 'host' || role === 'solo';

function moldCode(p) {
  return p.molds.map(m => m.st === 'closed' ? 'c' : m.st === 'open' ? (m.layers ? String(m.layers) : 'o') : (Math.max(m.a, m.b) >= BURN ? 'x' : 'k')).join('');
}
const bestGrade = p => p.buns.reduce((m, b) => Math.max(m, b.g), -1);
const summary = p => ({ m: p.money, s: p.sold, g: p.gold, b: p.burnt, r: Math.round(p.rot * 100) / 100, ml: moldCode(p),
  bn: p.buns.length, bg: bestGrade(p), ro: role === 'guest' ? encodeRoster(p.buns) : undefined, mr: p.mirror ? 1 : 0 });
function applySummary(o, s) {
  if (!s) return;
  if (typeof s.m === 'number') o.money = s.m;
  if (typeof s.s === 'number') o.sold = s.s;
  if (typeof s.g === 'number') o.gold = s.g;
  if (typeof s.b === 'number') o.burnt = s.b;
  if (typeof s.r === 'number') o.rot = s.r;
  if (typeof s.ml === 'string' && s.ml.length === N) o.ml = s.ml;
  if (typeof s.bn === 'number') o.bn = Math.max(0, s.bn | 0);
  if (typeof s.bg === 'number') o.bg = clamp(s.bg | 0, -1, GRADES.length - 1);
  if (typeof s.ro === 'string' && s.ro.length <= MAX_ARMY * 2) o.ro = s.ro;
  o.mirror = s.mr === 1;
}

/* ---------- 내 붕어빵 틀 조작 ---------- */
function say(text, kind = '') {
  const t = $('toast'); const d = document.createElement('div'); d.textContent = text; if (kind) d.className = kind;
  t.appendChild(d); while (t.children.length > 2) t.firstChild.remove();
  setTimeout(() => d.remove(), 1800);
}
function rotateTo(i) { const d = mod(i - Math.round(me.target) + N / 2, N) - N / 2; me.target = Math.round(me.target) + d; sfx.tick(); }
function rotStep(dir) { me.target = Math.round(me.target) + dir; sfx.tick(); }

function act(k) {
  if (phase !== 'play') return;
  if (me.fx.freeze > 0) { say('꽁꽁 얼었어요! 잠깐만요', 'warn'); sfx.err(); return; }
  if (k === 'item') return useItem();
  if (k === 'L') return rotStep(1);
  if (k === 'R') return rotStep(-1);
  if (k === 'serve') {
    const c = custs.filter(c => c.st === 'wait').sort((a, b) => slotX(a.slot) - slotX(b.slot)).find(c => canServe(me.inv, c));
    if (cfg.battle) return;
    if (c) sellLocal(c.id); else { say('주문을 맞출 붕어빵이 부족해요', 'warn'); sfx.err(); }
    return;
  }
  const fi = front(), m = me.molds[fi], v = myStall.machine.molds[fi];
  const warn = t => { say(t, 'warn'); sfx.err(); };
  if (k === 'pole') {
    if (m.st === 'closed') { m.st = 'open'; sfx.clank(); }
    else if (m.st === 'open') {
      if (m.layers === 0) { m.st = 'closed'; sfx.clank(); }
      else if (m.layers === 3) { m.st = 'cook'; m.down = 0; sfx.close(); }
      else warn('반죽 → 속 → 반죽 순서로 채워요');
    } else { m.down ^= 1; v.flipT = 0; sfx.flip(); }
  } else if (k === 'batter') {
    if (m.st !== 'open') warn(m.st === 'cook' ? '지금 굽는 중이에요' : '장대로 먼저 열어요');
    else if (m.layers === 0 || m.layers === 2) { m.layers++; v.pulse = 1; sfx.pour(); }
    else if (m.layers === 1) warn(`이제 ${fillName('pat')}나 ${fillName('cho')}를 넣어요`);
    else warn('꽉 찼어요! 장대로 닫아요');
  } else if (k === 'cho' || k === 'pat') {
    if (m.st !== 'open') warn(m.st === 'cook' ? '지금 굽는 중이에요' : '장대로 먼저 열어요');
    else if (m.layers === 1) { m.layers = 2; m.fill = k; v.pulse = 1; sfx.pour(); }
    else if (m.layers === 0) warn('반죽을 먼저 부어요');
    else warn(cfg.battle ? '파우더는 이미 들어갔어요' : '속은 이미 들어갔어요');
  } else if (k === 'bag') {
    if (m.st !== 'cook') return warn('꺼낼 붕어빵이 없어요');
    const mx = Math.max(m.a, m.b), mn = Math.min(m.a, m.b);
    const wp = new THREE.Vector3(); v.base.getWorldPosition(wp);
    if (mx >= BURN) {
      me.burnt++; say('새까맣게 탔어요… 버렸어요', 'bad'); sfx.burn();
      for (let i = 0; i < 8; i++) puff(wp, 'smoke');
    } else if (mn < DONE) {
      return warn(sides(m).up < DONE ? '윗면이 덜 익었어요 · 장대로 뒤집기' : '아랫면이 덜 익었어요');
    } else if (cfg.battle) {
      // 붕어빵 대전: 등급 뽑기 (황금으로 구우면 25% 확률로 한 등급 업)
      const t = m.fill === 'pat' ? 'k' : 'm', golden = mx <= GOOD;
      const g = golden ? goldenRoll() : rollGrade();
      me.buns.push({ t, g }); if (golden) me.gold++; sfx.bag();
      gradeReveal(g, t, golden, wp);
    } else {
      me.inv[m.fill]++; sfx.bag();
      if (mx <= GOOD) { me.gold++; me.money += 200; say('황금 붕어빵! +200원', 'good'); }
      else say('바삭하게 완성!');
    }
    Object.assign(m, newMold(), { st: 'open' });
  }
}
function statusOf() {
  const m = me.molds[front()];
  if (m.st === 'closed') return ['장대로 열기', 'pole'];
  if (m.st === 'open') return [['반죽 붓기', cfg.battle ? '파우더 넣기 (기사/마법)' : '속 넣기 (슈크림/팥)', '반죽 덮기', '장대로 닫기'][m.layers], ['batter', 'fill', 'batter', 'pole'][m.layers]];
  const { up, dn } = sides(m), mx = Math.max(m.a, m.b);
  if (mx >= BURN) return ['탔어요! 꺼내서 버리기', 'bag'];
  if (Math.min(m.a, m.b) >= DONE) return [mx >= GOOD + 1.5 ? '타기 직전! 꺼내요' : '다 익었어요! 꺼내기', 'bag'];
  if (dn >= DONE && up < DONE) return ['뒤집기!', 'pole'];
  return ['굽는 중…', null];
}

/* ---------- 등급 공개 · S급 이상 연출 ---------- */
function gradeReveal(g, t, golden, wp) {
  const name = `${GRADES[g]}급 ${typeName(t)}`;
  if (g >= S_RANK) {
    impact(g, t); pillar(wp, g);
    if (link) link.send({ t: 'fx', g, ty: t });
  } else say((golden ? '황금! ' : '') + name, g >= A_RANK ? 'good' : '');
}
let impactT = 0;
function impact(g, t) {
  const el = $('impact'), lv = clamp(g - S_RANK, 0, 2);
  el.hidden = false; el.className = 'lv' + lv;
  el.style.setProperty('--gc', GRADE_COLOR[g]);
  el.querySelector('.g').textContent = GRADES[g] + '급!';
  el.querySelector('.n').textContent = typeName(t) + ' · ' + abilityText(t, g);
  const conf = el.querySelector('.conf'); conf.textContent = '';
  const n = [22, 40, 70][lv];
  for (let i = 0; i < n; i++) {
    const c = document.createElement('i'), a = Math.random() * Math.PI * 2, d = 25 + Math.random() * 45;
    c.style.setProperty('--dx', (Math.cos(a) * d) + 'vmin'); c.style.setProperty('--dy', (Math.sin(a) * d) + 'vmin');
    c.style.setProperty('--c', lv === 2 ? `hsl(${Math.random() * 360 | 0},90%,65%)` : GRADE_COLOR[g]);
    c.style.animationDelay = (Math.random() * 0.2) + 's';
    conf.appendChild(c);
  }
  void el.offsetWidth; el.classList.add('play');
  canvas.classList.remove('shake1', 'shake2'); void canvas.offsetWidth;
  if (lv >= 1 && cfg.shake) canvas.classList.add('shake' + lv);
  sfx.rank(lv);
  clearTimeout(impactT);
  impactT = setTimeout(() => { el.hidden = true; el.classList.remove('play'); canvas.classList.remove('shake1', 'shake2'); }, [1500, 1900, 2600][lv]);
}
const pillars = [];
function pillar(pos, g) {
  const col = g >= GRADES.length - 1 ? 0xffffff : new THREE.Color(GRADE_COLOR[g]).getHex();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 4, 20, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.position.set(pos.x, pos.y + 2, pos.z); scene.add(m); const life = g >= GRADES.length - 1 ? 2.4 : 1.6; pillars.push({ m, life, max: life });
}
function oppFx(d) {
  const g = d.g | 0; if (g < S_RANK || g >= GRADES.length) return;
  say(`${opp.name}님이 ${GRADES[g]}급 ${typeName(d.ty === 'k' ? 'k' : 'm')}을 뽑았어요!`, 'warn');
  vendorCheer();
}

/* ---------- 판매 ---------- */
const canServe = (inv, c) => c.st === 'wait' && inv.pat >= c.o.pat && inv.cho >= c.o.cho;
// kind: 0 보통, 1 VIP(많이 사고 1.5배 + 큰 팁), 2 급한 손님(빨리 가지만 +500원)
function hostServe(by, c) {
  c.st = 'srv'; c.by = by; c.t = 0;
  const kind = c.kind | 0;
  const pay = Math.round(c.n * PRICE * (kind === 1 ? 1.5 : 1)) + (kind === 2 ? 500 : 0);
  const tip = c.pr > 0.6 ? (kind === 1 ? 1500 : 500) : 0;
  return { n: c.n, pay, tip, kind };
}
function reward(r, id) {
  const half = me.fx.discount > 0;
  const g = half ? Math.round((r.pay + r.tip) / 200) * 100 : r.pay + r.tip;
  me.money += g; me.sold += r.n; sfx.cash();
  floatAt(id, '+' + won(g) + (half ? ' 반값…' : r.kind === 1 ? ' VIP!' : r.kind === 2 ? ' 빨라요!' : r.tip ? ' 팁!' : ''), '');
  if (!cfg.battle) chargeItem(r.n);
}

/* ---------- 방해 아이템 ---------- */
function chargeItem(n) {
  if (me.item) return;                       // 들고 있는 아이템을 먼저 써야 다시 모여요
  me.gauge += n;
  if (me.gauge >= ITEM_EVERY) {
    me.gauge = 0; me.item = pickItem();
    say(`아이템 획득: ${ITEMS[me.item].name}!`, 'good'); sfx.itemGet();
  }
}
function useItem() {
  if (cfg.battle || !me.item) return;
  const k = me.item, it = ITEMS[k]; me.item = null;
  if (it.self) {                                  // 나한테 쓰는 아이템
    if (k === 'mirror') me.mirror = true; else me.fx[k] = it.dur;
    banner(it.name + '!', it.msg, k); sfx[k]();
    return;
  }
  sendItem(k, false);
  say(`${opp.name}님에게 ${it.name}!`, 'good'); sfx[k]();
}
function sendItem(k, ref) {
  if (k in oppEff) oppEff[k] = ITEMS[k].dur;
  if (role === 'solo') botHit(k, ref); else if (link) link.send({ t: 'item', k, ref: ref ? 1 : 0 });
}
// 상대가 쓴 방해 아이템을 맞음 (ref: 반사된 아이템이라 다시 반사 안 됨)
function hitBy(k, ref) {
  const it = ITEMS[k];
  if (!it || it.self || phase !== 'play' || cfg.battle) return;
  if (me.mirror && !ref) {
    me.mirror = false; sendItem(k, true);
    banner('반사!', `${opp.name}님의 ${it.name}${eulReul(it.name)} 되돌려 보냈어요`, 'mirror'); sfx.mirror();
    return;
  }
  let sub = it.hit;
  if (k === 'spill') { const n = spillBatter(); sub = n ? `반죽 ${n}개가 쏟아졌어요` : '다행히 쏟을 반죽이 없었어요'; }
  else me.fx[k] = it.dur;
  if (k === 'freeze' || k === 'flipscr') { drag = null; me.drag = false; me.target = Math.round(me.rot); }
  if (k === 'spin') { me.spinDir = Math.random() < 0.5 ? -1 : 1; me.spinT = 0; }
  banner(ref ? `반사당했어요! ${it.name}` : `${opp.name}님의 ${it.name}!`, sub, k);
  sfx[k]();
}
// 받침이 있으면 '을', 없으면 '를'
function eulReul(w) { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? '을' : '를'; }
function spillBatter() {
  let n = 0;
  me.molds.forEach((m, i) => {
    if (n >= 3 || m.st !== 'open' || m.layers < 1) return;
    Object.assign(m, newMold(), { st: 'open' }); n++;
    myStall.machine.molds[i].base.getWorldPosition(_v); for (let j = 0; j < 3; j++) puff(_v, 'steam');
  });
  if (!n) {                                       // 열린 틀이 없으면 아직 덜 익은 틀 하나를 엎어요
    const i = me.molds.findIndex(m => m.st === 'cook' && Math.min(m.a, m.b) < DONE);
    if (i >= 0) { Object.assign(me.molds[i], newMold(), { st: 'open' }); n = 1; myStall.machine.molds[i].base.getWorldPosition(_v); puff(_v, 'steam'); }
  }
  return n;
}
let bannerT = 0;
function banner(title, sub, cls) {
  const el = $('banner'); el.hidden = false; el.className = cls || '';
  el.querySelector('b').textContent = title; el.querySelector('span').textContent = sub || '';
  void el.offsetWidth; el.classList.add('play');
  clearTimeout(bannerT); bannerT = setTimeout(() => { el.hidden = true; }, 1900);
}
function sellLocal(id) {
  if (phase !== 'play') return;
  if (me.fx.freeze > 0) { say('꽁꽁 얼었어요! 잠깐만요', 'warn'); sfx.err(); return; }
  const c = custs.find(c => c.id === id); if (!c) return;
  if (c.st === 'walk') return say('아직 오는 중이에요', 'warn');
  if (c.st !== 'wait') return;
  if (!canServe(me.inv, c)) {
    say('붕어빵이 모자라요', 'warn'); sfx.err();
    const v = custVis.get(id); if (v && cfg.shake) { v.bub.classList.remove('shake'); void v.bub.offsetWidth; v.bub.classList.add('shake'); }
    return;
  }
  me.inv.pat -= c.o.pat; me.inv.cho -= c.o.cho;
  if (role === 'guest') {
    if (me.pending) { me.inv.pat += c.o.pat; me.inv.cho += c.o.cho; return; }
    me.pending = { id, o: { ...c.o }, t: performance.now() };
    link.send({ t: 'srv', c: id });
    return;
  }
  reward(hostServe(0, c), id);
}
function resolvePending(d) {
  const p = me.pending; if (!p || p.id !== d.c) return;
  me.pending = null;
  if (d.ok) reward({ n: d.n | 0, pay: typeof d.pay === 'number' ? d.pay | 0 : (d.n | 0) * PRICE, tip: d.tip | 0, kind: clamp(d.kind | 0, 0, 2) }, d.c);
  else { me.inv.pat += p.o.pat; me.inv.cho += p.o.cho; say('한발 늦었어요! 상대가 먼저 팔았어요', 'bad'); sfx.lose(); }
}
function oppSale(id) { vendorCheer(); floatAt(id, opp.name + ' 판매', 'opp'); }

/* ---------- 손님 만들기 (방장/혼자 모드에서만) ---------- */
function spawnCustomer() {
  const busy = new Set(custs.filter(c => c.st === 'walk' || c.st === 'wait').map(c => c.slot));
  const free = [...Array(SLOTS).keys()].filter(i => !busy.has(i)); if (!free.length) return;
  const slot = free[Math.random() * free.length | 0], side = Math.random() < 0.5 ? -1 : 1;
  const kr = Math.random(), kind = kr < 0.1 ? 1 : kr < (tl <= 30 ? 0.4 : 0.25) ? 2 : 0;   // VIP 10%, 급한 손님 15% (러시 타임엔 30%)
  const r = Math.random(), o = { pat: 0, cho: 0 };
  const n = kind === 1 ? 4 + (Math.random() * 3 | 0) : kind === 2 ? 1 + (Math.random() * 2 | 0) : r < 0.3 ? 1 : r < 0.65 ? 2 : r < 0.9 ? 3 : 4;
  for (let k = 0; k < n; k++) o[Math.random() < 0.5 ? 'pat' : 'cho']++;
  const model = Math.random() < 0.18 ? 5 : Math.random() * 5 | 0;
  const pat = kind === 1 ? 42 + n * 4 : kind === 2 ? 13 + n * 3 : 28 + n * 4;
  const walkT = Math.abs(side * EDGE - (slot - 1.5) * HOST_SPACING) / (WALK * custMul()), max = pat / custMul();
  custs.push({ id: nextId++, slot, side, model, o, n, kind, st: 'walk', t: 0, walkT, pat: max, max, pr: 1, by: -1 });
}

/* ---------- 컴퓨터 상대 (혼자 연습) ---------- */
const newBot = () => ({ inv: { pat: 0, cho: 0 }, buns: [], gauge: 0, item: null, useT: 0, stun: 0, disc: 0, boost: 0, mirror: false, money: 0, sold: 0, gold: 0, burnt: 0, make: rnd(9, 11), think: 1, spin: 1, mlT: 0, ml: 'cccccccc' });
function botUpdate(dt) {
  const b = bot; if (!b || phase !== 'play') return;
  if (b.item) {
    b.useT -= dt;
    if (b.useT <= 0) {
      const k = b.item; b.item = null;
      if (k === 'mirror') b.mirror = true; else if (k === 'autoflip') b.boost = ITEMS.autoflip.dur; else hitBy(k, false);
    }
  }
  if (b.disc > 0) b.disc -= dt;
  if (b.boost > 0) b.boost -= dt;
  opp.mirror = b.mirror;
  if (b.stun > 0) { b.stun -= dt; Object.assign(opp, { money: b.money, sold: b.sold, burnt: b.burnt }); return; }
  b.make -= dt * (b.boost > 0 ? 1.6 : 1);
  if (b.make <= 0) {
    b.make = rnd(5.2, 8) / cookMul();
    if (Math.random() < 0.08) b.burnt++;
    else if (cfg.battle) {
      const t = Math.random() < 0.55 ? 'k' : 'm', gold = Math.random() < 0.35;
      const g = gold ? goldenRoll() : rollGrade();
      b.buns.push({ t, g }); if (gold) b.gold++;
      if (g >= S_RANK) oppFx({ g, ty: t });
    } else {
      const need = { pat: -b.inv.pat, cho: -b.inv.cho };
      custs.filter(c => c.st === 'wait' || c.st === 'walk').forEach(c => { need.pat += c.o.pat; need.cho += c.o.cho; });
      const k = need.pat === need.cho ? (Math.random() < 0.5 ? 'pat' : 'cho') : need.pat > need.cho ? 'pat' : 'cho';
      b.inv[k]++; if (Math.random() < 0.4) { b.gold++; b.money += 200; }
    }
  }
  b.think -= dt;
  if (b.think <= 0) {
    b.think = rnd(0.6, 1.4);
    const ok = custs.filter(c => c.t > 1.5 && canServe(b.inv, c));
    if (ok.length && Math.random() < 0.55) {
      const c = ok[Math.random() * ok.length | 0];
      b.inv.pat -= c.o.pat; b.inv.cho -= c.o.cho;
      const r = hostServe(1, c); b.money += b.disc > 0 ? Math.round((r.pay + r.tip) / 200) * 100 : r.pay + r.tip; b.sold += r.n; oppSale(c.id);
      if (!b.item) { b.gauge += r.n; if (b.gauge >= ITEM_EVERY) { b.gauge = 0; b.item = pickItem(); b.useT = rnd(2, 8); } }
    }
  }
  b.spin -= dt; if (b.spin <= 0) { b.spin = rnd(0.8, 2); opp.rot = Math.round(opp.rot) + 1; }
  b.mlT -= dt; if (b.mlT <= 0) { b.mlT = 1; b.ml = Array.from({ length: N }, () => 'kkkk123oc'[Math.random() * 9 | 0]).join(''); }
  Object.assign(opp, { money: b.money, sold: b.sold, gold: b.gold, burnt: b.burnt, ml: b.ml, bn: b.buns.length, bg: bestGrade(b) });
}

// 내가 로봇에게 아이템을 쓰면
function botHit(k, ref) {
  const b = bot; if (!b) return;
  if (b.mirror && !ref) { b.mirror = false; hitBy(k, true); return; }   // 로봇의 반사 거울
  if (k === 'freeze') b.stun = ITEMS.freeze.dur;
  else if (k === 'fire') { const t = b.inv.pat >= b.inv.cho ? 'pat' : 'cho'; if (b.inv[t] > 0) { b.inv[t]--; b.burnt++; } b.make += 2; }
  else if (k === 'smoke') b.think += ITEMS.smoke.dur;
  else if (k === 'spin') b.stun = Math.max(b.stun, 1.5);
  else if (k === 'spill') b.make += 3;
  else if (k === 'flipscr') b.stun = Math.max(b.stun, 2.5);
  else if (k === 'discount') b.disc = ITEMS.discount.dur;
}

/* ---------- 단계 전환 ---------- */
function enterPhase(p) {
  const prev = phase; phase = p;
  if (p === 'count') {
    resetMe(); me.ready = false; oppLeft = false; disposeBattle(); bres = null; battleInit = null; pendingBt = null;
    for (const k of ITEM_KEYS) oppEff[k] = 0; rushShown = false;
    Object.assign(opp, { money: 0, sold: 0, gold: 0, burnt: 0, bn: 0, bg: -1, ro: '' });
    if (isAuth()) { custs = []; tl = DUR; cd = 3; spawnT = 3.5; if (role !== 'solo') opp.ready = false; if (role === 'solo') bot = newBot(); }
    lastCount = 4; applyModeUI();
    if (cfg.fastCust || cfg.fastCook) say([cfg.fastCust && !cfg.battle ? '손님 2배속' : '', cfg.fastCook ? '굽기 2배속' : ''].filter(Boolean).join(' · ') + ' ON', 'good');
  }
  if (p === 'battle') { custs.forEach(c => { if (c.st === 'walk' || c.st === 'wait') { c.st = 'bye'; c.t = 0; } }); startBattle(); }
  if (p === 'play') { if (isAuth()) tl = DUR; sfx.go(); }
  if (p === 'end') {
    if (isAuth()) custs.forEach(c => { if (c.st === 'walk' || c.st === 'wait') { c.st = 'bye'; c.t = 0; } });
    if (prev === 'play' || prev === 'battle') sfx.fan();
    me.ready = false;
  }
  updateScreens();
}
function startBattle() {
  if (isAuth()) {
    const r1 = role === 'solo' ? encodeRoster(bot ? bot.buns : []) : (opp.ro || '');
    battleInit = { seed: (Math.random() * 4294967296) >>> 0, r0: encodeRoster(me.buns), r1 };
  } else battleInit = pendingBt;
  disposeBattle();
  if (!battleInit) return;
  const sim = new BattleSim(battleInit.seed, decodeRoster(battleInit.r0), decodeRoster(battleInit.r1));
  battle = { sim, view: new BattleView({ THREE, scene, fishShape, FISH_L, puff, sfx, myTeam: myTeam(), streetZ: STREET_Z }, sim) };
  battleAcc = 0; battleEndT = 0;
  const mt = myTeam();
  if (!sim.alive(mt) && !sim.alive(1 - mt)) say('둘 다 붕어빵이 없어요!', 'warn');
  else if (!sim.alive(mt)) say('내 붕어빵이 하나도 없어요…', 'bad');
  else if (!sim.alive(1 - mt)) say('상대 붕어빵이 하나도 없어요!', 'good');
}
function disposeBattle() { if (battle) { battle.view.dispose(); battle = null; } }

/* =========================================================
   네트워크
   ========================================================= */
function netSend() {
  if (!link || !link.connected) return;
  if (role === 'host') {
    link.send({
      t: 'tick', ph: phase, tl: Math.round(tl * 100) / 100, cd: Math.round(cd * 100) / 100,
      rd: [me.ready, opp.ready], hn: me.name, me: summary(me),
      md: [cfg.battle ? 1 : 0, cfg.fastCust ? 1 : 0, cfg.fastCook ? 1 : 0, cfg.shake ? 1 : 0],
      bt: (phase === 'battle' || phase === 'end') ? battleInit : null, br: phase === 'end' ? bres : null,
      cs: custs.map(c => [c.id, c.slot, c.model, c.side, c.o.pat, c.o.cho, c.st, c.by, Math.round(c.pr * 100), c.kind | 0])
    });
  } else if (role === 'guest') {
    link.send({ t: 'st', n: me.name, rd: me.ready, me: summary(me) });
  }
}
function onHostData(d) {
  if (!d || typeof d !== 'object') return;
  lastRecv = performance.now();
  if (d.t === 'hello' || d.t === 'st') {
    opp.name = cleanName(d.n); opp.on = true;
    if (d.t === 'st') { if (phase === 'lobby' || phase === 'end') opp.ready = !!d.rd; applySummary(opp, d.me); }
    updateLobby();
  } else if (d.t === 'srv') {
    const c = custs.find(c => c.id === d.c);
    if (phase === 'play' && c && c.st === 'wait') {
      const r = hostServe(1, c); link.send({ t: 'srvR', c: c.id, ok: 1, n: r.n, pay: r.pay, tip: r.tip, kind: r.kind }); oppSale(c.id);
    } else link.send({ t: 'srvR', c: d.c, ok: 0 });
  } else if (d.t === 'fx') oppFx(d);
  else if (d.t === 'item') hitBy(String(d.k), !!d.ref);
}
const ST = new Set(['walk', 'wait', 'srv', 'gone', 'bye']);
function onGuestData(d) {
  if (!d || typeof d !== 'object') return;
  lastRecv = performance.now();
  if (d.t === 'tick') {
    opp.name = cleanName(d.hn); opp.on = true; opp.ready = !!(d.rd && d.rd[0]);
    applySummary(opp, d.me);
    tl = +d.tl || 0; cd = +d.cd || 0;
    if (Array.isArray(d.md)) {
      const nb = !!d.md[0], nc = !!d.md[1], nk = !!d.md[2], ns = d.md.length > 3 ? !!d.md[3] : true;
      if (nb !== cfg.battle || nc !== cfg.fastCust || nk !== cfg.fastCook || ns !== cfg.shake) {
        cfg.battle = nb; cfg.fastCust = nc; cfg.fastCook = nk; cfg.shake = ns; applyModeUI();
        if (!ns) canvas.classList.remove('shake1', 'shake2');
        if (phase === 'lobby') renderModes();
      }
    }
    if (d.bt && typeof d.bt === 'object') pendingBt = { seed: (+d.bt.seed) >>> 0, r0: String(d.bt.r0 || '').slice(0, MAX_ARMY * 2), r1: String(d.bt.r1 || '').slice(0, MAX_ARMY * 2) };
    if (d.br && typeof d.br === 'object') bres = { w: clamp(d.br.w | 0, -1, 1), a: [Array.isArray(d.br.a) ? d.br.a[0] | 0 : 0, Array.isArray(d.br.a) ? d.br.a[1] | 0 : 0] };
    const prev = new Map(custs.map(c => [c.id, c]));
    custs = (Array.isArray(d.cs) ? d.cs : []).filter(a => Array.isArray(a) && ST.has(a[6])).map(a => {
      const c = { id: a[0] | 0, slot: clamp(a[1] | 0, 0, SLOTS - 1), model: clamp(a[2] | 0, 0, MODEL_FILES.length - 1), side: a[3] < 0 ? -1 : 1,
        o: { pat: clamp(a[4] | 0, 0, 9), cho: clamp(a[5] | 0, 0, 9) }, st: a[6], by: a[7] | 0, pr: clamp((+a[8] || 0) / 100, 0, 1), kind: clamp(a[9] | 0, 0, 2) };
      c.n = c.o.pat + c.o.cho;
      const p = prev.get(c.id);
      if (c.st === 'srv' && c.by === 0 && (!p || p.st !== 'srv')) oppSale(c.id);
      return c;
    });
    if (typeof d.ph === 'string' && d.ph !== phase && ['lobby', 'count', 'play', 'battle', 'end'].includes(d.ph)) enterPhase(d.ph);
    if ((phase === 'battle' || phase === 'end') && !battle && pendingBt) startBattle();
    if (phase === 'end') renderResult();
    updateLobby();
  } else if (d.t === 'srvR') resolvePending(d);
  else if (d.t === 'fx') oppFx(d);
  else if (d.t === 'item') hitBy(String(d.k), !!d.ref);
  else if (d.t === 'full') { leaveToMenu('방이 이미 꽉 찼어요 (2명까지)'); }
}

let lastRecv = 0, netStage = '';
function onLinkLost() {
  if (role === 'guest') return leaveToMenu('방장과 연결이 끊겼어요');
  if (!opp.on) return;
  opp.on = false; opp.ready = false; say('상대가 나갔어요', 'bad');
  if (phase === 'play' || phase === 'count' || phase === 'battle') { oppLeft = true; enterPhase('end'); }
  else updateLobby();
}
function startHost() {
  role = 'host'; opp.on = false; opp.ready = false; opp.name = '상대';
  link = createLink('host', null, PEER_OPTIONS);
  roomCode = ''; showScreen('lobby'); phase = 'lobby'; updateLobby();
  $('lobbyMsg').textContent = '방을 만드는 중…';
  link.on('open', code => { roomCode = code; updateLobby(); });
  link.on('peer', () => { opp.on = true; lastRecv = performance.now(); sfx.beep(); updateLobby(); });
  link.on('data', onHostData);
  link.on('close', onLinkLost);
  link.on('error', e => { if (!roomCode) leaveToMenu(e); else if (!opp.on) $('lobbyMsg').textContent = e; });
}
function startGuest(code) {
  role = 'guest'; opp.on = false; opp.name = '방장'; roomCode = code;
  netStage = '';
  link = createLink('guest', code, PEER_OPTIONS);
  link.on('stage', t => { netStage = t; updateLobby(); });
  showScreen('lobby'); phase = 'lobby'; updateLobby();
  $('lobbyMsg').textContent = `${code}번 방에 연결하는 중…`;
  link.on('peer', () => { lastRecv = performance.now(); link.send({ t: 'hello', n: me.name }); sfx.beep(); updateLobby(); });
  link.on('data', onGuestData);
  link.on('close', onLinkLost);
  link.on('error', e => { if (!link.connected) leaveToMenu(e); });
}
function startSolo() {
  role = 'solo'; opp.on = true; opp.ready = true; opp.name = '로봇'; bot = newBot();
  phase = 'lobby'; updateScreens();
}
function leaveToMenu(err = '') {
  if (link) { const l = link; link = null; l.close(); }
  role = null; phase = 'menu'; custs = []; bot = null; me.pending = null; me.ready = false;
  disposeBattle(); bres = null; battleInit = null; pendingBt = null;
  Object.assign(opp, { on: false, ready: false, money: 0, sold: 0, gold: 0, burnt: 0, ml: 'cccccccc' });
  resetMe();
  $('menuErr').textContent = err || '';
  updateScreens();
}

/* =========================================================
   매 프레임 갱신
   ========================================================= */
let lastCount = 4;
function authUpdate(dt) {
  if (phase === 'count') { cd -= dt; if (cd <= 0) { cd = 0; enterPhase('play'); } }
  else if (phase === 'play') {
    tl -= dt;
    spawnT -= dt; if (!cfg.battle && spawnT <= 0) { spawnCustomer(); spawnT = (tl <= 30 ? rnd(1.2, 2.3) : tl < 60 ? rnd(2.2, 4.5) : rnd(2.8, 6)) / custMul(); }
    if (tl <= 0) { tl = 0; enterPhase(cfg.battle ? 'battle' : 'end'); }
  } else if (phase === 'battle' && battle && battle.sim.done) {
    battleEndT += dt;
    if (battleEndT > 2.5) { const sm = battle.sim; bres = { w: sm.winner, a: [sm.alive(0), sm.alive(1)] }; enterPhase('end'); }
  }
  for (const c of custs) {
    c.t += dt;
    if (c.st === 'walk' && c.t >= c.walkT) { c.st = 'wait'; c.t = 0; }
    else if (c.st === 'wait' && phase === 'play') { c.pat -= dt; c.pr = Math.max(0, c.pat / c.max); if (c.pat <= 0) { c.st = 'gone'; c.t = 0; } }
  }
  custs = custs.filter(c => !((c.st === 'srv' || c.st === 'gone' || c.st === 'bye') && c.t > 6));
  if (role === 'solo') botUpdate(dt);
  if (role === 'host' && (phase === 'lobby' || phase === 'end') && me.ready && opp.ready && opp.on && link && link.connected) enterPhase('count');
}
function guestUpdate(dt) {
  if (phase === 'play') tl = Math.max(0, tl - dt);
  if (phase === 'count') cd = Math.max(0, cd - dt);
  if (me.pending && performance.now() - me.pending.t > 3000) {
    const p = me.pending; me.pending = null; me.inv.pat += p.o.pat; me.inv.cho += p.o.cho;
  }
}

const _v = new THREE.Vector3();
function updateMe(dt) {
  if (phase !== 'play') return;
  for (const k in me.fx) if (me.fx[k] > 0) me.fx[k] = Math.max(0, me.fx[k] - dt);
  for (const k in oppEff) if (oppEff[k] > 0) oppEff[k] = Math.max(0, oppEff[k] - dt);
  if (me.fx.spin > 0) { me.spinT += dt; if (me.spinT >= 0.22) { me.spinT = 0; me.target = Math.round(me.target) + me.spinDir; } }
  const h = dt * cookMul() * (me.fx.fire > 0 ? 2.5 : 1);
  me.molds.forEach((m, i) => {
    if (m.st === 'open' && m.layers >= 1) m.a += h;
    else if (m.st === 'cook') {
      if (m.down) m.b += h; else m.a += h;
      if (me.fx.autoflip > 0) {                    // 자동 뒤집개
        const { up, dn } = sides(m);
        if (dn >= DONE + 0.2 && up < DONE) { m.down ^= 1; myStall.machine.molds[i].flipT = 0; sfx.flip(); }
      }
    }
    else return;
    const mx = Math.max(m.a, m.b);
    myStall.machine.molds[i].base.getWorldPosition(_v);
    if (mx >= GOOD + 1.5) { if (Math.random() < dt * (mx >= BURN ? 10 : 4)) puff(_v, 'smoke'); }
    else if (m.st === 'cook' && Math.random() < dt * 1.6) puff(_v, 'steam');
    if (mx >= BURN && !m.burnS) { m.burnS = 1; sfx.burn(); }
  });
}

function updateMachineVis(mach, rot, getMold, dt, T, isMine, fx) {
  mach.turn.rotation.y = -rot * TAU / N;
  const fire = fx && fx.fire > 0, frz = fx && fx.freeze > 0;
  mach.flames.forEach((f, k) => { const s = (0.75 + 0.3 * Math.sin(T * 13 + k * 2.1)) * (fire ? 2.4 : 1); f.scale.set(s, s * (fire ? 2 : 1.2), s); });
  mach.flameM.color.setHex(fire ? 0xff5a1a : 0x5aa8ff);
  mach.glow.color.setHex(fire ? 0xff5a1a : 0x5aa0ff);
  mach.glow.intensity = (fire ? 3.5 : 1.2) + 0.3 * Math.sin(T * 9);
  mach.ice.visible = !!frz; if (frz) mach.ice.material.opacity = 0.38 + 0.12 * Math.sin(T * 4);
  mach.frame.visible = isMine && phase === 'play';
  MAT.frame.opacity = 0.45 + 0.3 * Math.sin(T * 5);
  mach.molds.forEach((v, i) => {
    const m = getMold(i), open = m.st === 'open';
    v.lidA += ((open ? -1.7 : 0) - v.lidA) * Math.min(1, dt * 14); v.hinge.rotation.x = v.lidA;
    if (v.flipT >= 0) {
      v.flipT += dt / 0.35; const t = Math.min(1, v.flipT), e = t * t * (3 - 2 * t);
      v.flip.rotation.z = Math.PI * e; v.flip.position.y = Math.sin(t * Math.PI) * 0.2;
      if (t >= 1) { v.flipT = -1; v.flip.rotation.z = 0; v.flip.position.y = 0; }
    }
    v.cav.visible = open; v.bot.visible = open && m.layers >= 1; v.fill.visible = open && m.layers >= 2; v.top.visible = open && m.layers >= 3;
    if (v.bot.visible) dcol(m.a, v.bot.material.color);
    if (v.fill.visible) v.fill.material = m.fill === 'cho' ? MAT.cho : MAT.pat;
    if (v.pulse > 0) { v.pulse -= dt * 4; const s = 1 + Math.max(0, v.pulse) * 0.12; v.bot.scale.set(0.93 * s, 0.7, 0.93 * s); }
    const em = v.emb.material;
    if (m.st === 'cook') { dcol(sides(m).up, em.color); em.metalness = 0.1; em.roughness = 0.7; }
    else { em.color.setHex(0x4a4541); em.metalness = 0.5; em.roughness = 0.5; }
  });
}
const oppMold = i => {
  const ch = opp.ml[i] || 'c';
  if (ch === 'c') return { st: 'closed', layers: 0, a: 0, b: 0, down: 0 };
  if (ch === 'k' || ch === 'x') return { st: 'cook', layers: 3, a: ch === 'x' ? BURN + 3 : 6, b: ch === 'x' ? BURN + 3 : 6, down: 0 };
  return { st: 'open', layers: ch === 'o' ? 0 : +ch, a: 0, b: 0, down: 0, fill: i % 2 ? 'pat' : 'cho' };
};

let oppRotVis = 0;
function updateVisuals(dt, T) {
  if (!me.drag) me.rot += (me.target - me.rot) * Math.min(1, dt * 14);
  updateMachineVis(myStall.machine, me.rot, i => me.molds[i], dt, T, true, me.fx);
  oppRotVis += (opp.rot - oppRotVis) * Math.min(1, dt * 8);
  if (oppEff.spin > 0) oppRotVis += dt * 9;
  updateMachineVis(oppStall.machine, oppRotVis, oppMold, dt, T, false, oppEff);
  // 연막탄: 가게 주위에 연기
  if (phase === 'play') {
    if (oppEff.smoke > 0 && Math.random() < dt * 14) puff(_w.set(rnd(-1.6, 1.6), 1.2, OPP_Z + rnd(-0.6, 0.6)), 'smoke');
    if (me.fx.smoke > 0 && Math.random() < dt * 10) puff(_w.set(rnd(-1.6, 1.6), 1.2, rnd(-0.6, 0.4)), 'smoke');
  }
  const total = cfg.battle ? me.buns.length : me.inv.pat + me.inv.cho; myStall.buns.forEach((b, k) => { b.visible = k < total; });
  if (battle) battle.view.update(dt);
  for (let i = pillars.length - 1; i >= 0; i--) {
    const pl = pillars[i]; pl.life -= dt;
    if (pl.life <= 0) { scene.remove(pl.m); pl.m.geometry.dispose(); pl.m.material.dispose(); pillars.splice(i, 1); continue; }
    const k = pl.life / pl.max; pl.m.material.opacity = 0.85 * k; pl.m.scale.set(1 + (1 - k) * 1.5, 1, 1 + (1 - k) * 1.5); pl.m.rotation.y += dt * 3;
  }
  if (oppStall.sign) drawSign(oppStall.sign, opp.on ? opp.name : '빈 가게', cfg.battle ? `붕어빵 ${opp.bn}개` : won(opp.money));
  if (vendor && vendor.mixer) vendor.mixer.update(dt);
  // 손님
  if (modelsReady) {
    const ids = new Set();
    for (const c of custs) {
      ids.add(c.id);
      let v = custVis.get(c.id);
      if (!v && c.st !== 'bye' && c.st !== 'gone' && c.st !== 'srv') { v = new CustVis(c); custVis.set(c.id, v); }
      if (v) v.update(dt, c);
    }
    for (const [id, v] of custVis) {
      if (!ids.has(id)) v.update(dt, null);
      if (v.dead) { v.dispose(); custVis.delete(id); }
    }
  }
  // 김 · 연기
  for (const p of puffs) {
    if (p.life <= 0) continue;
    p.life -= dt; if (p.life <= 0) { p.s.visible = false; continue; }
    p.s.position.addScaledVector(p.v, dt); p.s.scale.multiplyScalar(1 + dt * 1.3);
    p.s.material.opacity = (p.life / p.max) * (p.kind === 'smoke' ? 0.75 : 0.35);
  }
  // 눈
  const a = snow.geometry.attributes.position;
  for (let i = 0; i < a.count; i++) {
    let y = a.getY(i) - dt * (0.4 + (i % 7) * 0.06); if (y < 0) y += 9;
    a.setY(i, y); a.setX(i, a.getX(i) + Math.sin(T + i) * dt * 0.1);
  }
  a.needsUpdate = true;
}

/* ---------- 3D 위 라벨 ---------- */
const inds = [];
for (let i = 0; i < N; i++) {
  const d = document.createElement('div'); d.className = 'ind';
  d.innerHTML = '<i class="u"><b></b></i><i class="d"><b></b></i><em>↻</em>';
  $('labels').appendChild(d); inds.push({ d, u: d.querySelector('.u b'), dn: d.querySelector('.d b'), cls: '' });
}
const statusEl = document.createElement('div'); statusEl.id = 'status'; $('labels').appendChild(statusEl);
function project(v) {
  _v.copy(v).project(camera);
  return { x: (_v.x + 1) / 2 * innerWidth, y: (1 - _v.y) / 2 * innerHeight, ok: _v.z < 1 && _v.z > -1 };
}
const _w = new THREE.Vector3();
function updateLabels() {
  const playing = phase === 'play', fi = front();
  me.molds.forEach((m, i) => {
    const it = inds[i], show = playing && (m.st === 'cook' || (m.st === 'open' && m.layers >= 1));
    if (!show) { if (it.d.style.display !== 'none') it.d.style.display = 'none'; return; }
    myStall.machine.molds[i].base.getWorldPosition(_w); _w.y += 0.32;
    const p = project(_w);
    it.d.style.display = p.ok ? '' : 'none';
    it.d.style.transform = `translate(${p.x - 23}px,${p.y - 26}px)${i === fi ? ' scale(1.3)' : ''}`;
    const { up, dn } = m.st === 'cook' ? sides(m) : { up: 0, dn: m.a };
    it.u.style.width = Math.min(100, up / BURN * 100) + '%'; it.u.style.background = dcss(up);
    it.dn.style.width = Math.min(100, dn / BURN * 100) + '%'; it.dn.style.background = dcss(dn);
    const mx = Math.max(m.a, m.b), mn = Math.min(m.a, m.b);
    let cls = 'ind';
    if (m.st === 'cook') {
      if (mx >= GOOD + 1.5) cls += ' warn';
      else if (mn >= DONE) cls += mx <= GOOD ? ' gold' : ' ready';
      else if (dn >= DONE && up < DONE) cls += ' flip';
    } else if (m.a >= GOOD) cls += ' warn';
    if (cls !== it.cls) { it.d.className = cls; it.cls = cls; }
  });
  if (playing) {
    const [txt] = statusOf();
    myStall.machine.molds[fi].base.getWorldPosition(_w); _w.y += 0.62;
    const p = project(_w);
    statusEl.style.display = ''; statusEl.textContent = txt;
    statusEl.style.left = p.x + 'px'; statusEl.style.top = p.y + 'px';
  } else statusEl.style.display = 'none';
  for (const v of custVis.values()) {
    v.root.getWorldPosition(_w); _w.y += 1.78;
    const p = project(_w);
    const st = v.d.st;
    if (v.mode === 'out' || !p.ok || phase === 'menu') v.bub.style.display = 'none';
    else {
      v.bub.style.display = '';
      v.bub.style.left = p.x + 'px'; v.bub.style.top = p.y + 'px';
      v.bub.classList.toggle('walk', v.mode === 'in');
      v.bub.classList.toggle('can', playing && st === 'wait' && canServe(me.inv, v.d) && !me.pending);
      v.bar.style.width = (v.d.pr * 100) + '%';
      v.bar.style.background = v.d.pr > 0.5 ? '#4fbf4a' : v.d.pr > 0.25 ? '#f0b429' : '#e5483a';
    }
    if (v.emote) { v.emote.style.left = p.x + 'px'; v.emote.style.top = p.y + 'px'; }
  }
}
function floatAt(id, text, cls) {
  const v = custVis.get(id); let x = innerWidth / 2, y = innerHeight * 0.4;
  if (v) { v.root.getWorldPosition(_w); _w.y += 2.1; const p = project(_w); x = p.x; y = p.y; }
  const d = document.createElement('div'); d.className = 'float ' + cls; d.textContent = text;
  d.style.left = x + 'px'; d.style.top = y + 'px';
  $('labels').appendChild(d); setTimeout(() => d.remove(), 1300);
}

/* =========================================================
   화면 · UI
   ========================================================= */
const fmtT = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function showScreen(id) { for (const s of ['menu', 'lobby', 'result']) $(s).hidden = s !== id; }
function updateScreens() {
  const inGame = phase === 'count' || phase === 'play' || phase === 'battle' || phase === 'end';
  $('hud').hidden = !inGame; $('controls').hidden = phase !== 'play';
  showScreen(phase === 'menu' ? 'menu' : phase === 'lobby' ? 'lobby' : phase === 'end' ? 'result' : null);
  $('count').hidden = phase !== 'count' && phase !== 'battle';
  if (phase === 'end') renderResult();
  if (phase === 'lobby') updateLobby();
  layout();
}
function updateLobby() {
  if (phase === 'lobby') {
    const solo = role === 'solo';
    $('lTitle').textContent = solo ? '혼자 연습' : '대기실';
    $('lCodeBox').hidden = solo;
    $('lCode').textContent = roomCode || '····';
    $('bCopy').hidden = !roomCode || role !== 'host';
    renderModes();
    if (solo) {
      const ul = $('lPlayers'); ul.textContent = '';
      for (const [n, t] of [[me.name + ' (나)', ''], ['로봇 사장님', '컴퓨터']]) {
        const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('em');
        a.textContent = n; b.textContent = t; li.append(a, b); ul.appendChild(li);
      }
      $('bReady').disabled = !modelsReady; $('bReady').textContent = '시작'; $('bReady').classList.remove('on');
      $('lobbyMsg').textContent = modelsReady ? '' : '캐릭터 불러오는 중…';
      return;
    }
    const rows = [
      { name: me.name + ' (나)', st: me.ready ? '준비 완료' : '준비 전', ok: me.ready },
      opp.on ? { name: opp.name, st: opp.ready ? '준비 완료' : '준비 전', ok: opp.ready } : { name: '상대를 기다리는 중…', st: '', ok: false }
    ];
    const ul = $('lPlayers'); ul.textContent = '';
    for (const r of rows) {
      const li = document.createElement('li'); const s = document.createElement('span'); s.textContent = r.name;
      const e = document.createElement('em'); e.textContent = r.st; if (r.ok) e.className = 'ok';
      li.append(s, e); ul.appendChild(li);
    }
    const connected = link && link.connected;
    $('bReady').disabled = !connected || !modelsReady;
    $('bReady').textContent = me.ready ? '준비 완료! (취소)' : '준비';
    $('bReady').classList.toggle('on', me.ready);
    $('lobbyMsg').textContent = !connected ? (role === 'host' ? (roomCode ? '친구에게 방 코드를 알려 주세요. 상대가 들어올 때까지 이 화면을 켜 두세요 (다른 앱으로 가면 방이 닫힐 수 있어요)' : '방을 만드는 중…') : `${roomCode}번 방 · ${netStage || '연결하는 중…'}`)
      : !modelsReady ? '캐릭터 불러오는 중…' : (me.ready && !opp.ready ? '상대가 준비하길 기다리는 중…' : '둘 다 준비하면 시작해요');
  }
  if (phase === 'end') renderResult();
}
function renderResult() {
  if (cfg.battle) return renderBattleResult();
  const win = me.money > opp.money, lose = me.money < opp.money;
  $('rTitle').textContent = oppLeft ? '상대가 나갔어요' : win ? '승리!' : lose ? '패배…' : '무승부';
  const box = $('rStats'); box.textContent = '';
  for (const [p, nm, w] of [[me, me.name + ' (나)', me.money >= opp.money], [opp, opp.name, opp.money >= me.money]]) {
    const d = document.createElement('div'); if (w && !oppLeft) d.className = 'win';
    const s = document.createElement('small'); s.textContent = nm;
    const st = document.createElement('strong'); st.textContent = won(p.money);
    const pp = document.createElement('p'); pp.textContent = `판매 ${p.sold}개 · 황금 ${p.gold} · 탄 것 ${p.burnt}`;
    d.append(s, st, pp); box.appendChild(d);
  }
  const canAgain = role === 'solo' || (link && link.connected);
  $('bAgain').disabled = !canAgain;
  $('bAgain').textContent = me.ready ? '상대를 기다리는 중… (취소)' : '다시 하기';
  $('bAgain').classList.toggle('on', me.ready);
  $('rMsg').textContent = role === 'solo' ? '' : !canAgain ? '상대와 연결이 끊겼어요' : opp.ready ? `${opp.name}님이 한 판 더 하고 싶어 해요!` : '';
}
function renderBattleResult() {
  const mt = myTeam(), w = bres ? bres.w : null;
  $('rTitle').textContent = oppLeft ? '상대가 나갔어요' : w === null ? '결과 기다리는 중…' : w === mt ? '승리!' : w === -1 ? '무승부' : '패배…';
  const box = $('rStats'); box.textContent = '';
  const rows = [[me.name + ' (나)', Math.min(me.buns.length, MAX_ARMY), bestGrade(me), me.burnt, mt], [opp.name, Math.min(opp.bn, MAX_ARMY), opp.bg, opp.burnt, 1 - mt]];
  for (const [nm, n, bg, bu, team] of rows) {
    const d = document.createElement('div'); if (!oppLeft && w === team) d.className = 'win';
    const s = document.createElement('small'); s.textContent = nm;
    const st = document.createElement('strong'); st.textContent = `${n}마리 출전`;
    const pp = document.createElement('p');
    pp.textContent = `최고 ${bg >= 0 ? GRADES[bg] : '-'} · 생존 ${bres ? bres.a[team] : '-'} · 탄 것 ${bu}`;
    d.append(s, st, pp); box.appendChild(d);
  }
  const canAgain = role === 'solo' || (link && link.connected);
  $('bAgain').disabled = !canAgain;
  $('bAgain').textContent = me.ready ? '상대를 기다리는 중… (취소)' : '다시 하기';
  $('bAgain').classList.toggle('on', me.ready);
  $('rMsg').textContent = role === 'solo' ? '' : !canAgain ? '상대와 연결이 끊겼어요' : opp.ready ? `${opp.name}님이 한 판 더 하고 싶어 해요!` : '';
}
function hudVals() {
  if (!cfg.battle) return [won(me.money), won(opp.money), me.money - opp.money];
  if ((phase === 'battle' || phase === 'end') && battle) {
    const sm = battle.sim, mt = myTeam(), a = sm.alive(mt), b = sm.alive(1 - mt);
    return [`남은 ${a}마리`, `남은 ${b}마리`, a - b];
  }
  const bm = bestGrade(me), bo = opp.bg;
  return [`${me.buns.length}개${bm >= 0 ? ' · 최고 ' + GRADES[bm] : ''}`, `${opp.bn}개${bo >= 0 ? ' · 최고 ' + GRADES[bo] : ''}`, me.buns.length - opp.bn];
}
let hudKey = '';
function updateHUD() {
  if ($('hud').hidden) return;
  const [mv, ov, diff] = hudVals();
  const bt = battle ? Math.max(0, BLIMIT - Math.max(0, battle.sim.t - BINTRO)) : 0;
  const shownT = phase === 'battle' || (phase === 'end' && cfg.battle && battle) ? bt : tl;
  const key = [me.name, mv, opp.name, ov, Math.ceil(shownT), phase].join('|');
  if (key !== hudKey) {
    hudKey = key;
    $('hMeName').textContent = me.name; $('hMeMoney').textContent = mv;
    $('hOppName').textContent = opp.name; $('hOppMoney').textContent = ov;
    $('hTime').textContent = fmtT(Math.ceil(shownT));
    $('hTime').classList.toggle('low', (phase === 'play' || phase === 'battle') && shownT <= 10);
    document.querySelector('.card.me').classList.toggle('lead', diff > 0);
    document.querySelector('.card.opp').classList.toggle('lead', diff < 0);
  }
  if (phase === 'battle') {
    const intro = !battle || battle.sim.t < BINTRO;
    $('count').hidden = !intro;
    if (intro) $('count').textContent = '패싸움!';
  }
  if (phase === 'play' && !cfg.battle) {
    const ib = $('itemBtn'), ik = (me.item || '') + '|' + me.gauge;
    if (ib.dataset.k !== ik) {
      ib.dataset.k = ik;
      ib.classList.toggle('ready', !!me.item);
      ib.style.setProperty('--p', me.item ? 1 : me.gauge / ITEM_EVERY);
      ib.querySelector('svg').innerHTML = ITEM_SVG[me.item || 'none'];
      ib.querySelector('.lbl').textContent = me.item ? ITEMS[me.item].name : `아이템 ${me.gauge}/${ITEM_EVERY}`;
    }
    for (const k of OVERLAY_FX) $('hitfx').classList.toggle(k, me.fx[k] > 0);
    document.body.classList.toggle('flipped', me.fx.flipscr > 0);
    const mb = [me.mirror ? '반사 거울' : '', me.fx.autoflip > 0 ? `자동 뒤집개 ${Math.ceil(me.fx.autoflip)}` : '', me.fx.discount > 0 ? `반값 ${Math.ceil(me.fx.discount)}` : ''].filter(Boolean).join(' · ');
    if ($('hMeBuff').textContent !== mb) $('hMeBuff').textContent = mb;
    const ob = opp.mirror ? '반사 거울 있음' : '';
    if ($('hOppBuff').textContent !== ob) $('hOppBuff').textContent = ob;
    if (tl <= 30 && !rushShown) { rushShown = true; banner('러시 타임!', '손님이 몰려와요 · 급한 손님이 많아져요', 'rush'); sfx.rush(); }
    $('hTime').classList.toggle('rush', tl <= 30);
  } else { for (const k of OVERLAY_FX) $('hitfx').classList.remove(k); $('hTime').classList.remove('rush'); document.body.classList.remove('flipped'); $('hMeBuff').textContent = ''; $('hOppBuff').textContent = ''; }
  if (phase === 'play') {
    if (cfg.battle) { let k = 0; for (const b of me.buns) if (b.t === 'k') k++; $('cPat').textContent = k; $('cCho').textContent = me.buns.length - k; }
    else { $('cPat').textContent = me.inv.pat; $('cCho').textContent = me.inv.cho; }
    const hn = statusOf()[1];
    for (const b of toolBtns) { const k = b.dataset.act; b.classList.toggle('hint', hn === k || (hn === 'fill' && (k === 'cho' || k === 'pat'))); }
    const s = Math.ceil(tl); if (s <= 10 && s > 0 && s !== lastTick) { lastTick = s; sfx.tick(); }
  }
  if (phase === 'count') {
    const n = Math.ceil(cd); $('count').textContent = n > 0 ? n : '시작!';
    if (n < lastCount) { lastCount = n; if (n > 0) sfx.beep(); }
  }
}
let lastTick = 0;
const ITEM_SVG = {
  none: '<path d="M10 16h28v24H10z" fill="#d9b37a" stroke="#8a5a2a" stroke-width="2"/><path d="M8 10h32v6H8z" fill="#e8c48a" stroke="#8a5a2a" stroke-width="2"/><path d="M24 10v30" stroke="#c4432b" stroke-width="4"/>',
  freeze: '<g stroke="#3fa8ff" stroke-width="3.5" stroke-linecap="round" fill="none"><path d="M24 5v38M7.5 14.5l33 19M7.5 33.5l33-19"/><path d="M18.5 8l5.5 4.5 5.5-4.5M18.5 40l5.5-4.5 5.5 4.5"/></g>',
  fire: '<path d="M24 4c3 8 12 12 12 24a12 12 0 0 1-24 0c0-6 3-9 5-12 1 4 3 6 5 6-2-6 0-12 2-18z" fill="#ff6a2a"/><path d="M24 26c2 3 6 5 6 10a6 6 0 0 1-12 0c0-3 2-5 3-7 1 2 2 3 3 3z" fill="#ffd23f"/>',
  smoke: '<g fill="#8f98a3"><circle cx="17" cy="27" r="9"/><circle cx="29" cy="22" r="11"/><circle cx="35" cy="31" r="8"/><rect x="13" y="29" width="26" height="11" rx="5.5"/></g>',
  spin: '<g fill="none" stroke="#7a4ad6" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"><path d="M38 26a14 14 0 1 1-4.5-12"/><path d="M35 5v9.5h-9.5"/></g>',
  spill: '<path d="M6 14l22-6 5 13-22 6z" fill="#cfd5db" stroke="#8d9097" stroke-width="2"/><path d="M30 20c4 4 4 9 2 12-5 2-10 0-14 4-4 3-9 2-11-1 2-4 8-4 11-7 4-3 9-4 12-8z" fill="#f4e4b5" stroke="#d9a441" stroke-width="1.5"/>',
  flipscr: '<rect x="13" y="5" width="22" height="38" rx="5" fill="#3a4466"/><rect x="16" y="9" width="16" height="30" rx="2" fill="#6f86c9"/><path d="M19 19l5-6 5 6M19 29l5 6 5-6" stroke="#ffd27a" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  discount: '<path d="M5 25L22 8h19v19L24 44z" fill="#ff5a5a"/><circle cx="34" cy="15" r="3.2" fill="#fff"/><text x="23.5" y="30" font-size="11" fill="#fff" font-family="sans-serif" font-weight="700" text-anchor="middle" transform="rotate(-45 23.5 27)">50%</text>',
  autoflip: '<path d="M9 39l13-13" stroke="#8a5526" stroke-width="5" stroke-linecap="round"/><rect x="20" y="9" width="17" height="17" rx="3" transform="rotate(45 28.5 17.5)" fill="#9aa2aa"/><path d="M38 30a11 11 0 0 1-13 9" stroke="#3fae3a" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M24 35l1 4.5 4-2" stroke="#3fae3a" stroke-width="3" fill="none" stroke-linecap="round"/>',
  mirror: '<ellipse cx="24" cy="20" rx="12" ry="15" fill="#bfe6ff" stroke="#c08a00" stroke-width="4"/><path d="M24 35v8M17 43h14" stroke="#c08a00" stroke-width="4" stroke-linecap="round"/><path d="M19 14l6-4M18 22l10-7" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>'
};

/* ---------- 카메라 맞추기 ---------- */
const camGoal = { pos: new THREE.Vector3(), look: new THREE.Vector3() }, camLook = new THREE.Vector3();
let camInit = false;
function layout() {
  const W = innerWidth, H = innerHeight;
  renderer.setSize(W, H, false);
  const asp = W / H; camera.aspect = asp; camera.fov = asp < 1 ? 60 : 48;
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * asp;
  spacing = asp < 1 ? 1.08 : HOST_SPACING;
  const ext = 1.5 * spacing + 0.45;
  const cz = Math.max(2.9, 1.25 / t + 0.3, STREET_Z + ext / t);
  if (phase === 'battle' || (phase === 'end' && cfg.battle && battle)) {
    const d = clamp(6.2 / t, 6, 13);                 // 패싸움: 길 전체가 보이게 위에서 내려다보기
    camGoal.look.set(0, 0.2, STREET_Z - 0.3); camGoal.pos.set(0, 0.2 + d * 0.9, STREET_Z - 0.3 + d * 0.42);
  } else { camGoal.pos.set(0, 1.7 + cz * 0.72, cz); camGoal.look.set(0, 0.7, -2.4); }
  if (!camInit) { camera.position.copy(camGoal.pos); camLook.copy(camGoal.look); camInit = true; }
  camera.lookAt(camLook);
  const top = $('hud').hidden ? 0 : $('hud').offsetHeight;
  const bottom = $('controls').hidden ? 0 : $('controls').offsetHeight;
  const yc = (top + (H - bottom)) / 2;
  camera.setViewOffset(W, H, 0, H / 2 - yc, W, H);
  camera.updateProjectionMatrix();
}
addEventListener('resize', layout);

/* ---------- 입력 ---------- */
const toolBtns = [...document.querySelectorAll('#controls [data-act]')];
for (const b of toolBtns) {
  b.addEventListener('pointerdown', e => { e.preventDefault(); audioInit(); act(b.dataset.act); });
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(x, y) {
  if (document.body.classList.contains('flipped')) { x = innerWidth - x; y = innerHeight - y; }
  ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hc = ray.intersectObjects(pickCusts, false)[0];
  const hm = ray.intersectObjects(pickMolds, false)[0];
  if (hm && (!hc || hm.distance < hc.distance)) {
    const i = hm.object.userData.mi;
    if (i === front()) act('pole'); else rotateTo(i);
    return;
  }
  if (hc) sellLocal(hc.object.userData.cid);
}
let drag = null;
canvas.addEventListener('pointerdown', e => {
  audioInit(); if (phase !== 'play' || drag || me.fx.freeze > 0) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, r0: me.rot, moved: false };
  try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
});
canvas.addEventListener('pointermove', e => {
  if (!drag || drag.id !== e.pointerId) return;
  const dx = (e.clientX - drag.x) * (document.body.classList.contains('flipped') ? -1 : 1);
  if (!drag.moved && Math.abs(dx) > 10) { drag.moved = true; me.drag = true; }
  if (drag.moved) { me.rot = drag.r0 - dx / Math.max(60, innerWidth * 0.11); me.target = me.rot; }
});
function endDrag(e, cancel) {
  if (!drag || drag.id !== e.pointerId) return;
  const d = drag; drag = null; me.drag = false;
  if (d.moved) { me.target = Math.round(me.rot); sfx.tick(); return; }
  if (!cancel) pick(e.clientX, e.clientY);
}
canvas.addEventListener('pointerup', e => endDrag(e, false));
canvas.addEventListener('pointercancel', e => endDrag(e, true));
canvas.addEventListener('contextmenu', e => e.preventDefault());

const KEYS = { a: 'L', arrowleft: 'L', d: 'R', arrowright: 'R', q: 'pole', 1: 'pole', w: 'batter', 2: 'batter', e: 'cho', 3: 'cho', r: 'pat', 4: 'pat', s: 'bag', ' ': 'bag', f: 'serve', g: 'item' };
addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  const k = KEYS[e.key.toLowerCase()]; if (!k || phase !== 'play') return;
  e.preventDefault(); if (e.repeat) return; audioInit(); act(k);
  const b = toolBtns.find(b => b.dataset.act === k); if (b) { b.classList.add('press'); setTimeout(() => b.classList.remove('press'), 120); }
});

/* ---------- 메뉴 버튼 ---------- */
const nameIn = $('name'), codeIn = $('code');
try { nameIn.value = localStorage.getItem('bb.name') || ''; } catch (_) {}
const qRoom = new URLSearchParams(location.search).get('room');
if (qRoom && /^\d{4}$/.test(qRoom)) codeIn.value = qRoom;
function readName() {
  const n = cleanName(nameIn.value || ('사장님' + (Math.random() * 90 + 10 | 0)));
  me.name = n; nameIn.value = n; try { localStorage.setItem('bb.name', n); } catch (_) {}
}
codeIn.addEventListener('input', () => { codeIn.value = codeIn.value.replace(/\D/g, '').slice(0, 4); });
$('bHost').addEventListener('click', () => { audioInit(); readName(); $('menuErr').textContent = ''; startHost(); });
$('bJoin').addEventListener('click', () => {
  audioInit(); const c = codeIn.value.trim();
  if (!/^\d{4}$/.test(c)) { $('menuErr').textContent = '방 코드 4자리를 넣어 주세요'; codeIn.focus(); return; }
  readName(); $('menuErr').textContent = ''; startGuest(c);
});
codeIn.addEventListener('keydown', e => { if (e.key === 'Enter') $('bJoin').click(); });
$('bSolo').addEventListener('click', () => {
  audioInit(); readName();
  if (!modelsReady) { $('menuErr').textContent = '캐릭터를 불러오는 중이에요. 잠시만요!'; return; }
  startSolo();
});
$('bReady').addEventListener('click', () => {
  audioInit();
  if (role === 'solo') { if (modelsReady) enterPhase('count'); return; }
  me.ready = !me.ready; sfx.beep(); updateLobby(); netSend();
});
for (const b of document.querySelectorAll('[data-mode]')) b.addEventListener('click', () => {
  if (role === 'guest') return;
  cfg.battle = b.dataset.mode === 'battle'; sfx.tick(); applyModeUI(); renderModes(); netSend(); saveCfg();
});
for (const b of document.querySelectorAll('[data-opt]')) b.addEventListener('click', () => {
  if (role === 'guest') return;
  cfg[b.dataset.opt] = !cfg[b.dataset.opt]; sfx.tick(); renderModes(); netSend(); saveCfg();
  if (!cfg.shake) canvas.classList.remove('shake1', 'shake2');
});
function saveCfg() { try { localStorage.setItem('bb.cfg', JSON.stringify(cfg)); } catch (_) {} }
try { const c = JSON.parse(localStorage.getItem('bb.cfg') || 'null'); if (c) for (const k of Object.keys(cfg)) if (k in c) cfg[k] = !!c[k]; } catch (_) {}
function renderModes() {
  const canEdit = role !== 'guest';
  for (const b of document.querySelectorAll('[data-mode]')) { b.classList.toggle('on', (b.dataset.mode === 'battle') === cfg.battle); b.disabled = !canEdit; }
  for (const b of document.querySelectorAll('[data-opt]')) {
    const k = b.dataset.opt, on = cfg[k] && !(k === 'fastCust' && cfg.battle);
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.disabled = !canEdit || (k === 'fastCust' && cfg.battle);
  }
  $('modeDesc').textContent = cfg.battle
    ? '기사·마법 파우더로 구워 FFF~SSS 등급 뽑기! 시간이 끝나면 만든 붕어빵끼리 패싸움, 이긴 쪽이 승리'
    : '손님에게 붕어빵을 더 많이 판 사람이 승리';
  $('modeNote').textContent = !canEdit ? '게임 방식은 방장이 정해요' : cfg.battle ? '대전 모드엔 손님이 없어서 손님 2배속은 쓰지 않아요' : '';
}
// 게임 방식에 따라 도구 이름·색 바꾸기
const bottleSvg = (c, cap, mark) => `<path d="M21 4h6l2 9H19z" fill="${cap}"/><rect x="15" y="13" width="18" height="30" rx="4" fill="${c}"/><rect x="15" y="15" width="18" height="4" fill="#fff"/>` +
  (mark === 'k' ? '<path d="M24 24l6 3v5c0 4-3 6-6 7-3-1-6-3-6-7v-5z" fill="#fff"/>'
    : mark === 'm' ? '<path d="M24 23l2 5h5l-4 3 2 5-5-3-5 3 2-5-4-3h5z" fill="#fff"/>'
    : `<circle cx="24" cy="31" r="5" fill="#fff"/><circle cx="24" cy="31" r="2.5" fill="${c}"/>`);
function applyModeUI() {
  const b = cfg.battle;
  const cols = b ? { pat: ['#c9d3e0', '#7d8796'], cho: ['#9b5cff', '#4a1f9e'] } : { pat: ['#6b2420', '#3a100e'], cho: ['#ffd23f', '#e9a400'] };
  MAT.pat.color.set(b ? '#c9d3e0' : '#5a1d1a'); MAT.cho.color.set(b ? '#9b5cff' : '#ffd23f');
  for (const k of ['pat', 'cho']) {
    const btn = document.querySelector(`#controls [data-act="${k}"]`);
    btn.querySelector('span').textContent = fillName(k);
    btn.querySelector('svg').innerHTML = bottleSvg(cols[k][0], cols[k][1], b ? (k === 'pat' ? 'k' : 'm') : '');
    btn.setAttribute('aria-label', fillName(k) + (k === 'pat' ? ' (R)' : ' (E)'));
  }
  $('tPatLbl').textContent = b ? '기사' : '팥'; $('tChoLbl').textContent = b ? '마법' : '슈';
  $('tPatDot').setAttribute('fill', cols.pat[0]); $('tChoDot').setAttribute('fill', cols.cho[0]);
  document.body.classList.toggle('battle', b);
}
applyModeUI();
$('bLeave').addEventListener('click', () => leaveToMenu());
$('bLeave2').addEventListener('click', () => leaveToMenu());
$('bAgain').addEventListener('click', () => {
  audioInit();
  if (role === 'solo') { enterPhase('count'); return; }
  me.ready = !me.ready; sfx.beep(); renderResult(); netSend();
});
$('bCopy').addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}?room=${roomCode}${new URLSearchParams(location.search).has('local') ? '&local' : ''}`;
  try { await navigator.clipboard.writeText(url); $('bCopy').textContent = '복사했어요!'; }
  catch (_) { $('bCopy').textContent = url; }
  setTimeout(() => { $('bCopy').textContent = '초대 링크 복사'; }, 2500);
});

/* ---------- 시작 ----------
   게임 규칙·네트워크는 타이머(20Hz)로 돌려서, 탭이 뒤로 가도 시간이 멈추지 않아요.
   화면 그리기만 requestAnimationFrame으로 해요. */
let netT = 0;
function simulate(dt) {
  while (dt > 1e-6) {
    const h = Math.min(0.05, dt); dt -= h;
    if (isAuth()) authUpdate(h); else if (role === 'guest') guestUpdate(h);
    updateMe(h);
    if (battle && (phase === 'battle' || phase === 'end')) { battleAcc += h; while (battleAcc >= BDT) { battle.sim.step(); battleAcc -= BDT; } }
    netT += h; if (netT >= 0.1) { netT = 0; netSend(); }
  }
  if (link && opp.on && phase !== 'menu' && lastRecv && performance.now() - lastRecv > 10000) onLinkLost();
}
let lastLogic = performance.now();
setInterval(() => { const now = performance.now(); simulate(Math.min(1, (now - lastLogic) / 1000)); lastLogic = now; }, 50);
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  updateVisuals(dt, now / 1000);
  const ck = Math.min(1, dt * 2.5);
  camera.position.lerp(camGoal.pos, ck); camLook.lerp(camGoal.look, ck); camera.lookAt(camLook);
  renderer.render(scene, camera);
  updateLabels(); updateHUD();
  requestAnimationFrame(loop);
}
layout(); updateScreens();
requestAnimationFrame(loop);
loadModels().then(() => { if (phase === 'lobby') updateLobby(); });
// 개발용: 콘솔에서 window.__bb 로 상태 확인 · 시간 빨리 감기
window.__bb = {
  get state() { return { phase, role, tl, me, opp, custs, cfg, bres, battle, oppEff }; }, hitBy, useItem, get vendor() { return vendor; }, THREE, camera, act, sellLocal, enterPhase, gradeReveal,
  step(sec) { for (let t = 0; t < sec; t += 0.05) { simulate(0.05); updateVisuals(0.05, performance.now() / 1000 + t); } }
};
