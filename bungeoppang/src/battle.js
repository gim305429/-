// 붕어빵 대전 모드
// - 등급 뽑기 (FFF ~ SSS)
// - 패싸움 시뮬레이션: 같은 시드·같은 명단이면 두 기기에서 똑같이 진행돼요.
//   (삼각함수·Math.random을 쓰지 않고, 고정 시간 간격과 자체 난수만 써서 기기마다 결과가 갈리지 않게 했어요)
// - 3D 표시: 기사 붕어빵 · 마법사 붕어빵, 등급 표시, 체력바, 마법탄 · 회전베기 · 메테오 연출

/* ================= 등급 ================= */
// 낮은 등급 → 높은 등급 (F단계만 글자가 많을수록 약해요: F > FF > FFF)
export const GRADES = ['FFF', 'FF', 'F', 'D', 'DD', 'DDD', 'C', 'CC', 'CCC', 'B', 'BB', 'BBB', 'A', 'AA', 'AAA', 'S', 'SS', 'SSS'];
// 확률(%) — D부터 위로는 등급이 오를수록 계속 줄어요. 합계 100
export const GRADE_W = [6, 7, 9.5, 10, 10, 10, 9.5, 8.5, 7.5, 5.5, 4.5, 3.5, 2.5, 2, 1.5, 1.4, 0.8, 0.3];
export const GRADE_COLOR = [
  '#5a4a3d', '#6e5a48', '#86705a',   // F
  '#7f9aa6', '#6fa8b0', '#5fb3a8',   // D
  '#6cbf6a', '#55c65f', '#3fd157',   // C
  '#6aa8ff', '#4f95ff', '#3a7dff',   // B
  '#c08cff', '#a86bff', '#9047ff',   // A
  '#ffc531', '#ff6fb5', '#ffffff'    // S (SSS는 무지개)
];
export const A_RANK = 12;   // A급 이상
export const S_RANK = 15;   // S급 이상
const SS_RANK = 16, SSS_RANK = 17;
// 체력·공격력 배율 (C = 1). S부터 크게 뛰어요
const HPM = [0.50, 0.56, 0.62, 0.80, 0.86, 0.92, 1.00, 1.07, 1.14, 1.25, 1.33, 1.42, 1.55, 1.65, 1.78, 3.0, 4.0, 5.5];
const ATM = [0.60, 0.65, 0.70, 0.85, 0.90, 0.95, 1.00, 1.05, 1.10, 1.18, 1.24, 1.31, 1.40, 1.48, 1.58, 2.4, 3.0, 4.0];
export const GOLDEN_UP = 0.25; // 황금으로 구우면 25% 확률로 한 등급 업
export const MAX_ARMY = 40;

export function rollGrade(rand = Math.random) {
  let r = rand() * 100;
  for (let i = 0; i < GRADE_W.length; i++) { r -= GRADE_W[i]; if (r < 0) return i; }
  return 0;
}
export function goldenRoll(rand = Math.random) {
  const g = rollGrade(rand);
  return rand() < GOLDEN_UP ? Math.min(g + 1, GRADES.length - 1) : g;
}
export const typeName = t => (t === 'k' ? '기사 붕어빵' : '마법사 붕어빵');
export function abilityText(t, g) {
  const k = ['치명타', '회전베기', '불사(한 번 부활)'], m = ['폭발 마법탄', '치유 마법', '메테오'];
  const list = t === 'k' ? k : m;
  return g >= S_RANK ? list.slice(0, g - S_RANK + 1).join(' · ') : '';
}

// 명단 ↔ 짧은 문자열 ("k7m3…": 종류 + 등급 한 글자)
export function encodeRoster(buns) {
  return best(buns).map(b => b.t + b.g.toString(36)).join('');
}
export function decodeRoster(s) {
  const out = [];
  if (typeof s !== 'string') return out;
  for (let i = 0; i + 1 < s.length && out.length < MAX_ARMY; i += 2) {
    const t = s[i], g = parseInt(s[i + 1], 36);
    if ((t === 'k' || t === 'm') && g >= 0 && g < GRADES.length) out.push({ t, g });
  }
  return out;
}
function best(buns) {
  return buns.map((b, i) => ({ ...b, i })).sort((a, b) => b.g - a.g || a.i - b.i).slice(0, MAX_ARMY).map(({ t, g }) => ({ t, g }));
}

/* ================= 시뮬레이션 ================= */
export const DT = 1 / 30, INTRO = 2.2, LIMIT = 60, AX = 4.6, AZ = 2.0;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class BattleSim {
  constructor(seed, r0, r1) {
    this.rand = mulberry32(seed >>> 0);
    this.t = 0; this.units = []; this.proj = []; this.mets = []; this.ev = []; this.pid = 0;
    this.done = false; this.winner = -1;
    this.place(0, r0); this.place(1, r1);
  }
  place(team, list) {
    const sorted = list.map((b, i) => ({ ...b, i })).sort((a, b) => (a.t === b.t ? b.g - a.g || a.i - b.i : a.t === 'k' ? -1 : 1));
    const per = 10, sgn = team === 0 ? 1 : -1;
    sorted.forEach((b, i) => {
      const row = Math.floor(i / per), inRow = Math.min(per, sorted.length - row * per), col = i % per;
      const k = b.t === 'k', g = b.g;
      const u = {
        id: this.units.length, team, t: b.t, g,
        x: (col - (inRow - 1) / 2) * 0.6, z: sgn * (0.75 + row * 0.38),
        max: (k ? 170 : 105) * HPM[g], atk: (k ? 11 : 13) * ATM[g],
        range: k ? 0.62 : 2.8, spd: k ? 1.5 + g * 0.025 : 1.15 + g * 0.018,
        cd: 0.3 + this.rand() * 0.5, spT: 1.5, heT: 2.5, meT: 3,
        rev: k && g >= SSS_RANK ? 1 : 0, alive: true, fx: 0, fz: -sgn, mv: 0
      };
      u.hp = u.max;
      this.units.push(u);
    });
  }
  hurt(u, dmg) {
    if (!u.alive) return;
    u.hp -= dmg;
    if (u.hp <= 0) {
      if (u.rev) { u.rev = 0; u.hp = u.max * 0.5; this.ev.push({ k: 'revive', id: u.id }); }
      else { u.hp = 0; u.alive = false; this.ev.push({ k: 'die', id: u.id }); }
    }
  }
  alive(team) { let n = 0; for (const u of this.units) if (u.alive && u.team === team) n++; return n; }
  step() {
    if (this.done) return;
    this.t += DT;
    const U = this.units;
    if (this.t < INTRO) {
      if (this.alive(0) === 0 || this.alive(1) === 0) this.finish();
      return;
    }
    for (const u of U) {
      if (!u.alive) continue;
      u.cd -= DT; u.spT -= DT; u.heT -= DT; u.meT -= DT;
      let tg = null, bd = 1e9;
      for (const e of U) {
        if (!e.alive || e.team === u.team) continue;
        const dx = e.x - u.x, dz = e.z - u.z, d2 = dx * dx + dz * dz;
        if (d2 < bd) { bd = d2; tg = e; }
      }
      if (!tg) continue;
      const d = Math.sqrt(bd);
      u.fx = tg.x - u.x; u.fz = tg.z - u.z;
      if (u.t === 'k') {
        if (u.g >= SS_RANK && u.spT <= 0 && d < 1.4) {          // SS+ 기사: 회전베기
          u.spT = 4; this.ev.push({ k: 'spin', id: u.id });
          for (const e of U) {
            if (!e.alive || e.team === u.team) continue;
            const dx = e.x - u.x, dz = e.z - u.z;
            if (dx * dx + dz * dz < 1.44) this.hurt(e, u.atk * 1.5);
          }
        }
      } else {
        if (u.g >= SS_RANK && u.heT <= 0) {                       // SS+ 마법사: 치유
          let w = null, wr = 0.85;
          for (const a of U) if (a.alive && a.team === u.team) { const r = a.hp / a.max; if (r < wr) { wr = r; w = a; } }
          if (w) { u.heT = 5; w.hp = Math.min(w.max, w.hp + u.atk * 2.2); this.ev.push({ k: 'heal', id: w.id }); }
        }
        if (u.g >= SSS_RANK && u.meT <= 0) {                      // SSS 마법사: 메테오
          u.meT = 6.5;
          this.mets.push({ x: tg.x, z: tg.z, at: this.t + 0.7, team: u.team, dmg: u.atk * 3 });
          this.ev.push({ k: 'meteor', x: tg.x, z: tg.z });
        }
      }
      if (!tg.alive) continue;
      if (d > u.range) {
        const s = u.spd * DT / d; u.x += (tg.x - u.x) * s; u.z += (tg.z - u.z) * s; u.mv = 1;
      } else {
        u.mv = 0;
        if (u.cd <= 0) {
          if (u.t === 'k') {
            let dmg = u.atk, crit = false;
            if (u.g >= S_RANK && this.rand() < 0.25) { dmg *= 2; crit = true; }  // S+ 기사: 치명타
            u.cd = 0.9; this.ev.push({ k: 'slash', id: u.id, tid: tg.id, crit });
            this.hurt(tg, dmg);
          } else {
            u.cd = 1.35;
            const p = { id: ++this.pid, x: u.x, z: u.z, tid: tg.id, tx: tg.x, tz: tg.z, team: u.team, dmg: u.atk, sp: u.g >= S_RANK ? 0.9 : 0, g: u.g };
            this.proj.push(p); this.ev.push({ k: 'cast', id: u.id, pid: p.id });
          }
        }
      }
    }
    // 서로 겹치지 않게 밀어내기
    for (let i = 0; i < U.length; i++) {
      const a = U[i]; if (!a.alive) continue;
      for (let j = i + 1; j < U.length; j++) {
        const b = U[j]; if (!b.alive) continue;
        let dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz;
        if (d2 >= 0.25) continue;
        let d = Math.sqrt(d2);
        if (d < 1e-4) { dx = (j % 2 ? 1 : -1) * 0.01; dz = 0.01; d = Math.sqrt(dx * dx + dz * dz); }
        const push = (0.5 - d) * 0.5 / d;
        a.x -= dx * push; a.z -= dz * push; b.x += dx * push; b.z += dz * push;
      }
    }
    for (const u of U) {
      if (u.x < -AX) u.x = -AX; else if (u.x > AX) u.x = AX;
      if (u.z < -AZ) u.z = -AZ; else if (u.z > AZ) u.z = AZ;
    }
    // 마법탄
    for (const p of this.proj) {
      const tg = U[p.tid];
      if (tg && tg.alive) { p.tx = tg.x; p.tz = tg.z; }
      const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.sqrt(dx * dx + dz * dz), st = 5.5 * DT;
      if (d <= st + 0.15) {
        if (tg && tg.alive) this.hurt(tg, p.dmg);
        if (p.sp > 0) {                                     // S+ 마법사: 폭발
          for (const e of U) {
            if (!e.alive || e.team === p.team || e === tg) continue;
            const ex = e.x - p.tx, ez = e.z - p.tz;
            if (ex * ex + ez * ez < p.sp * p.sp) this.hurt(e, p.dmg * 0.6);
          }
        }
        this.ev.push({ k: 'boom', pid: p.id, x: p.tx, z: p.tz, r: p.sp > 0 ? p.sp : 0.3, g: p.g });
        p.dead = true;
      } else { p.x += dx / d * st; p.z += dz / d * st; }
    }
    this.proj = this.proj.filter(p => !p.dead);
    for (const m of this.mets) {
      if (this.t < m.at) continue;
      for (const e of U) {
        if (!e.alive || e.team === m.team) continue;
        const ex = e.x - m.x, ez = e.z - m.z;
        if (ex * ex + ez * ez < 2.56) this.hurt(e, m.dmg);
      }
      this.ev.push({ k: 'impact', x: m.x, z: m.z }); m.dead = true;
    }
    this.mets = this.mets.filter(m => !m.dead);
    const a0 = this.alive(0), a1 = this.alive(1);
    if (a0 === 0 || a1 === 0 || this.t >= INTRO + LIMIT) this.finish();
  }
  finish() {
    this.done = true;
    const a0 = this.alive(0), a1 = this.alive(1);
    if (a0 && !a1) this.winner = 0;
    else if (a1 && !a0) this.winner = 1;
    else if (!a0 && !a1) this.winner = -1;
    else {                                                  // 시간 초과: 남은 체력 비율 합으로
      let h0 = 0, h1 = 0;
      for (const u of this.units) if (u.alive) { if (u.team === 0) h0 += u.hp / u.max; else h1 += u.hp / u.max; }
      this.winner = Math.abs(h0 - h1) < 1e-6 ? -1 : h0 > h1 ? 0 : 1;
    }
    this.ev.push({ k: 'end', w: this.winner });
  }
}

/* ================= 3D 표시 ================= */
export class BattleView {
  // ctx: { THREE, scene, fishShape, FISH_L, puff(pos, kind), sfx, myTeam, streetZ }
  constructor(ctx, sim) {
    const THREE = ctx.THREE;
    this.c = ctx; this.sim = sim; this.T = THREE;
    this.mir = ctx.myTeam === 0 ? 1 : -1;
    this.g = new THREE.Group(); ctx.scene.add(this.g);
    this.vis = []; this.fx = []; this.proj = new Map(); this.time = 0; this.hitSnd = 0;
    const L = ctx.FISH_L;
    this.geo = {
      body: new THREE.ExtrudeGeometry(ctx.fishShape(L), { depth: 0.045, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 2, curveSegments: 10 }).translate(0, 0, -0.0225),
      eye: new THREE.SphereGeometry(0.018, 8, 6),
      helm: new THREE.SphereGeometry(0.1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      plume: new THREE.BoxGeometry(0.035, 0.09, 0.03),
      sword: new THREE.BoxGeometry(0.035, 0.34, 0.015),
      hilt: new THREE.BoxGeometry(0.1, 0.025, 0.025),
      shield: new THREE.CylinderGeometry(0.1, 0.1, 0.02, 18),
      hat: new THREE.ConeGeometry(0.1, 0.27, 14),
      brim: new THREE.CylinderGeometry(0.15, 0.15, 0.012, 18),
      staff: new THREE.CylinderGeometry(0.012, 0.012, 0.52, 6),
      orb: new THREE.SphereGeometry(0.04, 10, 8),
      ring: new THREE.RingGeometry(0.26, 0.32, 28).rotateX(-Math.PI / 2),
      aura: new THREE.RingGeometry(0.34, 0.46, 32).rotateX(-Math.PI / 2),
      ball: new THREE.SphereGeometry(0.065, 10, 8),
      flash: new THREE.RingGeometry(0.75, 1, 40).rotateX(-Math.PI / 2),
      meteor: new THREE.SphereGeometry(0.35, 16, 12)
    };
    const M = (o) => new THREE.MeshStandardMaterial(o);
    this.mat = {
      bun: M({ color: 0xd99a42, roughness: 0.7 }),
      eye: new THREE.MeshBasicMaterial({ color: 0x1a0f08 }),
      silver: M({ color: 0xd5dbe4, metalness: 0.8, roughness: 0.3 }),
      red: M({ color: 0xd6402c, roughness: 0.6 }),
      wood: M({ color: 0x6b3f1d, roughness: 0.8 }),
      purple: M({ color: 0x6b3fd1, roughness: 0.6 }),
      gold: M({ color: 0xffc531, metalness: 0.7, roughness: 0.3, emissive: 0x553300 }),
      mine: new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.9 }),
      them: new THREE.MeshBasicMaterial({ color: 0x4a8cff, transparent: true, opacity: 0.9 })
    };
    this.labelTex = GRADES.map((n, g) => this.textTex(n, GRADE_COLOR[g], g));
    for (const u of sim.units) this.vis.push(this.makeUnit(u));
  }
  textTex(txt, col, g) {
    const T = this.T, c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const x = c.getContext('2d');
    x.font = 'bold 44px Jua, "Apple SD Gothic Neo", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 8; x.strokeStyle = 'rgba(0,0,0,.75)'; x.strokeText(txt, 64, 34);
    if (g === SSS_RANK) { const gr = x.createLinearGradient(20, 0, 108, 0); ['#ff5e5e', '#ffd35e', '#6bff8a', '#5ec8ff', '#c76bff'].forEach((cc, i) => gr.addColorStop(i / 4, cc)); x.fillStyle = gr; }
    else x.fillStyle = col;
    x.fillText(txt, 64, 34);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }
  makeUnit(u) {
    const T = this.T, G = this.geo, Mt = this.mat;
    const root = new T.Group(), body = new T.Group(); root.add(body);
    const fish = new T.Mesh(G.body, Mt.bun); fish.scale.setScalar(2.3); body.add(fish);
    for (const z of [0.042, -0.042]) { const e = new T.Mesh(G.eye, Mt.eye); e.position.set(-0.22, 0.035, z); body.add(e); }
    const sRank = u.g >= S_RANK;
    if (u.t === 'k') {
      const h = new T.Mesh(G.helm, sRank ? Mt.gold : Mt.silver); h.position.set(-0.16, 0.1, 0); h.scale.set(1.1, 1, 0.75); body.add(h);
      const pl = new T.Mesh(G.plume, Mt.red); pl.position.set(-0.16, 0.22, 0); body.add(pl);
      const sw = new T.Group(); sw.position.set(-0.3, 0.0, 0.075); sw.rotation.z = 0.9; body.add(sw);
      const bl = new T.Mesh(G.sword, Mt.silver); bl.position.y = 0.17; sw.add(bl);
      const hi = new T.Mesh(G.hilt, sRank ? Mt.gold : Mt.wood); sw.add(hi);
      const sh = new T.Mesh(G.shield, sRank ? Mt.gold : Mt.silver); sh.rotation.x = Math.PI / 2; sh.position.set(0.02, -0.03, -0.07); body.add(sh);
    } else {
      const hatM = sRank ? Mt.gold : Mt.purple;
      const br = new T.Mesh(G.brim, hatM); br.position.set(-0.15, 0.135, 0); body.add(br);
      const hat = new T.Mesh(G.hat, hatM); hat.position.set(-0.15, 0.27, 0); hat.rotation.z = 0.25; body.add(hat);
      const st = new T.Mesh(G.staff, Mt.wood); st.position.set(-0.02, 0.0, 0.08); body.add(st);
      const orbM = new T.MeshBasicMaterial({ color: sRank ? GRADE_COLOR[u.g] : 0xb98cff });
      const orb = new T.Mesh(G.orb, orbM); orb.position.set(-0.02, 0.27, 0.08); body.add(orb);
    }
    const mine = u.team === this.c.myTeam;
    const ring = new T.Mesh(G.ring, mine ? Mt.mine : Mt.them); ring.position.y = 0.02; root.add(ring);
    let aura = null;
    if (sRank) {
      aura = new T.Mesh(G.aura, new T.MeshBasicMaterial({ color: u.g === SSS_RANK ? 0xffffff : GRADE_COLOR[u.g], transparent: true, opacity: 0.6, blending: T.AdditiveBlending, depthWrite: false }));
      aura.position.y = 0.03; root.add(aura);
    }
    const lab = new T.Sprite(new T.SpriteMaterial({ map: this.labelTex[u.g], depthWrite: false }));
    lab.scale.set(u.g >= S_RANK ? 0.56 : 0.42, u.g >= S_RANK ? 0.28 : 0.21, 1); lab.position.y = 0.82; root.add(lab);
    const hpBg = new T.Sprite(new T.SpriteMaterial({ color: 0x1a1a1a, depthWrite: false })); hpBg.scale.set(0.46, 0.045, 1); hpBg.position.y = 0.64; root.add(hpBg);
    const hpM = new T.SpriteMaterial({ color: mine ? 0x6ee05a : 0xff6a5a, depthWrite: false });
    const hp = new T.Sprite(hpM); hp.center.set(0, 0.5); hp.scale.set(0.46, 0.045, 1); hp.position.set(-0.23, 0.64, 0.001); root.add(hp);
    const p = this.toWorld(u.x, u.z); root.scale.setScalar(0.001);
    const holder = new T.Group(); holder.scale.setScalar(1.3); holder.position.set(p.x, 0, p.z); holder.add(root);
    root.scale.setScalar(0.001); this.g.add(holder);
    return { u, holder, root, body, hp, aura, lab, born: 0.15 + Math.abs(u.x) * 0.06 + Math.abs(u.z) * 0.1, lunge: 0, dieT: -1, face: 0, hopPh: u.id * 1.7 };
  }
  toWorld(x, z) { return { x: x * this.mir, z: this.c.streetZ + z * this.mir }; }
  addFx(mesh, life, upd) { this.g.add(mesh); this.fx.push({ mesh, life, max: life, upd }); }
  flash(x, z, r, color, life = 0.4) {
    const T = this.T, p = this.toWorld(x, z);
    const m = new T.Mesh(this.geo.flash, new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
    m.position.set(p.x, 0.05, p.z); m.scale.setScalar(r * 0.3);
    this.addFx(m, life, (f, k) => { m.scale.setScalar(r * (0.3 + 0.7 * (1 - k))); m.material.opacity = 0.9 * k; });
  }
  update(dt) {
    const T = this.T, sim = this.sim; this.time += dt; this.hitSnd -= dt;
    // 이벤트 처리
    for (const e of sim.ev) this.onEvent(e);
    sim.ev.length = 0;
    for (const v of this.vis) {
      const u = v.u, p = this.toWorld(u.x, u.z);
      if (v.born > 0) { v.born -= dt; if (v.born <= 0) v.root.scale.setScalar(1); else v.root.scale.setScalar(Math.max(0.001, 1 - v.born * 4)); }
      else if (v.dieT >= 0) {
        v.dieT += dt; const k = Math.max(0.001, 1 - v.dieT / 0.35); v.root.scale.setScalar(k);
        if (v.dieT > 0.35) v.root.visible = false;
      } else if (v.root.scale.x < 1) v.root.scale.setScalar(Math.min(1, v.root.scale.x + dt * 6));
      v.holder.position.x += (p.x - v.holder.position.x) * Math.min(1, dt * 14);
      v.holder.position.z += (p.z - v.holder.position.z) * Math.min(1, dt * 14);
      const fx = u.fx * this.mir, fz = u.fz * this.mir;
      if (fx * fx + fz * fz > 1e-6) {
        const want = Math.atan2(fz, -fx);
        let da = want - v.body.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da));
        v.body.rotation.y += da * Math.min(1, dt * 10);
      }
      const hop = u.alive && (u.mv || sim.done && sim.winner === u.team) ? Math.abs(Math.sin(this.time * 11 + v.hopPh)) * 0.09 : 0;
      v.lunge = Math.max(0, v.lunge - dt * 5);
      v.body.position.set(-Math.cos(v.body.rotation.y) * v.lunge * 0.18, 0.17 + hop, Math.sin(v.body.rotation.y) * v.lunge * 0.18);
      const r = Math.max(0, u.hp / u.max);
      v.hp.scale.x = 0.46 * r;
      v.hp.material.color.setHex(u.team === this.c.myTeam ? (r > 0.35 ? 0x6ee05a : 0xffc531) : (r > 0.35 ? 0xff6a5a : 0xff9a3c));
      if (v.aura) { v.aura.material.opacity = 0.35 + 0.3 * Math.sin(this.time * 5 + v.hopPh); v.aura.rotation.y += dt; }
    }
    for (const [id, m] of this.proj) {
      const pr = sim.proj.find(p => p.id === id);
      if (!pr) continue;
      const p = this.toWorld(pr.x, pr.z);
      m.position.x += (p.x - m.position.x) * Math.min(1, dt * 20);
      m.position.z += (p.z - m.position.z) * Math.min(1, dt * 20);
    }
    this.fx = this.fx.filter(f => {
      f.life -= dt;
      if (f.life <= 0) { this.g.remove(f.mesh); return false; }
      f.upd && f.upd(f, f.life / f.max);
      return true;
    });
  }
  onEvent(e) {
    const T = this.T, sim = this.sim;
    const unitPos = id => { const v = this.vis[id]; return v ? v.holder.position : null; };
    if (e.k === 'slash') {
      const v = this.vis[e.id]; if (v) v.lunge = 1;
      const tu = sim.units[e.tid];
      this.flash(tu.x, tu.z, e.crit ? 0.55 : 0.28, e.crit ? 0xff4a3a : 0xfff2c0, 0.25);
      if (this.hitSnd <= 0) { this.c.sfx.hit && this.c.sfx.hit(e.crit); this.hitSnd = 0.07; }
    } else if (e.k === 'cast') {
      const u = sim.units[e.id], p = this.toWorld(u.x, u.z);
      const col = u.g >= S_RANK ? (u.g === SSS_RANK ? 0xffffff : new T.Color(GRADE_COLOR[u.g]).getHex()) : 0xb98cff;
      const m = new T.Mesh(this.geo.ball, new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false }));
      m.position.set(p.x, 0.4, p.z); if (u.g >= S_RANK) m.scale.setScalar(1.5);
      this.g.add(m); this.proj.set(e.pid, m);
      const v = this.vis[e.id]; if (v) v.lunge = 0.5;
    } else if (e.k === 'boom') {
      const m = this.proj.get(e.pid); if (m) { this.g.remove(m); this.proj.delete(e.pid); }
      const col = e.g >= S_RANK ? (e.g === SSS_RANK ? 0xffffff : new T.Color(GRADE_COLOR[e.g]).getHex()) : 0xb98cff;
      this.flash(e.x, e.z, e.r, col, 0.35);
      if (this.hitSnd <= 0) { this.c.sfx.zap && this.c.sfx.zap(); this.hitSnd = 0.07; }
    } else if (e.k === 'spin') {
      const u = sim.units[e.id];
      this.flash(u.x, u.z, 1.2, 0xbfe3ff, 0.45);
      this.c.sfx.swoosh && this.c.sfx.swoosh();
    } else if (e.k === 'heal') {
      const u = sim.units[e.id]; this.flash(u.x, u.z, 0.45, 0x6bff8a, 0.6);
    } else if (e.k === 'meteor') {
      const p = this.toWorld(e.x, e.z);
      const m = new T.Mesh(this.geo.meteor, new T.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.95 }));
      m.position.set(p.x + 1.5, 5, p.z);
      this.addFx(m, 0.7, (f, k) => { m.position.y = 0.3 + 4.7 * k; m.position.x = p.x + 1.5 * k; m.rotation.x += 0.2; });
      this.c.sfx.whistle && this.c.sfx.whistle();
    } else if (e.k === 'impact') {
      this.flash(e.x, e.z, 1.6, 0xff8a2a, 0.6); this.flash(e.x, e.z, 1.0, 0xffe066, 0.4);
      const p = this.toWorld(e.x, e.z);
      for (let i = 0; i < 6; i++) this.c.puff(new T.Vector3(p.x + (i - 2.5) * 0.25, 0.1, p.z), 'smoke');
      this.c.sfx.boom && this.c.sfx.boom();
    } else if (e.k === 'revive') {
      const u = sim.units[e.id]; this.flash(u.x, u.z, 0.8, 0xffd84a, 0.8);
      this.c.sfx.revive && this.c.sfx.revive();
    } else if (e.k === 'die') {
      const v = this.vis[e.id]; if (v) { v.dieT = 0; const pos = unitPos(e.id); if (pos) this.c.puff(pos.clone().setY(0.3), 'steam'); }
      this.c.sfx.pop && this.c.sfx.pop();
    }
  }
  dispose() { this.c.scene.remove(this.g); }
}
