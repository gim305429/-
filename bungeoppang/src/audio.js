// 효과음: 파일 없이 Web Audio로 직접 만든 소리
let AC = null;

export function audioInit() {
  try {
    if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
  } catch (e) { AC = null; }
}

function tone(f, d, type = 'sine', v = 0.1, f2) {
  if (!AC) return;
  const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(g).connect(AC.destination);
  o.start(t);
  o.stop(t + d + 0.03);
}

function noise(d, v, fr) {
  if (!AC) return;
  const n = (AC.sampleRate * d) | 0, b = AC.createBuffer(1, n, AC.sampleRate), a = b.getChannelData(0);
  for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = AC.createBufferSource(); s.buffer = b;
  const f = AC.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = fr;
  const g = AC.createGain(); g.gain.value = v;
  s.connect(f).connect(g).connect(AC.destination);
  s.start();
}

export const sfx = {
  tick: () => tone(900, 0.035, 'square', 0.03),
  clank: () => tone(330, 0.08, 'square', 0.06, 180),
  pour: () => noise(0.18, 0.07, 1200),
  flip: () => { tone(260, 0.12, 'triangle', 0.12, 520); noise(0.25, 0.05, 2500); },
  close: () => { tone(200, 0.1, 'square', 0.07, 120); noise(0.4, 0.06, 3000); },
  err: () => tone(150, 0.14, 'sawtooth', 0.06),
  bag: () => { tone(660, 0.06, 'triangle', 0.1); setTimeout(() => tone(990, 0.08, 'triangle', 0.1), 60); },
  cash: () => { tone(1320, 0.08, 'square', 0.05); setTimeout(() => tone(1760, 0.2, 'square', 0.05), 80); },
  lose: () => { tone(420, 0.12, 'triangle', 0.08, 300); setTimeout(() => tone(300, 0.18, 'triangle', 0.08, 200), 120); },
  burn: () => tone(110, 0.3, 'sawtooth', 0.07, 70),
  beep: () => tone(660, 0.1, 'sine', 0.12),
  go: () => tone(990, 0.35, 'triangle', 0.15),
  fan: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.12), i * 120)),
  // 방해 아이템 · 러시 타임
  itemGet: () => [880, 1175, 1568].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'triangle', 0.1), i * 70)),
  freeze: () => { tone(2200, 0.25, 'sine', 0.06, 900); noise(0.35, 0.08, 5000); },
  fire: () => { noise(0.7, 0.14, 300); tone(140, 0.5, 'sawtooth', 0.06, 280); },
  smoke: () => { noise(0.6, 0.1, 600); tone(200, 0.3, 'sine', 0.05, 90); },
  spin: () => { tone(300, 0.5, 'triangle', 0.08, 900); setTimeout(() => tone(900, 0.4, 'triangle', 0.06, 300), 250); },
  spill: () => { noise(0.4, 0.12, 400); tone(240, 0.25, 'sine', 0.07, 80); },
  flipscr: () => { tone(200, 0.15, 'square', 0.06, 600); setTimeout(() => tone(600, 0.2, 'square', 0.06, 200), 150); },
  discount: () => [523, 494, 466, 440].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'sawtooth', 0.05), i * 180)),
  autoflip: () => [784, 988, 1175].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'triangle', 0.09), i * 80)),
  mirror: () => { [1568, 2093, 2637].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sine', 0.07), i * 60)); noise(0.3, 0.04, 6000); },
  rush: () => [659, 784, 988, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.14, 'square', 0.06), i * 90)),
  // 붕어빵 대전
  hit: (crit) => { noise(0.06, crit ? 0.1 : 0.05, 1800); tone(crit ? 220 : 300, 0.06, 'square', 0.04, 120); },
  zap: () => tone(900, 0.08, 'sine', 0.04, 1600),
  swoosh: () => noise(0.25, 0.07, 800),
  whistle: () => tone(1400, 0.6, 'sine', 0.05, 300),
  boom: () => { noise(0.5, 0.15, 200); tone(90, 0.4, 'sawtooth', 0.08, 40); },
  revive: () => [660, 880, 1320].forEach((f, i) => setTimeout(() => tone(f, 0.15, 'triangle', 0.08), i * 70)),
  pop: () => tone(500, 0.07, 'sine', 0.05, 200),
  rank: (lv) => {
    const seq = [[523, 659, 784, 1047], [523, 659, 784, 1047, 1319], [392, 523, 659, 784, 1047, 1319, 1568, 2093]][lv] || [523];
    const gap = lv === 2 ? 70 : 90;
    seq.forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.12), i * gap));
    setTimeout(() => noise(0.6, 0.06, 4000), seq.length * gap);
    if (lv === 2) setTimeout(() => [1047, 1319, 1568, 2093].forEach(f => tone(f, 0.9, 'sine', 0.05)), seq.length * gap + 100);
  }
};
