# 붕어빵 대결 3D

겨울밤 거리에서 마주 보는 두 붕어빵 가게. **3분 동안 붕어빵을 구워 손님에게 더 많이 판 사람이 이깁니다.**
한 기기에 한 명씩, 휴대폰이나 PC 두 대로 실시간 대결을 해요. 혼자 컴퓨터와 연습할 수도 있어요.

- 주소: `https://gim305429.github.io/-/bungeoppang/` (GitHub Pages가 켜져 있을 때)

![게임 화면](docs/screenshot.png)

## 게임 방법

1. **틀 고르기**: 원판 위 무쇠 틀을 탭하면 앞(노란 테두리, 작업 위치)으로 돌아와요. 원판을 옆으로 끌거나 ◀ ▶ 버튼으로도 돌려요.
2. **굽기**: 장대로 열기 → 반죽 → 슈크림이나 팥 → 반죽 → 장대로 닫기
3. **뒤집기**: 불은 아랫면만 익혀요. 틀 위의 막대 두 개가 윗면/아랫면이 익은 정도예요. ↻ 표시가 뜨면 장대로 뒤집어요. 앞에 있는 틀을 탭해도 장대와 같아요.
4. **꺼내기**: 양면이 노릇해지면 꺼내기 버튼으로 보온통에 담아요. 딱 알맞게 구우면 황금 붕어빵(+200원). 너무 오래 두면 새까맣게 타서 버려야 해요.
5. **판매**: 길 가운데 손님 말풍선에 주문(팥·슈크림 개수)이 떠요. 붕어빵이 있으면 말풍선이 초록색이 되고, 탭하면 판매(1개 1,000원)! 손님은 두 가게가 같이 받으니 **먼저 주는 사람이 가져가요**. 빨리 주면 팁 500원.

키보드: `A`/`D` 회전, `Q` 장대, `W` 반죽, `E` 슈크림, `R` 팥, `S`(스페이스) 꺼내기, `F` 판매

## 멀티플레이

1. 한 사람이 **방 만들기** → 4자리 방 코드가 나와요. (초대 링크 복사도 돼요: `…/?room=1234`)
2. 다른 기기에서 같은 주소를 열고 코드를 넣어 **참가**
3. 둘 다 **준비**를 누르면 3초 뒤 시작

서버 없이 돌아가요. [PeerJS](https://peerjs.com) 무료 공개 서버는 두 기기가 서로를 찾을 때만 쓰고, 게임 데이터는 WebRTC로 기기끼리 직접 주고받아요.
방을 만든 쪽(방장)이 손님 등장·남은 시간·누가 먼저 팔았는지를 판정하고, 상대 기기는 그 결과를 받아 화면에 보여줘요.

**연결이 안 될 때**: 회사·학교 와이파이나 일부 모바일 데이터는 P2P 연결을 막아요. 이럴 땐 `src/config.js`에 TURN 서버를 추가하세요.
(무료로 시작하려면 Metered, Cloudflare Calls 같은 TURN 서비스를 쓰면 됩니다.)

## 배포

이 저장소의 GitHub Pages(main 브랜치, `/ (root)`)가 켜져 있으면 `bungeoppang/` 폴더가 그대로 `…/-/bungeoppang/` 주소로 열려요.
빌드 과정이 없는 순수 HTML/JS라 폴더만 떼어 다른 저장소에 올려도 되고, Netlify, Vercel, Cloudflare Pages 같은 다른 정적 호스팅에 올려도 똑같이 돼요.
멀티플레이(WebRTC)는 **https 주소**에서만 동작하는데, GitHub Pages는 기본이 https예요.

## 내 컴퓨터에서 실행

ES 모듈과 3D 모델을 불러오기 때문에 파일을 더블클릭(`file://`)하면 안 열려요. 간단한 웹 서버로 여세요.

```bash
python3 -m http.server 8000
# 또는
npx serve .
```

브라우저에서 `http://localhost:8000` 접속.
**혼자 멀티 테스트**: `http://localhost:8000/?local` 을 탭 두 개로 열면, 인터넷 없이 같은 브라우저 탭끼리 연결돼요. 한 탭에서 방을 만들고 다른 탭에서 그 코드로 참가하면 돼요.

## 폴더 구조

```
index.html        화면 구성(HUD, 버튼, 메뉴·대기실·결과)
style.css         스타일
src/main.js       3D 장면, 게임 규칙, 손님, 컴퓨터 상대, 동기화
src/net.js        연결 계층 (PeerJS / ?local 테스트용 BroadcastChannel)
src/config.js     PeerJS·TURN 서버 설정
src/audio.js      효과음 (Web Audio로 직접 합성)
lib/              three.js r160, GLTFLoader, SkeletonUtils, PeerJS 1.5.4 (CDN 없이 동작하도록 포함)
models/           손님·상대 가게 주인 3D 캐릭터 (.glb) + CREDITS.md
```

## 밸런스 조정

`src/main.js` 맨 위 상수만 바꾸면 돼요.

| 상수 | 기본값 | 뜻 |
|---|---|---|
| `DONE` | 5 | 한 면이 익는 데 걸리는 초 |
| `GOOD` | 8 | 이 시간 안에 꺼내면 황금 붕어빵 |
| `BURN` | 12 | 이 시간을 넘기면 탐 |
| `DUR` | 180 | 한 판 길이(초) |
| `PRICE` | 1000 | 붕어빵 1개 가격 |
| `SLOTS` | 4 | 동시에 서 있을 수 있는 손님 수 |

손님 등장 간격은 `authUpdate()`의 `spawnT`, 참을성은 `spawnCustomer()`의 `max`, 컴퓨터 상대 속도는 `botUpdate()`의 `b.make`(붕어빵 하나 만드는 간격)에서 바꿀 수 있어요.
멀티플레이에서는 방장의 손님 설정이 적용되니, 두 기기가 같은 버전을 쓰도록 하세요.

## 라이선스 · 출처

- 3D 캐릭터: KayKit Adventurers (Kay Lousberg, CC0), Animated Robot (Quaternius, CC0) — 자세한 건 `models/CREDITS.md`
- [three.js](https://threejs.org) (MIT), [PeerJS](https://peerjs.com) (MIT) — 라이선스 원문은 `lib/` 안에 있어요
- 글꼴: Google Fonts의 Jua (SIL Open Font License)
