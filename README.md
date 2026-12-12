# 그린하우스노트

실내 식물 입문자를 위한 정보 사이트입니다. 정적 사이트로 만들어졌고, 워드프레스 느낌의 관리자 화면(CMS-lite)이 함께 들어 있습니다.

- 도메인: https://www.mostspot.com
- 별도 서버나 데이터베이스가 필요 없습니다. 생성된 `dist/` 폴더를 정적 호스팅에 올리면 됩니다.
- npm 패키지 설치가 필요 없습니다. Node.js(18 이상)만 있으면 됩니다.

## 실행 방법

```bash
node build.js          # 배포용 사이트 생성 (관리자 /admin/ 제외, 내부 링크 자동 검사 포함)
node build.js --admin  # 관리자 화면까지 포함해 생성
node build.js serve    # 관리자 포함으로 생성한 뒤 http://localhost:4000 에서 미리보기
```

관리자 화면은 데모용이라 기본 빌드(배포용)에는 들어가지 않습니다. `serve`나 `--admin`으로 빌드한 `dist/`는 배포하지 말고, 배포 전에는 `node build.js`로 다시 빌드하세요.

페이지 링크는 `/posts/...`처럼 루트 기준으로 되어 있습니다. 그래서 `dist/index.html`을 더블클릭해 열면 링크가 동작하지 않습니다. 반드시 `node build.js serve` 같은 로컬 서버로 확인하세요.

## 글에 사진 넣기

1. 사진 파일을 `src/assets/images/`에 넣습니다. 파일 이름은 영문·숫자·하이픈으로 짓고(예: `monstera-yellow-leaf.jpg`), 가로 1200px 안팎·300KB 이하로 줄여 두면 페이지가 가볍습니다.
2. 글 본문(`body`)에서 사진이 들어갈 자리에 **한 줄 단독으로** 다음처럼 씁니다. 대괄호 안 문구는 사진 아래 설명(캡션)과 대체 텍스트로 함께 쓰입니다.

   ```
   ![아래 잎 두 장이 노랗게 변한 몬스테라](/assets/images/monstera-yellow-leaf.jpg)
   ```

3. `node build.js`를 실행합니다. 경로가 틀리면 내부 링크 검사에서 알려 줍니다.

## 배포

`dist/` 폴더 전체를 Netlify, Cloudflare Pages, GitHub Pages, Vercel 같은 정적 호스팅에 업로드합니다.

- 404 페이지는 `dist/404.html`입니다.
- `robots.txt`와 `sitemap.xml`은 빌드할 때 자동으로 생성됩니다.
- 공개 페이지의 `<head>`에 Google AdSense 스크립트가 들어 있습니다(`build.js`의 `layout` 함수). 관리자 화면에는 넣지 않았습니다.

## 폴더 구조

```
build.js                 정적 사이트 생성기 (템플릿·SEO 메타·JSON-LD·sitemap·링크 검사·미리보기 서버)
data/
  site.config.js         사이트명, 소개, 운영자, 이메일, 색상, 도메인, 편집 원칙, 관리자 문구
  categories.js          카테고리 5개
  posts.js               일반 정보 글 18개
  columns.js             운영자 칼럼 6개
  pages.js               사이트 소개, 개인정보처리방침, 이용약관, 면책고지 본문
  content.json           (선택) 관리자에서 내보낸 데이터. 있으면 data/*.js 대신 사용
src/
  admin/index.html       관리자 화면
  assets/css/            style.css(공개 사이트), admin.css(관리자)
  assets/js/             site.js(공개 사이트), admin.js(관리자), md.js(마크다운 변환)
  assets/icons/          favicon.svg
dist/                    빌드 결과물 (배포 대상, 직접 수정하지 마세요)
```

생성되는 페이지는 다음과 같습니다.

- 홈
- 카테고리 목록과 카테고리별 상세 페이지 5개
- 전체 글 목록과 글 상세 페이지 18개
- 칼럼 목록과 칼럼 상세 페이지 6개
- 운영자(칼럼 허브), 사이트 소개, 문의
- 개인정보처리방침, 이용약관, 면책고지
- HTML 사이트맵, 404, 관리자(/admin/)

## 수정 위치 요약

| 무엇을 | 어디서 |
|---|---|
| 사이트명·한줄 소개·설명 | `data/site.config.js` → `name`, `tagline`, `description` |
| 색상 | `data/site.config.js` → `colors.main`, `colors.sub` (빌드할 때 모든 페이지에 주입) |
| 이메일 | `data/site.config.js` → `email` |
| 운영자명·소개 | `data/site.config.js` → `owner.name`, `owner.bio`, `owner.intro` |
| 도메인 | `data/site.config.js` → `url` (canonical, OG, sitemap.xml에 사용) |
| 운영 목적·편집 원칙 | `data/site.config.js` → `purpose`, `principles` |
| 카테고리 | `data/categories.js` |
| 일반 글 | `data/posts.js` |
| 칼럼 | `data/columns.js` |
| 소개·정책 페이지 본문 | `data/pages.js` |
| 관리자 기본 문구·데모 비밀번호 | `data/site.config.js` → `admin` |
| 디자인 | `src/assets/css/style.css` (공개 사이트), `admin.css` (관리자) |

수정한 뒤에는 `node build.js`를 다시 실행하세요.

### 글 본문 작성 문법

`body`는 간단한 마크다운으로 씁니다.

- `## 제목`: 섹션 제목이 되고, 목차에 자동으로 들어갑니다.
- `### 소제목`: 섹션 안의 소제목입니다.
- `- 항목`, `1. 항목`: 목록입니다.
- `> 문장`: 팁 상자입니다.
- `**굵게**`: 강조입니다.
- `[링크](/posts/slug/)`: 링크입니다.
- 문단은 빈 줄로 나눕니다.

핵심 요약, 자주 하는 실수, 체크리스트, FAQ, 관련 글은 각각 별도 필드(`keyPoints`, `mistakes`, `checklist`, `faq`, `related`)에 넣습니다.

## 관리자 모드 (/admin/)

> **정적 사이트용 CMS-lite 데모이며, 실제 보안 관리자 시스템이 아닙니다.**
> 실제 인증, 데이터베이스, 권한 관리가 없습니다. 편집 내용은 그 브라우저의 localStorage에만 저장됩니다. 기기나 브라우저가 바뀌거나 브라우저 데이터를 지우면 유지되지 않습니다.

- **로그인**: 데모 비밀번호는 `demo1234`이고, "데모로 바로 들어가기" 버튼도 있습니다. 화면에 비밀번호가 표시되는 데모입니다.
- **메뉴**: 대시보드, 일반 글, 칼럼, 카테고리, 사이트 설정, 데이터 관리(JSON 내보내기·가져오기·초기화)
- **글 편집 항목**: 제목, 슬러그, 요약, 카테고리, 본문, 핵심 요약, 실수, 체크리스트, FAQ, 관련 글, 추천 여부, 발행 상태, 작성일·수정일
  - 미리보기, 저장, 삭제를 할 수 있습니다.
- **칼럼 편집**: 칼럼 메모(관점) 필드가 따로 있습니다. 작성자는 운영자명으로 고정됩니다.

### 편집 내용을 공개 사이트에 반영하기

1. 관리자의 **데이터 관리**에서 `content.json`을 내려받습니다.
2. 받은 파일을 `data/content.json`에 저장합니다.
3. `node build.js`를 실행합니다. `content.json`이 있으면 `data/*.js`보다 우선 적용됩니다.
4. `dist/`를 다시 배포합니다.

### 운영자명 → 칼럼 작성 흐름

1. 푸터, 글 하단 편집자 박스, 홈 운영자 박스, 칼럼 목록의 운영자명 링크를 누르면 `/author/`로 이동합니다.
2. `/author/` 페이지에는 운영자 소개, 운영 목적, 다루는 주제, 편집 원칙, 칼럼 목록, 최근 글이 함께 나옵니다.
3. 상단 안내는 관리자 세션 여부에 따라 달라집니다.
   - 일반 방문자: "운영자가 정리한 칼럼을 읽어보세요"
   - 관리자 세션(`localStorage.ghn_admin_session`)이 있을 때: **"새 칼럼 작성하기"** 버튼이 보입니다.
4. 버튼을 누르면 `/admin/#columns/new`(칼럼 관리 > 새 칼럼 작성)로 이동합니다. 로그인 전이면 로그인 뒤 바로 그 화면이 열립니다.
5. 관리자 세션 중에는 글과 칼럼 상세 페이지에 "관리자에서 이 글 편집" 링크와 상단 관리자 바도 보입니다.

### 확장하려면

`src/assets/js/admin.js`의 `storage` 객체(load, save, clear)가 데이터 저장 계층입니다. 실제 다중 사용자 편집이 필요하면 다음 중 하나로 확장할 수 있습니다.

- 이 부분을 Supabase나 Firebase 호출로 바꾸고, 인증은 해당 서비스의 Auth를 사용합니다.
- Decap CMS 같은 Git 기반 CMS로 `data/content.json`을 커밋하게 하고, 호스팅의 자동 빌드와 연결합니다.

## SEO 구성

- 모든 페이지에 고유한 title, meta description, canonical, Open Graph, Twitter 메타가 들어갑니다.
- 구조화 데이터(JSON-LD)는 페이지 성격에 맞춰 넣습니다.
  - WebSite, Article, BreadcrumbList, FAQPage
  - CollectionPage, ProfilePage, AboutPage, ContactPage
- 화면에 브레드크럼을 표시하고, 같은 내용을 구조화 데이터로도 넣습니다.
- 카테고리 페이지마다 소개 글을 넣어 색인 가능한 페이지로 구성했습니다.
- `sitemap.xml`에는 lastmod가 들어가고, `robots.txt`는 `/admin/`을 차단합니다. 관리자 화면에는 noindex를 걸었습니다.

## 콘텐츠 원칙

- 가짜 후기, 가짜 수치, 가짜 자격, 꾸며 낸 경험담을 쓰지 않습니다.
- 확인이 필요한 내용은 "일반적으로", "입문자 기준"처럼 범위를 밝혀 서술합니다.
- 연락 수단은 이메일뿐이며, 주소나 전화번호는 게시하지 않습니다.
