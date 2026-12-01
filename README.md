# Sunhyeong HQ · 라이브 오피스

이순형 님의 개인 웹 비서실. GitHub Pages에 올리면 폰·PC 브라우저에서 바로 열리는 한 장짜리 사무실입니다.
육아실 · 게임룸 · 개러지 · AI 랩 · 회의실 · 작업실, 여섯 공간이 아이소메트릭 한 층에 펼쳐져 있고,
바드리가 `state.json` 한 파일을 고쳐 올리면 다음 동기화에 화면이 그대로 따라옵니다.

```
index.html                     화면 (한 장)
state.json                     모든 내용 · 바드리가 이 파일을 고칩니다
assets/app.css, app.js         스타일 · 동작 (설정은 app.js 맨 위 CONFIG)
assets/office-iso.webp         아이소메트릭 오피스 이미지 (홈 지도)
assets/rooms/*.webp            방마다의 배너 이미지 (parenting·game·car·ai·meeting·workshop)
.github/workflows/request-sync.yml   회의실 요청(이슈) → state.json 접수
.github/scripts/sync-request.mjs     위 워크플로가 쓰는 스크립트
.nojekyll                      Pages가 파일을 그대로 서빙하도록
```

## 배포 (처음 한 번)

저장소 만들기와 Pages 켜기는 **본인 GitHub 화면에서** 해야 합니다(앱 연결에 `administration`·`pages` 권한이 없습니다).
아래 순서대로 5분이면 끝납니다.

1. https://github.com/new → Repository name `sunhyeong-office` → **Public** → Create repository
   (README는 만들지 않아도 됩니다. 이 폴더를 그대로 올리면 됩니다.)
2. 이 폴더에서 푸시합니다.

   ```bash
   git init -b main
   git add -A
   git commit -m "Sunhyeong HQ 라이브 오피스"
   git remote add origin https://github.com/jeleesus1-ship-it/sunhyeong-office.git
   git push -u origin main
   ```

3. 저장소 → **Settings → Pages** → Source **Deploy from a branch** → Branch **main** / **/(root)** → Save
4. 1~2분 뒤 접속: **https://jeleesus1-ship-it.github.io/sunhyeong-office/**

> Actions로 배포하고 싶다면 Pages Source를 **GitHub Actions**로 바꾸고 `upload-pages-artifact` + `deploy-pages`
> 워크플로를 따로 두면 됩니다. 위처럼 브랜치 배포를 쓰면 워크플로가 필요 없고, `state.json`도 같은 주소에서 바로 서빙됩니다.

### 아이폰 홈 화면에 두기
Safari로 주소를 연 뒤 **공유 → 홈 화면에 추가**. 앱처럼 전체 화면으로 열립니다.

## 데이터가 흐르는 방식

```
바드리 ──(state.json 수정·커밋)──▶ GitHub ──raw.githubusercontent──▶ 대시보드 (45초마다 확인)
                                        ▲
   회의실 "보내기" ──(이슈 생성)──▶ Actions ──(state.json requests 추가)──┘
```

- 화면은 `state.json`만 읽습니다. 서버·DB 계정 없이 지금 바로 동작합니다.
- 네트워크가 끊기면 브라우저에 저장된 마지막 사본을 보여 주고, 상태 배지가 **저장본**으로 바뀝니다.
- 체크 표시·내가 추가한 할 일·요청 초안은 **이 브라우저에만** 저장됩니다(`localStorage`).
  다른 기기와 체크 상태를 맞추려면 체크 결과를 `state.json`의 `done`에 반영하면 됩니다.

### state.json 구조

| 키 | 뜻 |
| --- | --- |
| `version`, `updated_at`, `updated_by` | 화면 상단 표시용. 갱신할 때 같이 올려 주세요 |
| `headline`, `sub`, `chips` | 홈 상단 문구 (`\n`으로 줄바꿈) |
| `members[]` | 함께 쓰는 사람 (지금은 순형 님 한 명) |
| `agenda[]` | `date`, `when`, `title`, `meta`, `room` — D-day는 브라우저가 계산 |
| `rooms[]` | 방. `id`(`parenting`/`game`/`car`/`meeting`/`workshop`), `name`, `icon`, `status`, `tone`, `summary`, `blocks[]` |
| `requests[]` | 요청 기록. `id`, `from`, `at`, `text`, `status`, `reply` |

블록 타입: `rows`(항목/값) · `checklist`(체크리스트) · `note`(한 줄 메모) · `tags` · `feed`(작업 로그) · `compare`(표).

방 상단 배너는 `assets/rooms/<방 id>.webp` 파일입니다. 사진을 바꾸려면 같은 이름으로 덮어쓰면 됩니다.
새 방을 추가하면 `assets/rooms/<id>.webp`가 없을 때 홈 지도 이미지가 대신 쓰입니다.

### 아이콘·방 순서를 바꾸려면
`assets/app.js`의 `SPACES` 배열입니다. `pos`는 지도 위 라벨 위치(%), `icon`은 그 안의 `ICON` 키입니다.

## 확장 자리

- **실시간 채팅 (Firebase)**: `assets/app.js` 맨 위 `CONFIG.realtime`을
  `{ provider: "firebase", firebaseUrl: "https://<프로젝트>-default-rtdb.firebaseio.com/state.json" }`로 바꾸면
  같은 화면이 Firebase REST 주소를 읽습니다. 무료(Spark) 플랜으로 충분하고, 그때는 45초 폴링 대신
  짧은 주기(또는 SSE)로 당길 수 있습니다. 계정 가입이 필요 없는 지금 방식과 분리해 두었습니다.
- **배우자분 피클 초대**: `state.json`의 `members`에 한 줄 추가하면 회의실 '함께 쓰는 사람'에 나타납니다.
  각자의 피클이 회의실에서 요청을 남기면 이슈로 접수되고, 같은 화면을 함께 봅니다.
- **노션 양방향**: 노션 'Sunhyeong HQ'를 원본으로 두고 `state.json`을 생성하는 스크립트를 붙이면 됩니다
  (현재는 바드리가 양쪽에 손으로 맞추는 방식).

## 요청이 접수되는 조건

- 회의실 '보내기'는 제목이 `@바드리 ...`인 이슈를 엽니다. GitHub 화면에서 **Submit new issue**를 눌러야 실제로 접수됩니다.
- `request-sync.yml`은 제목에 `바드리`가 있거나 본문에 `Sunhyeong HQ`가 있는 이슈만 처리합니다.
- 이슈를 닫으면 그 요청 상태가 `완료`로 바뀝니다.
