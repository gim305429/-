// 멀티플레이 연결 설정
// 기본값은 PeerJS 무료 공개 서버(0.peerjs.com)로 기기들을 이어 줍니다.
// 회사·학교 와이파이나 일부 모바일 데이터처럼 P2P가 막힌 네트워크에서는
// 아래 TURN 서버(릴레이)가 대신 이어 줘요.
export const PEER_OPTIONS = {
  debug: 0,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ]
  }
};

// 같은 PeerJS 서버를 쓰는 다른 게임과 방 이름이 겹치지 않게 붙이는 접두사
export const ROOM_PREFIX = 'bullet-pilot-v1-';

// 한 방 최대 인원 (방장 포함)
export const MAX_PLAYERS = 4;

// (선택) 릴레이(TURN) 서버 정보를 받아 오는 주소. 붕어빵 대결과 같은 Metered 계정을 씁니다.
// 비워 두면('') 직접 연결만 시도해요.
export const TURN_CREDENTIALS_URL = 'https://bungeoppang.metered.live/api/v1/turn/credentials?apiKey=387e025c5a021ac55d07fb06cf54714cefab';
