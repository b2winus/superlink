# SuperLink

[English](README.md) · **한국어** · [中文](README.zh.md)

**이북리더의 밑줄과 손글씨를 옵시디언과 잇는 다리, SuperLink.**
Supernote에서 읽은 책의 Highlight·Digest를 Obsidian 노트로 가져오고, Supernote 노트(.note)를 Obsidian 안에서 펼쳐 볼 수 있게 해 주는 플러그인입니다. Mac·Windows와 iPad·휴대폰에서 모두 쓸 수 있습니다.

화면 언어: 한국어 · English · 中文(简体) (설정 → 언어, 기본은 Obsidian 언어를 따름)

개발: Paul Hong

---

## 설치
SuperLink는 Obsidian 공식 **커뮤니티 플러그인** 목록에 등록되어 있습니다.

1. 설정 → **커뮤니티 플러그인** → 제한 모드가 켜져 있으면 끄기
2. **탐색** → **SuperLink** 검색 → **설치** → **활성화**

[obsidian://show-plugin?id=superlink](obsidian://show-plugin?id=superlink)를 열면 플러그인 페이지로 바로 갑니다. 업데이트는 설정 → 커뮤니티 플러그인 → **업데이트 확인**으로 받습니다.

iPad·휴대폰에서도 똑같이 설치합니다. Obsidian 1.7.2 이상이 필요합니다.

<details>
<summary>다른 설치 방법 (베타 버전, 수동 설치)</summary>

- **BRAT** (목록에 올라가기 전 버전을 미리 써 볼 때): BRAT 플러그인 → "Add Beta plugin" → `b2winus/superlink`
- **수동:** [Releases](https://github.com/b2winus/superlink/releases)에서 `main.js`, `manifest.json`, `styles.css`를 받아 `보관소/.obsidian/plugins/superlink/`에 넣고, 설정 → 커뮤니티 플러그인에서 **SuperLink**를 켭니다.

</details>

---

## 시작하기: Supernote 폴더 정하기

SuperLink는 **Supernote 폴더** 하나를 기준으로 움직입니다. Supernote 기기의 `Note`, `Document`, `EXPORT` 폴더가 동기화되는 곳입니다. 노트 목록은 이 폴더에서 만들고, Highlight 백업(`.snbak`)도 이 폴더에서 찾습니다.

설정 → SuperLink → **Supernote 폴더**에서 위치를 고릅니다.

| 위치 | 쓸 수 있는 기기 | 언제 |
|---|---|---|
| **보관소 안** | 모든 기기 | Supernote 파일을 보관소 안 폴더(예: `Supernote/`)에 넣어 둘 때 |
| **보관소 밖** | 데스크톱 | Dropbox·Supernote Partner 등이 컴퓨터의 다른 곳에 동기화할 때 |

사용하는 기기에 따라 아래 중 하나를 따라 하세요.

### A. Mac(또는 Windows)에서만 쓸 때
1. 위치: **보관소 밖**
2. 보관소 밖 폴더: Supernote가 동기화되는 폴더를 지정합니다. 경로를 입력하면 폴더 목록이 자동으로 뜹니다.
   - Dropbox 연동: 예) `~/Dropbox/Supernote` (기기 설정에서 Dropbox 동기화를 켠 경우)
   - Supernote Partner 앱: Partner 앱에서 정한 동기화 폴더
   - USB/Browse & Access로 직접 복사한 폴더도 됩니다.

### B. Mac과 iPad를 함께 쓸 때 (추천)
보관소는 Obsidian Sync나 iCloud로 두 기기에 동기화되고 있어야 합니다.

**Mac에서**
1. 위치: **보관소 밖**, 보관소 밖 폴더: A와 같이 지정
2. 보관소 안 폴더: 예) `Supernote`
3. **보관소 안 폴더로 복사 (iPad·휴대폰용)** 켜기
   - Mac의 SuperLink가 5분마다 새로 생기거나 바뀐 `.note`·`.snbak`을 보관소 안 폴더로 복사합니다. 한 방향 복사이며 아무것도 지우지 않습니다.
   - "지금 복사" 버튼이나 명령어 **"Supernote 폴더를 보관소로 복사"**로 바로 복사할 수도 있습니다.
4. Obsidian Sync를 쓴다면 설정 → 동기화 → **"기타 모든 파일 유형 동기화"**를 켜야 `.note`·`.snbak` 파일이 iPad로 넘어갑니다. (iCloud 보관소는 따로 할 것이 없습니다.)

**iPad에서**
- 플러그인 설정이 Mac과 함께 동기화된다면(iCloud 보관소, 또는 Obsidian Sync에서 플러그인 설정 동기화를 켠 경우) 따로 할 일은 없습니다. iPad는 보관소 밖 폴더를 읽을 수 없어 자동으로 **보관소 안 폴더**(`Supernote`)를 씁니다.
- 설정이 동기화되지 않는다면 iPad에서 위치를 **보관소 안**, 폴더를 `Supernote`로 지정하세요.

### C. iPad(또는 휴대폰)만 쓸 때
1. 위치: **보관소 안**, 폴더: 예) `Supernote`
2. Supernote 파일을 그 폴더에 넣습니다. 예를 들어 파일 앱에서 Supernote Cloud·Dropbox의 파일을 보관소의 `Supernote` 폴더로 복사합니다.
3. Highlight 백업은 이 폴더에 넣어도 되고, 가져올 때 파일 앱에서 직접 골라도 됩니다.

---

## Highlight·Digest 가져오기

### 1. 기기에서 백업 만들기
1. Supernote: 설정 → **System → Backup and Restore** → 오른쪽 위 메뉴 → **Backup**
2. **Digest** 체크 → **Back Up Now**
3. **EXPORT** 폴더에 `Supernote_날짜.snbak`이 생깁니다. 동기화를 켜 두었다면 Supernote 폴더로 자동으로 넘어옵니다.

### 2. Obsidian에서 가져오기
- 리본의 SuperLink 아이콘을 **오른쪽 클릭 → Highlight 가져오기**, 또는 명령어 **"Supernote 백업(.snbak)에서 Highlight 가져오기"**
  - **찾은 백업** 목록에 Supernote 폴더와 보관소의 백업이 최신순으로 나옵니다. "가져오기"를 누르세요.
  - 목록에 없으면 **".snbak 파일 선택…"**으로 아무 곳의 파일이나 고릅니다 (iPad에서는 파일 앱이 열림).
- 명령어 **"가장 최근 백업에서 가져오기"**는 가장 새 백업을 바로 엽니다.
- 책 목록에서 책별 Highlight 수와 **새 항목 수**를 보고, 가져올 책을 고른 뒤 가져옵니다.

### Highlight가 들어가는 곳: Bookdrop 책 노트
[Bookdrop](https://github.com/b2winus/bookdrop)으로 만든 책 노트가 있으면, Highlight는 **그 책 노트의 `## Highlights` › `### Supernote`** 아래에 들어갑니다. [ExCalibre](https://github.com/b2winus/excalibre)도 같은 `## Highlights` 섹션의 `### Calibre` 아래에 쓰므로, 책 정보·독서 기록·인용·모든 기기의 Highlight가 한 노트에 모입니다.

```markdown
## Highlights
### Supernote
> [!quote] p. 17 · 2025-03-18 #supernote
> 기기에서 친 문장
### Calibre
#### 1장. …
> [!quote] 2025-04-02 #calibre
> Calibre에서 친 문장
## 메모
```

책 노트는 이 순서로 찾습니다.
1. 이미 연결된 노트 (`superlink_book` 속성)
2. **Calibre ID** — Calibre에서 Supernote로 보낸 EPUB에는 Calibre의 책 ID가 들어 있어 정확히 찾습니다
3. **ISBN** — EPUB 안의 ISBN, 또는 파일 이름에 있는 ISBN
4. **같은 제목** — 띄어쓰기·문장부호를 무시하고 제목이 같은 책 노트가 하나뿐일 때

- Calibre ID와 ISBN은 Supernote 폴더(또는 보관소)에 있는 **실제 EPUB 파일**에서 읽습니다. Supernote 폴더에 `Document` 폴더가 동기화되어 있어야 합니다.
- 제목이 비슷하기만 한 노트는 자동으로 쓰지 않고 "책 노트 ‘…’일까요? [연결]"로 물어봅니다.
- 가져오기 창에서 책마다 들어갈 곳(→ 책 노트 이름과 찾은 방법)이 보이고, **바꾸기…**로 다른 책 노트, 별도 SuperLink 노트, 가져오지 않기 중에서 고를 수 있습니다.
- SuperLink는 `### Supernote` 소제목 안에만 쓰고, 노트의 나머지(인용·메모·Bookdrop 속성)는 건드리지 않습니다. 속성은 `superlink_book`, `highlights_supernote`(Highlight 수)만 쓰고, 노트에 `calibre_uuid`가 없으면 채워 둡니다.
- 새 `## Highlights` 섹션은 Bookdrop의 `## 메모` 바로 위에 만듭니다. 그래서 책 노트는 인용 → Highlight → 메모 순서로 정리됩니다.
- 예전 버전이 만든 `## Supernote Highlights` 섹션은 다음 가져오기 때 `## Highlights` › `### Supernote`로 자동으로 옮겨집니다.
- **책 노트가 없는 책:** Bookdrop 0.7 이상이 켜져 있으면 가져오기 창에 **Bookdrop으로 책 노트 만들기**가 나옵니다(**바꾸기…** 목록에도 있음). ISBN이 있으면 바로 찾아 만들고, 없으면 제목이 들어간 Bookdrop 검색 창이 열립니다. 새 책 노트에는 Calibre ID도 저장됩니다.
- **읽는 중으로:** 책 노트에 Highlight가 새로 들어가면 Bookdrop에 알려, ‘읽기 전’인 책은 ‘읽는 중’이 됩니다 (Bookdrop 설정에서 끌 수 있음).
- Bookdrop이 없거나 꺼져 있으면, 책 노트가 없는 책은 지금처럼 Highlight 폴더에 **SuperLink 노트**를 따로 만듭니다 (EPUB에서 읽은 저자·ISBN·Calibre ID도 함께 저장).
- 설정 → **Highlight를 넣을 곳**에서 "항상 별도의 SuperLink 노트에"로 바꿀 수 있고, 섹션 제목·소제목·출처 태그(기본 `#supernote`, 비우면 없음)도 바꿀 수 있습니다.
- 예전에 SuperLink 노트로 가져온 책이 Bookdrop 노트와 연결되면, Highlight 전체가 책 노트로 새로 들어갑니다. 예전 SuperLink 노트는 지우지 않으니 확인 후 직접 지워 주세요.

### 가져오면 이렇게 됩니다
- **다시 가져오기:** 이미 가져온 Highlight는 건너뛰고 새 것만 붙입니다. 노트 이름을 바꾸거나 옮겨도 `superlink_book` 속성으로 찾아갑니다.
- **중복 합치기:** 기기가 같은 문장을 두 번 저장한 경우(페이지가 있는 Highlight + Digest 카테고리 사본) 하나로 합쳐 페이지와 카테고리를 모두 살립니다.
- **Digest 카테고리**는 `#supernote/카테고리` 태그로 붙습니다.
- **손글씨 메모**는 이미지 / 텍스트(OCR) / 이미지+텍스트 중 고를 수 있습니다.
  - 이미지는 글씨 부분만 잘라 저장해 장당 약 10KB입니다.
  - 텍스트 인식: **Apple 텍스트 인식**(macOS 13+, 무료·오프라인, Mac 전용) 또는 **Claude API**(Anthropic API 키 필요, 모든 기기, 한국어 손글씨에 가장 정확).
  - 읽지 못한 메모는 이미지로 남깁니다. 설정의 **인식 테스트**로 엔진을 미리 확인하세요.
- 각 Highlight 첫 줄 끝의 `%%sl:…%%`는 읽기 모드와 실시간 미리보기에서 보이지 않는 짧은 표시로, 다시 가져올 때 중복을 막는 데 쓰입니다. 지우면 그 Highlight가 다시 들어오니 남겨 두세요. 예전 버전의 `%% superlink:… %%` 표시도 그대로 알아봅니다.

### Highlight 형식 (설정에서 선택)
| 형식 | 모양 |
|---|---|
| 콜아웃 | `> [!quote] p. 17 · 2025-03-18` + 본문 (콜아웃 종류·접기 선택) |
| 인용문 | `> 본문` + `> — p. 17 · 날짜` |
| 일반 텍스트 | 본문 + *p. 17 · 날짜* |
| 사용자 템플릿 | `{{text}} {{page}} {{date}} {{tag}} {{category}} {{comment}} {{handwriting}} {{image}} {{id}}` |

페이지·날짜·카테고리 표시 여부와 날짜 형식도 고를 수 있고, 설정 화면에서 바로 미리 볼 수 있습니다.

---

## Supernote 노트 보기

### 노트 목록
- 리본의 SuperLink 아이콘을 **클릭**하거나 명령어 **"Supernote 노트 목록 열기"** → 왼쪽 사이드바에 목록이 열립니다.
- **Supernote 폴더**의 노트와 보관소의 다른 `.note` 파일을 폴더 구조대로 보여 줍니다. 검색과 정렬(최근 수정순·이름순)을 할 수 있습니다.
- 노트를 누르면 열려 있는 뷰어에서, 없으면 오른쪽 분할 화면에서 엽니다. Cmd/Ctrl+클릭은 새 분할 화면.
- 명령어 **"Supernote 노트를 분할 화면으로 열기"**로 검색해서 열 수도 있습니다.

> **리본 아이콘은 하나입니다.** 클릭하면 노트 목록이 열리고, 오른쪽 클릭하면 노트 목록 · 노트 열기 · Highlight 가져오기 · 최근 백업에서 가져오기 · 폴더 복사 · 설정 메뉴가 나옵니다. 클릭했을 때 할 일은 **설정 → 리본 아이콘 클릭**에서 바꿀 수 있습니다 (오른쪽 클릭이 없는 iPad·휴대폰에서는 "메뉴 보기"를 고르면 탭 한 번으로 메뉴가 열립니다).

### 뷰어
| 기능 | 사용법 |
|---|---|
| 페이지 넘기기 | ◀ ▶ 버튼, ←/→ 키 |
| 페이지·목차 패널 | 왼쪽 패널 버튼. 썸네일, 그리고 Supernote에서 지정한 **제목**(손글씨 그대로)과 **별표 키워드**로 만든 목차 |
| 확대·축소 | − / + 버튼, Cmd/Ctrl+휠, Cmd/Ctrl +/−/0. 배율 표시를 누르면 너비 맞춤 |
| 노트 속 링크 | Supernote에서 만든 링크를 누르면 같은 노트의 페이지, 다른 노트(의 페이지), 웹, 보관소의 문서로 이동. **뒤로** 버튼·Alt+←로 복귀 |
| 인식된 텍스트 | T 버튼으로 보기, 복사 버튼으로 복사 (기기에서 손글씨 인식을 켠 노트) |
| 노트에 넣기 | 마지막으로 편집하던 마크다운 노트의 커서 위치에 인식 텍스트·페이지 이미지·둘 다를 넣고 "— 노트 이름, p.3" 출처를 붙임 |
| 다크 모드 | 어두운 테마에서 페이지 색 반전 (테마 따라가기 / 항상 / 사용 안 함) |
| 자동 새로고침 | 동기화로 노트가 바뀌면 보던 페이지 그대로 다시 그림 |

보관소의 `.note` 파일을 오른쪽 클릭 → "SuperLink 뷰어로 열기"도 됩니다. 설정에서 켜면 `.note` 파일 클릭만으로 열립니다 (다른 Supernote 플러그인과 충돌할 수 있어 기본값은 꺼짐).

---

## 기기별로 되는 것

| 기능 | Mac·Windows | iPad·휴대폰 |
|---|---|---|
| 보관소 안 Supernote 폴더 | ✓ | ✓ |
| 보관소 밖 Supernote 폴더 | ✓ | — (보관소 안 폴더를 대신 씀) |
| 보관소로 복사(미러링) | ✓ | — |
| 백업 가져오기 (찾은 백업 / 파일 선택) | ✓ | ✓ |
| 손글씨 인식: Apple | Mac만 | — |
| 손글씨 인식: Claude API | ✓ | ✓ |
| 노트 뷰어·목록·링크·노트에 넣기 | ✓ | ✓ |

---

## SuperLink가 접근하는 것
SuperLink는 사용자가 켠 기능에서만, 그리고 데스크톱에서만 보관소 밖에 접근합니다.
- **보관소 밖 파일** (Node.js `fs`): "보관소 밖"으로 지정한 Supernote 폴더에서 `.note`, `.snbak`, EPUB 파일을 읽고, 복사(미러링)를 켜면 보관소로 복사합니다. 그 폴더의 파일을 지우거나 고치지 않습니다.
- **시스템 명령 실행** (`child_process`): 손글씨 메모의 **Apple 텍스트 인식**에만 씁니다. macOS에 들어 있는 `/usr/bin/osascript`로 Vision 프레임워크를 부르는 작은 스크립트를 실행합니다. 이미지만 저장하거나 Claude API를 고르면 쓰지 않습니다.
- **네트워크**: 손글씨 인식에 Claude API를 고르고 직접 API 키를 넣었을 때만 `api.anthropic.com`에 연결합니다.
- **클립보드**: 뷰어에서 복사 버튼을 눌렀을 때만 씁니다.

iPad·휴대폰에서는 위의 앞 두 가지가 없고, 보관소 안 파일만 다룹니다.

## 알려진 제한
- 키보드로 단 Digest 코멘트는 지원하지만, 실제 기기 데이터로는 아직 검증하지 못했습니다.
- 노트 뷰어의 인식 텍스트는 기기에서 해당 노트의 손글씨 인식을 켠 경우에만 나옵니다.
- 보관소로 복사하는 `.note` 파일은 Obsidian Sync 용량을 차지합니다 (노트 하나에 보통 수백 KB~수 MB).

## 개발
```bash
npm install
npm run build   # main.js 생성
npm run dev     # 변경 감시
npm test        # 단위 테스트
npm run lint    # Obsidian 커뮤니티 심사와 같은 규칙으로 검사
```
`manifest.json`의 버전을 올려 main에 푸시하면 GitHub Actions가 빌드·테스트 후 같은 이름의 태그와 릴리스를 자동으로 만듭니다.

## 감사
`.note`/`.mark` 해석과 렌더링은 Brandon Philips의 [supernote-typescript](https://github.com/philips/supernote-typescript)(Apache-2.0)를 사용합니다.
