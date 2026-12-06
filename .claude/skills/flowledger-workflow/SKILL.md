---
name: flowledger-workflow
description: flowledger 앱(Expo, hwet-j 개인 앱 모음 중 하나)을 수정·빌드할 때 읽는 작업 규칙. 코드 변경, 테스트, APK 빌드, 커밋/PR 전에 사용.
---

# flowledger 작업 규칙
- Expo SDK 58 / TypeScript. 로컬 저장은 expo-sqlite, 외부 앱 연동은 `modules/` 의 provider 모듈. 구조는 `README.md`·`docs/` 를 먼저 읽는다.
- 확인: `npm test`, `npm run typecheck`, `npm run lint` (CI 에 에뮬레이터 테스트도 있음). 변경한 동작에는 `__tests__`/`tests` 에 테스트를 추가한다.
- APK 는 `.github/workflows/build-apk.yml` 로 빌드된다. 머지 후 main 빌드를 확인하고, 비서 앱 `all-apps.yml` 로 전체 빌드를 다시 돌린다.
- 비서 앱(com.hwetj.assistant)과 데이터를 주고받는 경우 개인정보(연락처·계좌·메모)를 응답에 넣지 않고, 쓰기는 사용자가 확인하는 폼을 기본으로 한다.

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
