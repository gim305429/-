// 두 기기를 잇는 연결 계층
// - 기본: PeerJS(WebRTC P2P). 방장이 "접두사+방코드"라는 ID로 서버에 등록하고, 참가자가 그 ID로 접속합니다.
// - 테스트용: 주소 끝에 ?local 을 붙이면 같은 브라우저의 두 탭끼리 BroadcastChannel로 연결합니다.
import { ROOM_PREFIX, TURN_CREDENTIALS_URL } from './config.js';

class Emitter {
  constructor() { this._h = {}; }
  on(t, f) { (this._h[t] ||= []).push(f); return this; }
  emit(t, ...a) { for (const f of this._h[t] || []) { try { f(...a); } catch (e) { console.error(e); } } }
}

export const makeCode = () => String(Math.floor(1000 + Math.random() * 9000));

function errText(e) {
  const t = e && e.type;
  if (t === 'peer-unavailable') return '그 코드의 방이 없어요. 코드가 맞는지, 방장 화면이 켜져 있는지 확인해 주세요 (방장이 다른 앱으로 가면 방이 닫힐 수 있어요)';
  if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') return '연결 서버(PeerJS)에 닿지 못했어요. 잠시 뒤 다시 해 보세요';
  if (t === 'browser-incompatible') return '이 브라우저는 멀티플레이를 지원하지 않아요';
  return '연결 오류' + (t ? ` (${t})` : '');
}
const P2P_FAIL = '방장은 찾았는데 두 기기가 직접 연결되지 않아요. 와이파이가 기기끼리 연결을 막는 경우가 많아요. 한 기기만 모바일 데이터나 핫스팟으로 바꿔서 다시 해 보세요';

// config.js에 TURN_CREDENTIALS_URL이 있으면 릴레이(TURN) 서버 정보를 받아 붙여요
async function withTurn(opts) {
  if (!TURN_CREDENTIALS_URL) return opts;
  try {
    // 4초 안에 못 받으면 중계 없이 그냥 진행 (직접 연결은 그대로 시도)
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

class PeerLink extends Emitter {
  constructor(role, code, opts) {
    super();
    this.role = role; this.code = code; this.conn = null; this.closed = false; this.tries = 0;
    if (typeof window.Peer !== 'function') { setTimeout(() => this.emit('error', 'PeerJS를 불러오지 못했어요')); return; }
    setTimeout(() => { if (!this.peer || !this.peer.open) this.emit('stage', '연결 서버에 접속하는 중…'); });
    withTurn(opts).then(o => {
      if (this.closed) return;
      this.opts = o;
      role === 'host' ? this._host(0) : this._guest();
    });
    // 방장 화면이 잠시 꺼졌다 돌아오면 서버 연결을 되살려요 (같은 방 코드 유지)
    this._vis = () => { if (document.visibilityState === 'visible') this._revive(); };
    document.addEventListener('visibilitychange', this._vis);
    this._keep = setInterval(() => this._revive(), 5000);
  }
  _revive() {
    const p = this.peer;
    if (!this.closed && p && p.disconnected && !p.destroyed) { try { p.reconnect(); } catch (_) {} }
  }
  _host(tries) {
    const code = this.code || makeCode();
    const peer = new window.Peer(ROOM_PREFIX + code, this.opts);
    this.peer = peer;
    peer.on('open', () => { this.code = code; this.emit('open', code); });
    peer.on('connection', c => {
      if (this.conn && this.conn.open) {           // 이미 2명이면 거절
        c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 300); });
        return;
      }
      this._wire(c);
    });
    peer.on('error', e => {
      if (e.type === 'unavailable-id' && tries < 6 && !this.opened) { peer.destroy(); this.code = null; this._host(tries + 1); }
      else if (e.type === 'peer-unavailable') { /* 방장 쪽에선 무시 */ }
      else this.emit('error', errText(e));
    });
    peer.on('open', () => { this.opened = true; });
    peer.on('disconnected', () => this._revive());
  }
  _guest() {
    const peer = new window.Peer(this.opts);
    this.peer = peer;
    peer.on('open', () => { this.emit('stage', '방장을 찾는 중…'); this._attempt(); });
    peer.on('error', e => {
      if (e.type === 'peer-unavailable' || !this.connected) this._fail(errText(e));
    });
    peer.on('disconnected', () => this._revive());
    // 전체 제한 시간: 단계에 따라 원인을 알려줘요
    this._to = setTimeout(() => {
      if (this.connected) return;
      if (!peer.open) this._fail('연결 서버(PeerJS)에 접속이 안 돼요. 인터넷은 되는데도 이러면 서버가 잠시 바쁜 거라, 1~2분 뒤 다시 해 보세요');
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
      // 연결이 막혔거나 너무 오래 걸리면 한 번 더 시도
      if (st === 'failed' || Date.now() - t0 > 9000) {
        clearInterval(this._ice);
        try { c.close(); } catch (_) {}
        if (this.tries < 3) this._attempt(); else this._fail(P2P_FAIL);
      }
    }, 400);
  }
  _fail(msg) {
    if (this._failed || this.connected) return;
    this._failed = true; clearTimeout(this._to); clearInterval(this._ice);
    this.emit('error', msg);
  }
  _wire(c) {
    this.conn = c;
    c.on('open', () => {
      if (this.conn !== c) return;
      clearTimeout(this._to); clearInterval(this._ice); this.emit('peer');
    });
    c.on('data', d => { if (this.conn === c) this.emit('data', d); });
    c.on('close', () => { if (this.conn === c && c.wasOpen) { this.conn = null; if (!this.closed) this.emit('close'); } });
    c.on('open', () => { c.wasOpen = true; });
    c.on('error', e => { if (this.role === 'host' && !c.open) return; if (c.open) this.emit('error', errText(e)); });
  }
  get connected() { return !!(this.conn && this.conn.open); }
  send(o) { if (this.conn && this.conn.open) this.conn.send(o); }
  close() {
    this.closed = true; clearTimeout(this._to); clearInterval(this._ice); clearInterval(this._keep);
    document.removeEventListener('visibilitychange', this._vis);
    try { this.conn && this.conn.close(); } catch (_) {}
    try { this.peer && this.peer.destroy(); } catch (_) {}
  }
}

class LocalLink extends Emitter {
  constructor(role, code) {
    super();
    this.role = role; this.id = Math.random().toString(36).slice(2);
    this.code = code || makeCode(); this.other = null; this.closed = false;
    this.ch = new BroadcastChannel('bbduel-' + this.code);
    this.ch.onmessage = e => {
      const m = e.data;
      if (!m || m.from === this.id) return;
      if (m.k === 'hello' && role === 'host') {
        if (this.other && this.other !== m.from) { this.ch.postMessage({ k: 'd', from: this.id, to: m.from, d: { t: 'full' } }); return; }
        this.other = m.from; this.ch.postMessage({ k: 'welcome', from: this.id, to: m.from }); this.emit('peer');
      } else if (m.k === 'welcome' && m.to === this.id && !this.other) {
        this.other = m.from; clearInterval(this._hi); this.emit('peer');
      } else if (m.k === 'd' && m.from === this.other && (!m.to || m.to === this.id)) {
        this.emit('data', m.d);
      } else if (m.k === 'bye' && m.from === this.other) {
        this.other = null; this.emit('close');
      }
    };
    setTimeout(() => {
      this.emit('open', this.code);
      if (role === 'guest') {
        const hi = () => this.ch.postMessage({ k: 'hello', from: this.id });
        hi(); this._hi = setInterval(hi, 400);
        setTimeout(() => { if (!this.other) { clearInterval(this._hi); this.emit('error', '그 코드의 방이 없어요'); } }, 6000);
      }
    }, 30);
    addEventListener('beforeunload', () => this.close());
  }
  get connected() { return !!this.other; }
  send(d) { if (this.other) this.ch.postMessage({ k: 'd', from: this.id, d }); }
  close() {
    if (this.closed) return; this.closed = true; clearInterval(this._hi);
    try { this.ch.postMessage({ k: 'bye', from: this.id }); this.ch.close(); } catch (_) {}
  }
}

export function createLink(role, code, opts) {
  const local = new URLSearchParams(location.search).has('local');
  return local ? new LocalLink(role, code) : new PeerLink(role, code, opts);
}
