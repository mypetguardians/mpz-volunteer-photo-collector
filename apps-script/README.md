# Google Apps Script 설정

이 스크립트는 `52bosomi@gmail.com` 계정 권한으로 비공개 Google Drive
폴더에 사진을 저장하고 Google Sheets에 제출 기록을 추가합니다.

## 1. Drive와 Sheet 준비

1. Google Drive에 비공개 폴더 `MPZ_봉사자사진`을 만듭니다.
2. 폴더 URL의 `/folders/` 뒤 값을 복사합니다. 이것이 `ROOT_FOLDER_ID`입니다.
3. 업로드 기록용 Google Sheet를 하나 만듭니다.
4. Sheet URL의 `/d/`와 `/edit` 사이 값을 복사합니다. 이것이
   `SPREADSHEET_ID`입니다.

## 2. Apps Script 프로젝트 생성

1. `52bosomi@gmail.com`으로 [Apps Script](https://script.google.com)에
   로그인합니다.
2. 새 프로젝트를 만들고 `Code.gs` 내용을 이 폴더의 코드로 교체합니다.
3. 프로젝트 설정에서 `appsscript.json` 표시를 활성화하고 이 폴더의
   manifest 내용으로 교체합니다.

## 3. Script Properties 설정

프로젝트 설정의 스크립트 속성에 다음 값을 추가합니다.

| 이름 | 값 |
| --- | --- |
| `ROOT_FOLDER_ID` | 위에서 복사한 Drive 폴더 ID |
| `SPREADSHEET_ID` | 위에서 복사한 Sheet ID |
| `SHARED_SECRET` | 충분히 긴 임의 문자열 |
| `UPLOAD_SESSION_SIGNING_SECRET` | `SHARED_SECRET`과 다른 긴 임의 문자열 |
| `SHEET_NAME` | `업로드기록` |

## 4. 웹 앱 배포

1. **배포 > 새 배포 > 웹 앱**을 선택합니다.
2. 실행 사용자는 **나**로 설정합니다.
3. 액세스 권한은 **모든 사용자**로 설정합니다.
4. Drive와 Sheets 권한을 승인합니다.
5. 배포된 `/exec` URL을 Next.js의 `GOOGLE_APPS_SCRIPT_URL`에 입력합니다.
6. `SHARED_SECRET`과 같은 값을 Next.js의
   `GOOGLE_APPS_SCRIPT_SECRET`에 입력합니다.

## 5. 확인

1. 실제 사진 2장으로 한 번 제출합니다.
2. 제출 폴더의 `original`에 선택한 사진이 모두 있는지 확인합니다. `watermarked` 폴더는 추후 일괄 생성을 위해 비어 있는 상태로 유지됩니다.
3. `업로드기록` 시트에 한 줄이 추가되고 `사진수`가 `2`인지 확인합니다.
4. `_submissions` 시트는 중복 기록 방지를 위해 자동으로 생성되고
   숨김 처리됩니다.

Google 비밀번호는 코드나 환경변수에 입력하지 않습니다. Script Properties,
`.env.local`, 공유 비밀값은 Git에 커밋하거나 채팅으로 공유하지 마세요.
