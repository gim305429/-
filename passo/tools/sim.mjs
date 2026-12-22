// 화면 없이 자동 운전으로 완주되는지 확인한다: npm test
import {Drive, autopilot, SHOW} from '../src/drive.js';
import {M} from '../src/route.js';
let failed = 0;
for (const o of [{ay: 13}, {ay: 12, digital: 1}, {ay: 16, drift: 1, digital: 1}, {ay: 20, drift: 1, digital: 1, boost: 1}]) {
  const label = [o.digital ? '키보드' : '패드', o.drift ? '드리프트' : '', o.boost ? '부스터' : ''].filter(Boolean).join(' + ');
  const d = new Drive();
  let t = 0, hits = 0, last = 0, top = 0;
  while (t < 200 && d.s < M.arch) {
    d.step(1 / 120, autopilot(d, o));
    t += 1 / 120;
    if (d.hit > .14 && last <= .14) hits++;
    last = d.hit;
    top = Math.max(top, d.v);
  }
  const ok = d.s >= M.arch && Number.isFinite(d.x);
  if (!ok) failed++;
  console.log(ok ? '완주' : '실패', label, t.toFixed(2) + '초', '벽 충돌 ' + hits + '회', '최고 ' + Math.round(top * 3.6 * SHOW) + 'km/h');
}
process.exit(failed ? 1 : 0);
