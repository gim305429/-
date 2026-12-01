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
  fan: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.12), i * 120))
};
