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
npm test                                   # 글자 수, 요청 키, 토큰 갱신, 트리 배치
(cd .. && ./gradlew bootJar)
npx playwright install webkit chromium     # 처음 한 번
npm run test:e2e                           # 임시 DB로 역할별 전체 흐름 + 공개 리허설
```

E2E는 WebKit(iPhone 13, iPhone SE 크기)과 Chromium(Pixel 7) **에뮬레이션**입니다. 실제 iOS Safari·Android Chrome 확인을 대신하지 않습니다.

## 실제 휴대폰으로 리허설

실제 DB가 아닌 **별도 DB**를 씁니다. 샘플 명단은 테스트 계정이므로 실제 DB에 넣지 않습니다.

1. 저장소 루트에서 `export DB_PATH=./data/rehearsal` 후, [roster/README.md](../roster/README.md)의 `run_sql`로
   `schema.sql`, `roster/members.sample.sql`을 넣습니다.
2. 공개 시각을 앞당겨 서버를 켭니다(예: 20분 뒤).
   ```sh
   JWT_SECRET="$(openssl rand -base64 48)" REVEAL_AT=2026-12-05T20:00:00+09:00 java -jar build/libs/demo-0.0.1-SNAPSHOT.jar
   ```
3. `cd frontend && npm run build && npm run preview -- --host` 후, 같은 Wi-Fi의 휴대폰에서 표시된 `Network` 주소로 접속합니다.
4. iOS Safari와 Android Chrome 각각에서 아래 계정으로 확인합니다.

| 역할 | 이름 | 입장코드 |
| --- | --- | --- |
| 파트원 | 김민준 | `SAMPLE-8RAF6YUD` |
| 파트 운영진 | 박프론 | `SAMPLE-5XMB2QLS` |
| 대표 | 홍대표 | `SAMPLE-7KQ2M9XA` |

확인 목록(역할마다):

- [ ] 이름과 입장코드로 로그인
- [ ] 네임카드 목록에서 상대 선택
- [ ] 편지지 3개 중 하나와 익명/실명 선택
- [ ] 내용 입력 후 등록 (키보드가 올라온 상태에서도 등록 버튼까지 스크롤되는지)
- [ ] 내가 쓴 롤링페이퍼에서 방금 쓴 글 확인
- [ ] 내 트리에서 공개 전 받은 개수 확인
- [ ] 공개 시각 후 트리의 카드를 하나씩 눌러 열기
- [ ] 모든 화면에서 가로 스크롤이나 가려진 버튼이 없음
