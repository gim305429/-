// 멀티플레이 연결 설정
// 기본값은 PeerJS 무료 공개 서버(0.peerjs.com)로 두 기기를 이어 줍니다.
// 회사·학교 와이파이나 일부 모바일 데이터처럼 P2P가 막힌 네트워크에서는
// TURN 서버를 아래 iceServers에 추가하면 연결이 잘 됩니다.
export const PEER_OPTIONS = {
  debug: 0,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
      // { urls: 'turn:내-turn-서버:3478', username: '아이디', credential: '비밀번호' }
    ]
  }
  // 직접 PeerJS 서버를 띄웠다면: host: 'my-peer-server.example.com', port: 443, path: '/', secure: true
};

// 같은 서버를 쓰는 다른 게임과 방 이름이 겹치지 않게 붙이는 접두사
export const ROOM_PREFIX = 'bungeoppang-duel-v1-';
