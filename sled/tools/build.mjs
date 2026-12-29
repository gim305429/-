// 모델 다시 만들기: node tools/build.mjs
// 필요한 것: npm i three@0.160.0 meshoptimizer (tools 폴더나 상위 폴더 아무 데나)
// tools/sculpt.js의 고해상도 조각을 예산에 맞게 감축하고 양자화해서 js/models.js로 저장한다.
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)), require = createRequire(process.env.MODS ? path.join(process.env.MODS, 'x.js') : import.meta.url);
const THREE = require('three'), { MeshoptSimplifier: MS } = await import(require.resolve('meshoptimizer').replace('.cjs', '.js')); await MS.ready;
const ctx = vm.createContext({ THREE, console, Math, Float32Array, Uint8Array, Uint32Array, Int32Array, Map }); vm.runInContext(['../js/util.js', 'sculpt.js'].map(f => fs.readFileSync(path.join(here, f), 'utf8').replace(/^'use strict';/, '')).join('\n') + '\nglobalThis.PLAN = PLAN;', ctx);
const enc = b => Buffer.from(b.buffer, b.byteOffset, b.byteLength).toString('base64');
function reduce(g, target) {
  const P = new Float32Array(g.attributes.position.array), N = g.attributes.normal.array, C = g.attributes.color.array, M = g.attributes.rm.array, n = P.length / 3; let I = new Uint32Array(g.index.array);
  if (target && I.length / 3 > target) { const A = new Float32Array(n * 10); for (let i = 0; i < n; i++) { A.set([N[i * 3], N[i * 3 + 1], N[i * 3 + 2], ...[0, 1, 2].map(k => Math.sqrt(C[i * 3 + k])), M[i * 4], M[i * 4 + 1], M[i * 4 + 2] / 6, M[i * 4 + 3]], i * 10); }
    let best = null; for (const err of [1, .3, .12, .06, .03, .015, .008, .004]) { const [J] = MS.simplifyWithAttributes(I, P, 3, A, 10, [.35, .35, .35, .9, .9, .9, .15, .15, .3, .05], null, target * 3, err, ['Prune']), t = J.length / 3; if (!best || Math.abs(Math.log((t + 1) / target)) < Math.abs(Math.log((best.length / 3 + 1) / target))) best = J; if (t >= target * .85) break; } I = best; }
  const map = new Map(), J = []; for (const i of I) { if (!map.has(i)) map.set(i, map.size); J.push(map.get(i)); } const K = [...map.keys()], v = K.length, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const i of K) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i * 3 + k]); hi[k] = Math.max(hi[k], P[i * 3 + k]); }
  const p = new Uint16Array(v * 3), q = new Uint8Array(v * 10), cl = x => Math.max(0, Math.min(255, Math.round(x)));
  K.forEach((i, j) => { for (let k = 0; k < 3; k++) { p[j * 3 + k] = Math.round((P[i * 3 + k] - lo[k]) / (hi[k] - lo[k] || 1) * 65535); q[j * 10 + k] = cl((N[i * 3 + k] * .5 + .5) * 255); q[j * 10 + 3 + k] = cl(Math.sqrt(C[i * 3 + k]) * 255); } q[j * 10 + 6] = cl(M[i * 4] * 255); q[j * 10 + 7] = cl(M[i * 4 + 1] * 255); q[j * 10 + 8] = cl(M[i * 4 + 2] / 6 * 255); q[j * 10 + 9] = cl(M[i * 4 + 3] * 255); });
  /* 양자화해서 똑같아진 꼭짓점 합치기 */
  const seen = new Map(), re = [], keep = []; for (let j = 0; j < v; j++) { const k = p.slice(j * 3, j * 3 + 3).join() + '|' + q.slice(j * 10, j * 10 + 10).join(); if (!seen.has(k)) { seen.set(k, keep.length); keep.push(j); } re.push(seen.get(k)); }
  const p2 = new Uint16Array(keep.length * 3), q2 = new Uint8Array(keep.length * 10); keep.forEach((j, i) => { p2.set(p.subarray(j * 3, j * 3 + 3), i * 3); q2.set(q.subarray(j * 10, j * 10 + 10), i * 10); });
  return { tris: J.length / 3, v: keep.length, rec: [[...lo, ...hi].map(x => +x.toFixed(5)), enc(p2), enc(q2), enc(new Uint16Array(J.map(j => re[j])))] };
}
const out = {}, t0 = Date.now(); for (const [name, g, hi, lo] of ctx.PLAN()) { const src = g.index.count / 3, a = reduce(g, hi), b = !lo ? null : lo.attributes ? reduce(lo, 0) : reduce(g, lo); out[name] = [a.rec, b && b.rec]; console.log(name.padEnd(10), String(src).padStart(7), '->', a.tris, b ? '/ ' + b.tris : ''); }
const js = `'use strict';\n/* 자동 생성 파일. 고치려면 tools/sculpt.js를 바꾸고 node tools/build.mjs를 실행한다.\n   이름: [가까이, 멀리], 각각 [경계 상자, 위치(16비트), 법선·색·재질(8비트), 삼각형] */\nconst MODELS = {\n${Object.entries(out).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(',\n')}\n};\n`; fs.writeFileSync(path.join(here, '../js/models.js'), js); console.log('models.js', (js.length / 1024 | 0) + 'KB', (Date.now() - t0) / 1000 + 's');
