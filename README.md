# SANTA ♥ ORION 1주년 사이트

## 어떤 파일을 쓰나요
- **embed.html** — 사이트 빌더의 "HTML/코드 임베드" 칸에 **내용 전체를 복사해서 붙여넣기**. (iframe 한 줄짜리 코드라 스크립트가 막히는 임베드 칸에서도 작동, 높이 자동 맞춤)
- **index.html** — 호스팅(GitHub Pages·Netlify 등)에 올려서 직접 열거나 `<iframe src="…/index.html">`로 넣을 때.
- **firestore.rules** — Firebase 콘솔 → Firestore → 규칙에 **전체 덮어쓰기** 붙여넣고 게시. (사진 삭제·묶음 카드 기능에 필요한 규칙이 들어 있어요)

## 수정할 때
- 문구·날짜·프로필·소개서: `config.js`
- 나머지: style.css / fonts.css / 각 .js
- 수정 후 `python3 build.py` → index.html, embed.html 다시 생성
- `dev.html`은 수정 중 미리보기용 (같은 폴더의 css/js를 불러옴)

## 갤러리 사용법
- `+ 사진 추가` → 코드 `1128` → 사진 선택 (여러 장이면 '각각 따로' / '한 카드로 묶기' 선택, 한 카드 최대 10장)
- `+ 사진 추가` → 코드 `1221` → **삭제 모드**: 지울 사진(카드)을 누르고 '지우기'. 끝나면 '끝내기'.
- 코드를 바꾸려면 `config.js`(galleryCode / galleryDeleteCode)와 `firestore.rules`의 숫자를 같이 바꾸세요.
