---
name: flowledger-workflow
description: FlowLedger(가계부, com.hwetj.flowledger, Expo SDK 58 + SQLite)를 수정할 때 읽는 작업 규칙. DB 스키마, 거래·예산 로직, 비서 제공자(Kotlin/Python 참조), 딥링크, 월세 연동, 빌드 전에 사용.
---

# FlowLedger 작업 규칙
통장 없이 지출·수입만 기록하는 Android 가계부. 데이터는 기기 SQLite(`flowledger.db`)에만 있다. 내부 호환용 기본 통장 하나는 화면·내보내기·비서에 노출하지 않는다.

## 구조
- `src/lib/` 순수 로직(돈·날짜·통계·예산/목표·고정 거래·인사이트·가져오기 `import/`·영수증·월세 동기화 `rentSync`·`leaselog`·백업·업데이트 확인). `__tests__/` 가 이 로직을 덮는다.
- `src/db/` 스키마(`schema.ts`, `schemaV3.ts`)와 `repo.ts`. `src/store.tsx` 전역 상태. `src/app/` 라우트(`(tabs)`, `add`, `insights`, `more/`, `tx/`).
- `modules/assistant-share/` Kotlin 모듈: `AssistantShareProvider`, `LedgerApi`/`LedgerSql`, `SharedDb`, `FlowDbModule`.
- 딥링크 `flowledger://`: `/stats`, `/tx/<id>`, `/list`, `/add?…`. `/add` 는 값만 채우고 저장은 사용자가 한다.

## DB / 비서 제공자 — 가장 위험한 부분
- **앱 JS(`FlowDbModule` ↔ `src/db/native.ts`)와 제공자가 `SharedDb` 의 단일 SQLite 연결을 공유한다.** expo-sqlite 를 다시 쓰거나 두 번째 연결을 열지 않는다 (같은 프로세스·같은 파일에 라이브러리가 둘이면 POSIX 잠금이 풀려 `database disk image is malformed`). WAL 사용 금지, 연결을 닫지 않는다.
- 규칙 변경 순서: ① `docs/provider-sql.md` ② `tests/provider/ledger.py` + 테스트 ③ Kotlin(`LedgerApi.kt`, `LedgerSql.kt`). Kotlin 은 이 환경에서 못 돌리므로 Python 참조 구현이 기준이다.
- 스키마를 바꾸면 `src/db/schema.ts` 와 `tests/provider/schema.py` 를 같이 고친다 (`__tests__/schema-parity.test.ts` 가 공유 테이블 일치를 검사; `receipt_uri` 는 앱 전용 컬럼).
- 제공자: authority `com.hwetj.flowledger.assistant`, 호출자가 `com.hwetj.assistant` 일 때만(그 외 `forbidden`). 메서드 `ping`(DB 안 염)·`query`·`add`(멱등 `req_id`)·`update`·`delete`·`add_rule`·`delete_rule`. DB 파일이 없으면 만들지 않고 `no_db`(앱만 만든다). 앱 잠금은 앱 화면만 보호한다.
- 시작 시 `PRAGMA quick_check` 실패하면 DB 를 `flowledger.db.corrupt-<ms>` 로 **이름만 바꿔 보존**하고 새로 만든다. 손상 파일을 지우지 않는다.
- (참고) 월세 입금은 LeaseLog 스냅샷을 읽어 반영한다 — LeaseLog 쪽 호출자 허용 목록에 `com.hwetj.flowledger` 가 있다.

## 확인 (CI 와 동일)
```bash
npx tsc --noEmit && npx eslint .
for tz in Asia/Seoul America/Los_Angeles UTC; do TZ=$tz npx jest; done
python3 -m pytest tests/provider        # 또는 python3 -m unittest tests.provider.test_provider
```
- 돈·날짜는 시간대 3종에서 모두 통과해야 한다. 금액은 정수 원 단위.
- 빌드: `build-apk.yml`(push/수동, arm64) → Releases `FlowLedger APK #N`. 에뮬레이터 테스트는 `emulator-test.yml`(`test/emulator.sh`, x86_64)이며 불안정할 수 있으니 로그로 원인을 보고 1회만 재실행.

## 커밋 / PR (반드시)
- 작성자는 정회창 / hwet-j (`81364742+hwet-j@users.noreply.github.com`). 로컬 git 설정이 다르면 `-c user.name=정회창 -c user.email=81364742+hwet-j@users.noreply.github.com` 로 지정.
- Claude 표기 금지: Co-Authored-By, 세션 링크, "Generated with" 문구, 모델 이름을 커밋·PR·코드 주석에 넣지 않는다.
- 브랜치 이름에 "claude" 금지. main 에 직접 푸시하지 않고 브랜치 → PR.
- GitHub 는 `gh api` REST 만 사용(GraphQL·`gh pr` 불가). 원격 브랜치 삭제 금지.
- PR 생성: `gh api repos/hwet-j/flowledger/pulls -f title=… -f head=… -f base=main -f body=…`
- CI 실패는 원인 분석 후 수정. 재실행은 1회까지. 테스트를 끄거나 건너뛰지 않는다.
- 사용자가 "머지해줘"라고 할 때만 머지: `gh api -X PUT repos/hwet-j/flowledger/pulls/N/merge -f merge_method=squash -f commit_title=…`
- 머지 후 main 빌드는 머지 커밋의 `head_sha` 로 찾아서 기다린다.

## 응답 방식
- 짧게. 시간은 KST. 확인한 것과 못 한 것을 구분하고, 실기기 확인이 없으면 한 줄로 밝힌다.
- 공식 문서 기준으로 답한다. 개인정보를 외부 서비스로 보내지 않는다.
