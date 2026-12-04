// 여러 기기를 잇는 연결 계층 (방장 1 + 참가자 최대 3)
// - 기본: PeerJS(WebRTC P2P). 방장이 "접두사+방코드" ID로 등록하고, 참가자가 그 ID로 접속합니다.
// - 테스트용: 주소 끝에 ?local 을 붙이면 같은 브라우저의 여러 탭끼리 BroadcastChannel로 연결합니다.
//
// 방장(host) 이벤트: open(code) · join(cid) · data(cid, msg) · leave(cid) · error(text) · stage(text)
// 참가자(guest) 이벤트: open(code) · peer() · data(msg) · close() · error(text) · stage(text)
import { ROOM_PREFIX, TURN_CREDENTIALS_URL, PEER_OPTIONS } from './config.js';

class Emitter {
  constructor() { this._h = {}; }
  on(t, f) { (this._h[t] ||= []).push(f); return this; }
  emit(t, ...a) { for (const f of this._h[t] || []) { try { f(...a); } catch (e) { console.error(e); } } }
}

export const makeCode = () => String(Math.floor(1000 + Math.random() * 9000));

function errText(e) {
  const t = e && e.type;
  if (t === 'peer-unavailable') return '그 코드의 방이 없어요. 코드가 맞는지, 방장 화면이 켜져 있는지 확인해 주세요';
  if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') return '연결 서버(PeerJS)에 닿지 못했어요. 잠시 뒤 다시 해 보세요';
  if (t === 'browser-incompatible') return '이 브라우저는 멀티플레이를 지원하지 않아요';
  return '연결 오류' + (t ? ` (${t})` : '');
}
const P2P_FAIL = '방장은 찾았는데 기기끼리 직접 연결되지 않아요. 한 기기만 모바일 데이터나 핫스팟으로 바꿔서 다시 해 보세요';

async function withTurn(opts) {
  if (!TURN_CREDENTIALS_URL) return opts;
  try {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctl && setTimeout(() => ctl.abort(), 4000);
    const r = await fetch(TURN_CREDENTIALS_URL, ctl ? { signal: ctl.signal } : undefined);
    if (timer) clearTimeout(timer);
    const list = await r.json();
    if (!Array.isArray(list) || !list.length) return opts;
    const base = (opts.config && opts.config.iceServers) || [];
    return { ...opts, config: { ...(opts.config || {}), iceServers: [...base, ...list] } };
  } catch (e) { console.warn('TURN 정보를 못 받았어요', e); return opts; }
}

class PeerBase extends Emitter {
  constructor() {
    super();
    this.closed = false;
    this._vis = () => { if (document.visibilityState === 'visible') this._revive(); };
    document.addEventListener('visibilitychange', this._vis);
    this._keep = setInterval(() => this._revive(), 5000);
  }
  _revive() {
    const p = this.peer;
    if (!this.closed && p && p.disconnected && !p.destroyed) { try { p.reconnect(); } catch (_) {} }
  }
  _shut() {
    this.closed = true; clearInterval(this._keep);
    document.removeEventListener('visibilitychange', this._vis);
  }
}

class PeerHost extends PeerBase {
  constructor() {
    super();
    this.role = 'host'; this.conns = new Map(); this.seq = 0;
    if (typeof window.Peer !== 'function') { setTimeout(() => this.emit('error', 'PeerJS를 불러오지 못했어요')); return; }
    setTimeout(() => { if (!this.peer || !this.peer.open) this.emit('stage', '연결 서버에 접속하는 중…'); });
    withTurn(PEER_OPTIONS).then(o => { if (!this.closed) { this.opts = o; this._start(0); } });
  }
  _start(tries) {
    const code = makeCode();
    const peer = new window.Peer(ROOM_PREFIX + code, this.opts);
    this.peer = peer;
    peer.on('open', () => { if (!this.code) { this.code = code; this.emit('open', code); } });
    peer.on('connection', c => {
      const cid = 'c' + (++this.seq);
      c.on('open', () => { if (this.closed) { c.close(); return; } this.conns.set(cid, c); this.emit('join', cid); });
      c.on('data', d => { if (this.conns.get(cid) === c) this.emit('data', cid, d); });
      c.on('close', () => { if (this.conns.get(cid) === c) { this.conns.delete(cid); this.emit('leave', cid); } });
      c.on('error', () => { /* close 이벤트로 정리돼요 */ });
    });
    peer.on('error', e => {
      if (e.type === 'unavailable-id' && tries < 6 && !this.code) { peer.destroy(); this._start(tries + 1); }
      else if (e.type === 'peer-unavailable') { /* 방장 쪽에선 무시 */ }
      else if (!this.code) this.emit('error', errText(e));
    });
    peer.on('disconnected', () => this._revive());
  }
  send(cid, d) { const c = this.conns.get(cid); if (c && c.open) c.send(d); }
  broadcast(d) { for (const c of this.conns.values()) if (c.open) c.send(d); }
  kick(cid, d) {
    const c = this.conns.get(cid); if (!c) return;
    if (d) { try { c.send(d); } catch (_) {} }
    this.conns.delete(cid);
    setTimeout(() => { try { c.close(); } catch (_) {} }, 400);
  }
  get count() { return this.conns.size; }
  close() {
    this._shut();
    for (const c of this.conns.values()) { try { c.close(); } catch (_) {} }
    this.conns.clear();
    try { this.peer && this.peer.destroy(); } catch (_) {}
  }
}

class PeerGuest extends PeerBase {
  constructor(code) {
    super();
    this.role = 'guest'; this.code = code; this.conn = null; this.tries = 0;
    if (typeof window.Peer !== 'function') { setTimeout(() => this.emit('error', 'PeerJS를 불러오지 못했어요')); return; }
    setTimeout(() => this.emit('stage', '연결 서버에 접속하는 중…'));
    withTurn(PEER_OPTIONS).then(o => { if (!this.closed) { this.opts = o; this._start(); } });
  }
  _start() {
    const peer = new window.Peer(this.opts);
    this.peer = peer;
    peer.on('open', () => { this.emit('open', this.code); this.emit('stage', '방장을 찾는 중…'); this._attempt(); });
    peer.on('error', e => { if (e.type === 'peer-unavailable' || !this.connected) this._fail(errText(e)); });
    peer.on('disconnected', () => this._revive());
    this._to = setTimeout(() => {
      if (this.connected) return;
      if (!peer.open) this._fail('연결 서버(PeerJS)에 접속이 안 돼요. 1~2분 뒤 다시 해 보세요');
      else this._fail(P2P_FAIL);
    }, 25000);
  }
  _attempt() {
    if (this.closed || this.connected) return;
    this.tries++;
    const c = this.peer.connect(ROOM_PREFIX + this.code, { reliable: true });
    this._wire(c);
    this.emit('stage', this.tries > 1 ? `다시 연결해 보는 중… (${this.tries}번째)` : '방장과 직접 연결하는 중…');
    clearInterval(this._ice);
    const t0 = Date.now();
    this._ice = setInterval(() => {
      if (this.closed || c.open) { clearInterval(this._ice); return; }
      const st = c.peerConnection && c.peerConnection.iceConnectionState;
      if (st === 'failed' || Date.now() - t0 > 9000) {
        clearInterval(this._ice);
        try { c.close(); } catch (_) {}
        if (this.tries < 3) this._attempt(); else this._fail(P2P_FAIL);
      }
    }, 400);
  }
  _fail(msg) {
    if (this._failed || this.connected || this.closed) return;
    this._failed = true; clearTimeout(this._to); clearInterval(this._ice);
    this.emit('error', msg);
  }
  _wire(c) {
    this.conn = c;
    c.on('open', () => { if (this.conn !== c) return; c.wasOpen = true; clearTimeout(this._to); clearInterval(this._ice); this.emit('peer'); });
    c.on('data', d => { if (this.conn === c) this.emit('data', d); });
    c.on('close', () => { if (this.conn === c && c.wasOpen) { this.conn = null; if (!this.closed) this.emit('close'); } });
    c.on('error', e => { if (c.open) this.emit('error', errText(e)); });
  }
  get connected() { return !!(this.conn && this.conn.open); }
  send(o) { if (this.conn && this.conn.open) this.conn.send(o); }
  close() {
    this._shut(); clearTimeout(this._to); clearInterval(this._ice);
    try { this.conn && this.conn.close(); } catch (_) {}
    try { this.peer && this.peer.destroy(); } catch (_) {}
  }
}

// ---- 같은 브라우저 탭끼리 테스트용 ----
class LocalHost extends Emitter {
  constructor() {
    super();
    this.role = 'host'; this.id = 'H' + Math.random().toString(36).slice(2); this.code = makeCode();
    this.conns = new Set(); this.closed = false;
    this.ch = new BroadcastChannel('bpilot-' + this.code);
    this.ch.onmessage = e => {
      const m = e.data; if (!m || m.to && m.to !== this.id) return;
      if (m.k === 'hello' && !this.conns.has(m.from)) { this.conns.add(m.from); this.ch.postMessage({ k: 'welcome', from: this.id, to: m.from }); this.emit('join', m.from); }
      else if (m.k === 'd' && this.conns.has(m.from)) this.emit('data', m.from, m.d);
      else if (m.k === 'bye' && this.conns.delete(m.from)) this.emit('leave', m.from);
    };
    setTimeout(() => this.emit('open', this.code), 30);
    this._unload = () => this.close(); addEventListener('beforeunload', this._unload);
  }
  send(cid, d) { if (!this.closed && this.conns.has(cid)) this.ch.postMessage({ k: 'd', from: this.id, to: cid, d }); }
  broadcast(d) { for (const c of this.conns) this.send(c, d); }
  kick(cid, d) { if (d) this.send(cid, d); this.conns.delete(cid); setTimeout(() => { if (!this.closed) this.ch.postMessage({ k: 'bye', from: this.id, to: cid }); }, 200); }
  get count() { return this.conns.size; }
  close() { if (this.closed) return; this.closed = true; for (const c of this.conns) this.ch.postMessage({ k: 'bye', from: this.id, to: c }); this.ch.close(); }
}

class LocalGuest extends Emitter {
  constructor(code) {
    super();
    this.role = 'guest'; this.id = 'G' + Math.random().toString(36).slice(2); this.code = code;
    this.host = null; this.closed = false;
    this.ch = new BroadcastChannel('bpilot-' + code);
    this.ch.onmessage = e => {
      const m = e.data; if (!m || m.to !== this.id) return;
      if (m.k === 'welcome' && !this.host) { this.host = m.from; clearInterval(this._hi); this.emit('peer'); }
      else if (m.k === 'd' && m.from === this.host) this.emit('data', m.d);
      else if (m.k === 'bye' && m.from === this.host) { this.host = null; if (!this.closed) this.emit('close'); }
    };
    setTimeout(() => {
      this.emit('open', code);
      const hi = () => { if (!this.closed) this.ch.postMessage({ k: 'hello', from: this.id }); };
      hi(); this._hi = setInterval(hi, 400);
      setTimeout(() => { if (!this.host && !this.closed) { clearInterval(this._hi); this.emit('error', '그 코드의 방이 없어요'); } }, 6000);
    }, 30);
    this._unload = () => this.close(); addEventListener('beforeunload', this._unload);
  }
  get connected() { return !!this.host; }
  send(d) { if (this.host && !this.closed) this.ch.postMessage({ k: 'd', from: this.id, to: this.host, d }); }
  close() { if (this.closed) return; this.closed = true; clearInterval(this._hi); if (this.host) this.ch.postMessage({ k: 'bye', from: this.id, to: this.host }); this.ch.close(); }
}

export function createHost() {
  return new URLSearchParams(location.search).has('local') ? new LocalHost() : new PeerHost();
}
export function createGuest(code) {
  return new URLSearchParams(location.search).has('local') ? new LocalGuest(code) : new PeerGuest(code);
}
