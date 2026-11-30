# 롤링페이퍼 프론트엔드 (React + Vite)

```sh
npm install
npm run dev        # http://localhost:5173, /api 는 http://localhost:8080 으로 전달
npm run build      # dist/ 생성
```

앱은 같은 주소의 `/api`를 호출합니다(CORS 설정 없음). 배포할 때는 `dist/`를 내보내는 웹 서버가 `/api`를 백엔드로 전달해야 합니다.
`npm run dev` / `npm run preview`의 전달 대상은 `API_TARGET`으로 바꿉니다.

## 검사

```sh
npm test                                   # 글자 수, 요청 키, 토큰 갱신, 트리 배치, 네임카드 묶음
(cd ../mutsa-roll && ./gradlew bootJar)    # 백엔드 저장소에서 jar 만들기
npx playwright install webkit chromium     # 처음 한 번
npm run test:e2e                           # 임시 DB로 역할별 전체 흐름 + 공개 리허설
```

E2E는 백엔드 저장소(별도 체크아웃)의 `build/libs/*.jar`, `src/main/resources/schema.sql`, `roster/members.sample.sql`을 씁니다.
백엔드 위치는 기본값이 이 프론트엔드 폴더 옆의 `../mutsa-roll`이고, 다른 곳이면 `BACKEND_DIR`로 지정합니다
(절대 경로, 또는 이 프론트엔드 폴더 기준 상대 경로).

```sh
BACKEND_DIR=/path/to/mutsa-roll npm run test:e2e
```

E2E는 WebKit(iPhone 13, iPhone SE 크기)과 Chromium(Pixel 7) **에뮬레이션**입니다. 실제 iOS Safari·Android Chrome 확인을 대신하지 않습니다.

## 실제 휴대폰으로 리허설

실제 DB가 아닌 **별도 DB**를 씁니다. 샘플 명단은 테스트 계정이므로 실제 DB에 넣지 않습니다.

1. 백엔드 저장소(`../mutsa-roll`) 루트에서 `export DB_PATH=./data/rehearsal` 후, 백엔드의 `roster/README.md`에 있는 `run_sql`로
   `schema.sql`, `roster/members.sample.sql`을 넣습니다.
2. 공개 시각을 앞당겨 서버를 켭니다(예: 20분 뒤).
   ```sh
   JWT_SECRET="$(openssl rand -base64 48)" REVEAL_AT=2026-12-05T20:00:00+09:00 java -jar build/libs/demo-0.0.1-SNAPSHOT.jar
   ```
3. 이 프론트엔드 폴더에서 `npm run build && npm run preview -- --host` 후, 같은 Wi-Fi의 휴대폰에서 표시된 `Network` 주소로 접속합니다.
4. iOS Safari와 Android Chrome 각각에서 아래 계정으로 확인합니다.

| 역할 | 이름 | 입장코드 |
| --- | --- | --- |
| 파트원 | 김민준 | `SAMPLE-8RAF6YUD` |
| 파트 운영진 | 박프론 | `SAMPLE-5XMB2QLS` |
| 대표 (백엔드 파트) | 홍대표 | `SAMPLE-7KQ2M9XA` |

확인 목록(역할마다):

- [ ] 이름과 입장코드로 로그인
- [ ] 네임카드 목록에서 상대 선택 (대표는 '대표' 묶음에 한 번만, 파트와 👑 대표 표시가 함께 보임)
- [ ] 편지지 3개 중 하나와 익명/실명 선택
- [ ] 내용 입력 후 등록 (키보드가 올라온 상태에서도 등록 버튼까지 스크롤되는지)
- [ ] 내가 쓴 롤링페이퍼에서 방금 쓴 글 확인
- [ ] 공개 전 내 트리에는 기다려 달라는 안내와 빈 트리만 보이고, 받은 개수는 어디에도 보이지 않음
- [ ] 공개 시각 후 트리의 카드를 하나씩 눌러 열기
- [ ] 모든 화면에서 가로 스크롤이나 가려진 버튼이 없음
