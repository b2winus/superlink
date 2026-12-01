# SuperLink

**이북리더의 밑줄과 손글씨를 옵시디언과 잇는 다리, SuperLink.**
*Link your Supernote reading to your Obsidian vault: highlights, digests, and handwritten notes in one place.*

Supernote에서 읽은 책의 하일라이트·Digest를 Obsidian 노트로 가져오고, Supernote 노트(.note)를 분할 화면에서 볼 수 있게 해 주는 플러그인입니다.

개발: Paul Hong

## 기능

### 1. 하일라이트·Digest 가져오기
- Supernote Digest 백업 파일(`.snbak`)을 읽어 **책마다 노트 하나**를 지정 폴더에 만듭니다.
- 가져오기 전에 **책별 하일라이트 개수와 새 항목 수를 미리 보고** 원하는 책만 고를 수 있습니다.
- **다시 가져오기:** 이미 가져온 하일라이트는 건너뛰고 새 것만 노트 끝에 덧붙입니다. 노트 이름을 바꾸거나 다른 폴더로 옮겨도 `superlink_book` 속성으로 찾아갑니다.
- **중복 합치기:** 기기는 같은 문장을 두 번 저장하는 경우가 많습니다(페이지가 있는 하일라이트 + Digest 카테고리 사본). 이런 항목을 하나로 합쳐 페이지와 카테고리를 모두 살립니다.
- **손글씨 메모**는 저장 방식을 고를 수 있습니다: 이미지 / 텍스트(OCR) / 이미지+텍스트.
  - 이미지는 글씨 부분만 잘라 저장하므로 장당 약 10KB입니다.
  - 텍스트 인식 엔진: **Apple 텍스트 인식**(macOS 13+, 무료·오프라인) 또는 **Claude API**(Anthropic API 키 필요, 한국어 손글씨에 가장 정확).
  - 기기는 Digest 손글씨 메모를 인식해 두지 않기 때문에(.mark 안에 인식 텍스트가 없음) 플러그인이 직접 인식합니다.
  - 읽지 못한 메모는 이미지로 남기며, 엔진 오류(API 키 없음 등)가 나면 그 가져오기의 나머지 메모도 이미지로 저장합니다.
  - 설정의 **인식 테스트** 버튼으로 엔진이 동작하는지 미리 확인할 수 있습니다.
- **Digest 카테고리**는 `#supernote/카테고리` 태그로 붙습니다.
- 기기 안에서 폴더를 옮긴 책도 하나의 책으로 묶습니다.

### 2. 하일라이트 형식 (설정에서 선택)
| 형식 | 모양 |
|---|---|
| 콜아웃 | `> [!quote] p. 17 · 2025-03-18` + 본문 (콜아웃 종류·접기 선택) |
| 인용문 | `> 본문` + `> — p. 17 · 날짜` |
| 일반 텍스트 | 본문 + *p. 17 · 날짜* |
| 사용자 템플릿 | `{{text}} {{page}} {{date}} {{category}} {{comment}} {{handwriting}} {{image}} {{id}}` |

페이지·날짜·카테고리 표시 여부와 날짜 형식도 고를 수 있고, 설정 화면에서 바로 미리 볼 수 있습니다. 사용자 템플릿에서는 손글씨 인식 결과를 `{{handwriting}}`으로 넣을 수 있습니다.

### 폴더·경로 자동 목록
- 하일라이트 폴더와 이미지 폴더는 입력하는 대로 보관소의 폴더 목록이 뜹니다.
- 백업 파일 경로와 Supernote 폴더(데스크톱)는 컴퓨터의 폴더를 따라 들어가며 고를 수 있고, 백업 경로에서는 `.snbak` 파일도 함께 보입니다.
각 하일라이트 앞의 `%% superlink:… %%`는 읽기 모드에서 보이지 않는 표시이며, 다시 가져올 때 중복을 막는 데 쓰입니다. 지우지 마세요.

### 3. Supernote 노트 뷰어
- 명령어 **"Supernote 노트를 분할 화면으로 열기"** → 노트를 검색해 오른쪽 분할 화면에서 엽니다.
- 보관소 안의 `.note` 파일과 설정에서 지정한 **Supernote 폴더**(데스크톱)의 노트를 함께 보여 줍니다.
- 페이지 넘기기(←/→ 키), 너비 맞춤, 인식된 텍스트 보기·복사.
- 보관소의 `.note` 파일을 오른쪽 클릭 → "SuperLink 뷰어로 열기".
- 설정에서 켜면 `.note` 파일을 클릭만 해도 SuperLink로 열립니다. 다른 Supernote 플러그인과 충돌할 수 있어 기본값은 꺼짐입니다.

## 백업 파일(.snbak) 만들기
1. Supernote: 설정 → **System → Backup and Restore** → 오른쪽 위 메뉴 → **Backup**
2. **Digest** 체크 → **Back Up Now**
3. **EXPORT** 폴더에 `Supernote_날짜.snbak` 생성
4. Browse & Access, USB, Dropbox·Supernote Cloud 동기화 등으로 컴퓨터에 옮깁니다.

> 팁: EXPORT 폴더를 Dropbox 등으로 동기화하고 설정의 **백업 파일 경로**를 지정해 두면, 명령어 **"마지막 백업 파일에서 다시 가져오기"** 한 번으로 새 하일라이트만 가져올 수 있습니다.

## 설치
**BRAT으로 설치:** BRAT 플러그인 → "Add Beta plugin" → `b2winus/superlink`

**수동 설치:** [Releases](https://github.com/b2winus/superlink/releases)에서 `main.js`, `manifest.json`, `styles.css`를 받아
`보관소/.obsidian/plugins/superlink/`에 넣고, 설정 → 커뮤니티 플러그인에서 **SuperLink**를 켭니다.

## 개발
```bash
npm install
npm run build   # main.js 생성
npm run dev     # 변경 감시
npm test        # 단위 테스트 (가짜 백업 파일로 파싱·형식·가져오기 검증)
```

`manifest.json`의 버전을 올려 main에 푸시하면 GitHub Actions가 빌드·테스트 후 같은 이름의 태그와 릴리스를 자동으로 만듭니다.

## 알려진 제한
- 키보드로 단 Digest 코멘트는 지원하지만, 현재 백업에는 예시가 없어 실제 기기 데이터로는 아직 검증하지 못했습니다.
- 손글씨 코멘트 중 획이 거의 없는 것(빈 메모)은 이미지가 만들어지지 않습니다.
- 노트 뷰어의 인식 텍스트는 기기에서 해당 노트의 손글씨 인식을 켠 경우에만 나옵니다.
- 경로로 파일 읽기(마지막 백업, Supernote 폴더)는 데스크톱 전용입니다. 모바일에서는 파일 선택 버튼을 쓰세요.

## 감사
`.note`/`.mark` 해석과 렌더링은 Brandon Philips의 [supernote-typescript](https://github.com/philips/supernote-typescript)(Apache-2.0)를 사용합니다.
