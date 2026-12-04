// 효과음: 파일 없이 WebAudio로 합성
let ctx = null, master = null, noiseBuf = null, whoosh = null;

export function unlock() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try { ctx = new AC(); } catch (_) { return; }
  master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // 총알 조종 중 바람 소리 (계속 재생, 볼륨만 조절)
  const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 1.2;
  const g = ctx.createGain(); g.gain.value = 0;
  src.connect(bp); bp.connect(g); g.connect(master); src.start();
  whoosh = { g, bp };
}

function env(node, t, a, peak, dec) {
  node.gain.setValueAtTime(0.0001, t);
  node.gain.exponentialRampToValueAtTime(peak, t + a);
  node.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
}
function noise(t, dur, type, freq, q, peak, vol = 1) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); env(g, t, 0.004, peak * vol, dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}
function tone(t, type, f0, f1, dur, peak, vol = 1) {
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain(); env(g, t, 0.005, peak * vol, dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
const ok = () => ctx && ctx.state === 'running';

export function fire(vol = 1) {
  if (!ok()) return; const t = ctx.currentTime;
  noise(t, 0.16, 'lowpass', 2600, 0.7, 0.9, vol);
  tone(t, 'triangle', 180, 50, 0.14, 0.7, vol);
}
export function wall(vol = 1) {
  if (!ok()) return; const t = ctx.currentTime;
  noise(t, 0.09, 'bandpass', 3200, 2, 0.6, vol);
  tone(t, 'square', 900, 300, 0.05, 0.12, vol);
}
export function clash(vol = 1) {
  if (!ok()) return; const t = ctx.currentTime;
  tone(t, 'sine', 2300, 2100, 0.5, 0.35, vol);
  tone(t, 'sine', 3400, 3150, 0.35, 0.22, vol);
  noise(t, 0.12, 'highpass', 4000, 0.7, 0.5, vol);
}
export function kill(vol = 1) {
  if (!ok()) return; const t = ctx.currentTime;
  tone(t, 'sine', 140, 40, 0.35, 0.9, vol);
  noise(t, 0.25, 'lowpass', 900, 0.8, 0.6, vol);
}
export function fizzle(vol = 1) {
  if (!ok()) return; const t = ctx.currentTime;
  noise(t, 0.25, 'bandpass', 1400, 3, 0.25, vol);
}
export function beep() {
  if (!ok()) return; const t = ctx.currentTime;
  tone(t, 'square', 1250, 1250, 0.07, 0.08);
}
export function tick(hi = false) {
  if (!ok()) return; const t = ctx.currentTime;
  tone(t, 'sine', hi ? 1320 : 880, hi ? 1320 : 880, hi ? 0.3 : 0.12, 0.25);
}
export function click() {
  if (!ok()) return; const t = ctx.currentTime;
  tone(t, 'sine', 700, 500, 0.05, 0.12);
}
export function setWhoosh(level, turn = 0) {
  if (!ctx || !whoosh) return;
  const t = ctx.currentTime;
  whoosh.g.gain.setTargetAtTime(level * 0.35, t, 0.06);
  whoosh.bp.frequency.setTargetAtTime(700 + turn * 900, t, 0.08);
}
