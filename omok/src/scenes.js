// 배경 장면: 벚꽃 정자 마루를 위에서 내려다본 모습 (pixelcore 도형·재질로 그림, 비트맵 없음)
//   마루 판자, 바둑판, 흑돌·백돌 통, 석등 두 개(실제 조명), 네 귀퉁이 벚꽃
import {
  setFrame, blockoutScene, bakeScene, buildPalette, registerPalette, hexToLinear, withUrlEnv, rampFrom, mixRamps,
  paintSurface, shapePoly, shapeRect, shapeEllipse, shapeBlob, shapeLobes, shapeCurve, shapeOp, shapeEdge,
  formFlat, formPlane, formRound, formRelief, formBevel, formRidged, patternOf, patternSum, massRecipe, stampSet, Z, OCC_CAST,
} from '../lib/pixelcore.min.js';

import { PLAN2 } from './plans.js';
export const W = 480, H = 270;
const NOLAMP = typeof location !== 'undefined' && /nolamp/.test(location.search);
setFrame(W, H);

// ---- ramps: unlit mid-tone albedo, dark → light (light is computed) ----
const R = {
  sky: [0x7eaaea, 0x8fb8f0, 0xa2c4f4, 0xb4d0f6, 0xc6dcf8, 0xd6e6fa],
  cloud: rampFrom([0x8e9cc4, 0xdfe6f6, 0xffffff], 7),
  far: rampFrom([0x7484b8, 0xa6b6de, 0xdce4f6], 6),
  rock: rampFrom([0x343a4c, 0x76829a, 0xc2c8d6], 8),
  green: rampFrom([0x24483a, 0x56906a, 0xb0dca0], 7),
  water: rampFrom([0x8eacdc, 0xd8e8fc, 0xffffff], 5),
  roof: rampFrom([0x18243e, 0x3c5c94, 0x90b2e4], 6),
  red: rampFrom([0x4e1a16, 0xae4c3c, 0xf0a488], 7),
  wood: rampFrom([0x2c1410, 0x8a4636, 0xdc9a76], 9),
  deck: rampFrom([0x3c2024, 0xa46a5c, 0xeab8a6], 9),
  board: rampFrom([0x8a4c26, 0xeeb27a, 0xfff0d0], 9),
  pink: rampFrom([0xc4527e, 0xf6b6d2, 0xfff6fa], 7),
  paper: rampFrom([0xb86418, 0xffcf78, 0xfff8de], 5),
  stone: rampFrom([0x16141c, 0x585e70, 0xccd0dc], 8),
  purple: rampFrom([0x241c3a, 0x5a4a7c, 0xb0a2d2], 6),
  grass: rampFrom([0x1e3a24, 0x4e7e46, 0x9cc888], 6),
};
const SUN = hexToLinear(0xfff2dc).map((c) => c * 1.3), LAMP = hexToLinear(0xffb860).map((c) => c * 1.6);
function palette(name, mats) {
  const lit = mixRamps(mats.map((k) => R[k]), [SUN, LAMP], { fill: [0.16, 0.16, 0.2], steps: 5 });
  registerPalette(name, buildPalette({ ramps: [...Object.values(R), ...lit], colors: [0x0c0a10, 0xffffff] }));
}

// ---- small helpers ----
const pts = (a) => a.flat();
const mat = (ramp, body, o = {}) => ({ ramp, body, ...o });
const relief = (s, o = {}) => formRelief({ shape: s, round: 6, bumps: [[0.05, 4], [0.12, 1.6]], ...o });
function paint(pb, s, form, m, z) { paintSurface(pb, s, form, m, { z }); }
function foliage(pb, list, ramp, z, seed, size = [40, 30]) {
  list.forEach(([x, y, k], i) => {
    const rx = size[0] * 0.5 * k, ry = size[1] * 0.5 * k;
    const sh = shapeEdge(shapeLobes(x, y - ry * 0.6, rx, ry, { n: 9, seed: seed * 31 + i, r: [0.35, 0.62] }), { kind: 'scallop', amp: 1.5, cell: 4, seed: seed + i });
    paintSurface(pb, sh, formRelief({ shape: sh, round: Math.max(4, Math.round(ry * 0.7)), bulge: 0.6, bumps: [[0.08, 5], [0.16, 2]], tilt: [0.7, -0.35] }),
      { ramp, body: 4, vary: 0.2, pattern: patternOf('clumps', { cell: 3, gap: 0.08 }) }, { z: z - i * 0.0004 });
  });
}

// ---- v2: the deck from above ----
export const BOARD2 = { x: 120, y: 15, size: 240 };
function stagesV2(L) {
  return [
    { name: 'deck', paint(ctx) {
      const P = ctx.layers[L.play];
      const d = shapeRect(0, 0, W, H);
      paint(P, d, formFlat(), mat(R.deck, 4, { pattern: patternSum(patternOf('boards', { cell: 12, along: 'u' }), patternOf('grain', {})) }), Z.WALL);
      for (const [x, w] of [[0, 22], [458, 22]]) {
        const g = shapeEdge(shapeRect(x, 0, w, H), { kind: 'scallop', amp: 3, cell: 8, seed: x, sides: x ? 'l' : 'r' });
        paint(P, g, relief(g), mat(R.grass, 3, { pattern: patternOf('clumps', { cell: 3 }) }), Z.WALL - 0.005);
      }
      for (const [cx, cy, r] of [[12, 120, 9], [8, 196, 7], [470, 70, 8], [468, 150, 10], [474, 228, 7]]) { const s = shapeBlob(cx, cy, r, r * 0.8, { seed: cx + cy }); paint(P, s, relief(s), mat(R.stone, 4), Z.WALL - 0.01); }
    } },
    { name: 'board', paint(ctx) {
      const P = ctx.layers[L.play], { x, y, size } = BOARD2;
      const rim = shapeRect(x - 5, y - 5, size + 10, size + 10);
      paint(P, rim, formBevel(rim, { width: 5, profile: 'round' }), mat(R.board, 4, { occ: OCC_CAST }), 0.46);
      const face = shapeRect(x, y, size, size);
      paint(P, face, formFlat(), mat(R.board, 6, { vary: 0, light: { gloss: 0.15 }, occ: OCC_CAST }), 0.455);
      for (const [cx, cy, white] of [[78, 132, 0], [402, 138, 1]]) {
        const b = shapeEllipse(cx, cy, 26, 26); paint(P, b, formRound({ of: 'dome', box: [cx - 26, cy - 26, 52, 52] }), mat(R.wood, 4, { pattern: patternOf('grain', {}), occ: OCC_CAST }), 0.45);
        const inn = shapeEllipse(cx, cy, 19, 19); paint(P, inn, formFlat(), mat(R.wood, 1), 0.445);
        const st = shapeLobes(cx, cy, 15, 15, { n: 9, seed: cx, r: [0.32, 0.5] });
        paint(P, st, relief(st, { bumps: [[0.25, 4]] }), mat(white ? R.cloud : R.stone, white ? 5 : 2, { pattern: patternOf('clumps', { cell: 5, gap: 0.14 }), light: { gloss: 0.5 } }), 0.44);
      }
      for (const [cx, cy] of [[46, 34], [434, 236]]) {
        const s = shapeRect(cx - 18, cy - 18, 36, 36); paint(P, s, formBevel(s, { width: 4, profile: 'bevel' }), mat(R.stone, 4, { occ: OCC_CAST }), 0.44);
        const g = shapeRect(cx - 9, cy - 9, 18, 18); paint(P, g, formFlat(), mat(R.paper, 3, { emis: 110 }), 0.437);
        for (const [a, b, c2] of [[[cx - 14, cy - 14], [cx + 14, cy - 14], [cx, cy]], [[cx + 14, cy - 14], [cx + 14, cy + 14], [cx, cy]], [[cx + 14, cy + 14], [cx - 14, cy + 14], [cx, cy]], [[cx - 14, cy + 14], [cx - 14, cy - 14], [cx, cy]]].slice(0, 2)) { const tr = shapePoly(pts([a, b, c2])); paint(P, tr, formPlane({ origin: c2, pitch: a[1] === b[1] ? 40 : 0, yaw: a[0] === b[0] ? -40 : 0 }), mat(R.stone, 3), 0.434); }
      }
    } },
    { name: 'blossom', paint(ctx) {
      const P = ctx.layers[L.play], z = 0.4;
      foliage(P, [[448, 34, 1.1], [474, 58, 0.9], [420, 14, 0.8]], R.pink, z, 71, [46, 32]);
      foliage(P, [[18, 262, 1], [46, 274, 0.8], [8, 236, 0.7]], R.pink, z, 73, [46, 32]);
      foliage(P, [[12, 22, 0.6]], R.pink, z, 75, [40, 28]);
      foliage(P, [[468, 262, 0.6]], R.pink, z, 77, [40, 28]);
    } },
  ];
}

// ---- a scene factory over a plan's stack and light, with our own stages ----
function makeScene(name, plan, stagesFn, mats, lamps, hooks) {
  const B = blockoutScene(plan, { view: [W, H] });
  palette(name, mats);
  const ENV = withUrlEnv(B.stack.apply({ ...B.env, palette: name, bloom: { halo: 0 }, lights: { dither: 0.02 } }));
  const layers = B.stack.layers, names = layers.map((l) => l.name);
  const L = { z: {} };
  for (const l of layers) { L[l.name] = l.name; L.z[l.name] = l.z; }
  L.sky = names.find((n) => /sky/.test(n)) || names[0];
  L.play = names.find((n) => /play/.test(n)) || names[names.length - 1];
  L.fore = names.find((n) => /fore|near/.test(n));
  for (const n of ['bg1', 'bg2', 'bg3']) if (!L[n]) L[n] = L.play;
  for (const n of ['bg1', 'bg2', 'bg3', 'fore']) if (L.z[n] === undefined) L.z[n] = n === 'fore' ? 0.3 : 0.5;
  let cache = null;
  return (app) => ({
    camera: { x: 0, y: 0 },
    enter() {
      const baked = cache || (cache = bakeScene({ layers, stages: stagesFn(L), view: [W, H], size: [W, H], seed: 7 }));
      app.renderer.setEnvironment(ENV);
      app.renderer.preloadPalette(name);
      app.setLayers(baked);
    },
    render(r) {
      const t = r.time || 0;
      if (!NOLAMP) for (const l of lamps) r.addLight({ ...l, intensity: l.intensity * (1 + 0.06 * Math.round(Math.sin(t * 7 + l.x) * 2) / 2) });
      if (hooks && hooks.render) hooks.render(r, t);
    },
  });
}
export function sceneV2(hooks) {
  return makeScene('v2', PLAN2, stagesV2, ['deck', 'board', 'wood'],
    [{ name: 'lamp1', x: 46, y: 34, color: LAMP, intensity: 1, radius: 110, kind: 'point', important: true },
     { name: 'lamp2', x: 434, y: 236, color: LAMP, intensity: 1, radius: 110, kind: 'point', important: true }], hooks);
}
