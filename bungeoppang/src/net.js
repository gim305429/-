// 두 기기를 잇는 연결 계층
// - 기본: PeerJS(WebRTC P2P). 방장이 "접두사+방코드"라는 ID로 서버에 등록하고, 참가자가 그 ID로 접속합니다.
// - 테스트용: 주소 끝에 ?local 을 붙이면 같은 브라우저의 두 탭끼리 BroadcastChannel로 연결합니다.
import { ROOM_PREFIX } from './config.js';

class Emitter {
  constructor() { this._h = {}; }
  on(t, f) { (this._h[t] ||= []).push(f); return this; }
  emit(t, ...a) { for (const f of this._h[t] || []) { try { f(...a); } catch (e) { console.error(e); } } }
}

export const makeCode = () => String(Math.floor(1000 + Math.random() * 9000));

function errText(e) {
  const t = e && e.type;
  if (t === 'peer-unavailable') return '그 코드의 방이 없어요. 코드를 다시 확인해 주세요';
  if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') return '연결 서버에 닿지 못했어요. 인터넷 연결을 확인해 주세요';
  if (t === 'browser-incompatible') return '이 브라우저는 멀티플레이를 지원하지 않아요';
  return '연결 오류' + (t ? ` (${t})` : '');
}

class PeerLink extends Emitter {
  constructor(role, code, opts) {
    super();
    this.role = role; this.code = code; this.opts = opts; this.conn = null; this.closed = false;
    if (typeof window.Peer !== 'function') { setTimeout(() => this.emit('error', 'PeerJS를 불러오지 못했어요')); return; }
    role === 'host' ? this._host(0) : this._guest();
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
      if (e.type === 'unavailable-id' && tries < 6) { peer.destroy(); this.code = null; this._host(tries + 1); }
      else this.emit('error', errText(e));
    });
    peer.on('disconnected', () => { if (!this.closed) { try { peer.reconnect(); } catch (_) {} } });
  }
  _guest() {
    const peer = new window.Peer(this.opts);
    this.peer = peer;
    peer.on('open', () => { this._wire(peer.connect(ROOM_PREFIX + this.code, { reliable: true })); });
    peer.on('error', e => this.emit('error', errText(e)));
    this._to = setTimeout(() => {
      if (!this.conn || !this.conn.open) this.emit('error', '방에 연결하지 못했어요. 코드와 인터넷 연결을 확인해 주세요');
    }, 15000);
  }
  _wire(c) {
    this.conn = c;
    c.on('open', () => { clearTimeout(this._to); this.emit('peer'); });
    c.on('data', d => this.emit('data', d));
    c.on('close', () => { if (this.conn === c) { this.conn = null; if (!this.closed) this.emit('close'); } });
    c.on('error', e => this.emit('error', errText(e)));
  }
  get connected() { return !!(this.conn && this.conn.open); }
  send(o) { if (this.conn && this.conn.open) this.conn.send(o); }
  close() {
    this.closed = true; clearTimeout(this._to);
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
