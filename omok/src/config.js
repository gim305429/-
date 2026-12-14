// 멀티플레이 연결 설정
// 기본값은 PeerJS 무료 공개 서버(0.peerjs.com)로 두 기기를 이어 줍니다. (붕어빵 대결·총알 조종사와 같은 설정)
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
export const ROOM_PREFIX = 'augment-omok-v1-';

// (선택) 릴레이(TURN) 서버: 와이파이가 기기끼리 직접 연결을 막아도 되게 해 줘요.
// Metered(https://www.metered.ca) 무료 계정을 만들고 TURN 앱 이름과 API 키를 넣으면 돼요 (월 20GB 무료).
// 예: 'https://내앱이름.metered.live/api/v1/turn/credentials?apiKey=내API키'
export const TURN_CREDENTIALS_URL = 'https://bungeoppang.metered.live/api/v1/turn/credentials?apiKey=387e025c5a021ac55d07fb06cf54714cefab';
