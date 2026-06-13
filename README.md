# MPZ Volunteer Photo Collector

보호센터 봉사자가 로그인 없이 사진을 보내면 Google Drive와 Google Sheets에
정리하는 모바일 우선 Next.js MVP입니다.

## 주요 기능

- `/photo-upload` 한 페이지
- 사진 1-10장 동시 선택
- 원본 입력 파일 장당 최대 15MB
- JPEG, PNG, WebP, HEIC/HEIF 지원
- 브라우저에서 긴 변 최대 3000px, JPEG 85%부터 적응형 최적화
- 최적화본과 우측 하단 워터마크본을 모두 저장
- 다음 사진을 미리 처리하고 저장본은 최대 2개까지 병렬 업로드
- 실패한 개별 저장 작업은 최대 2회 자동 재시도
- Google Sheets에 완료된 제출만 한 줄 기록
- 로그인, DB, 관리자 페이지 없음

## 로컬 실행

Node.js 20.19 이상이 필요합니다.

```bash
npm install
cp .env.example .env.local
npm run dev
```

브라우저에서 `http://localhost:3000/photo-upload`를 엽니다.

Google 연동 전에도 화면과 클라이언트 검증을 확인할 수 있습니다. 실제
업로드를 테스트하려면 [Apps Script 설정](apps-script/README.md)을 먼저
완료해야 합니다.

## 환경변수

```dotenv
GOOGLE_APPS_SCRIPT_URL=https://script.google.com/macros/s/DEPLOYMENT_ID/exec
GOOGLE_APPS_SCRIPT_SECRET=replace-with-a-long-random-secret
```

- `GOOGLE_APPS_SCRIPT_URL`: 배포된 Apps Script의 `/exec` URL
- `GOOGLE_APPS_SCRIPT_SECRET`: Apps Script `SHARED_SECRET`과 같은 값

두 값 모두 서버에서만 사용하며 `NEXT_PUBLIC_` 접두사를 붙이지 않습니다.

## 이미지 처리

1. 사용자는 최대 10장을 한 번에 선택합니다.
2. 각 이미지는 긴 변 최대 3000px로 조정됩니다.
3. JPEG 85%로 시작해 3.3MB를 넘는 경우에만 품질과 크기를 단계적으로
   조정합니다.
4. 같은 픽셀을 사용해 워터마크 없는 최적화본과 워터마크본을 만듭니다.
5. 봉사단체명이 있으면 `출처: 봉사단체명 / 촬영자명`, 없으면
   `출처: 촬영자명`을 우측 하단에
   표시합니다.
6. 두 버전은 최대 2개까지 동시에 전송하고, 전송 중 다음 사진을 미리
   처리합니다.

브라우저 재인코딩 과정에서 위치 정보를 포함한 EXIF 메타데이터는
제거됩니다.

## Drive 구조

```text
MPZ_봉사자사진/
└─ YYYY-MM-DD/
   └─ 보호센터명/
      └─ 동물이름/
         └─ 촬영자명/
            ├─ original/
            │  └─ HHmmss_<제출ID>_photo_01.jpg
            └─ watermarked/
               └─ HHmmss_<제출ID>_photo_01_watermarked.jpg
```

같은 이름의 폴더가 있으면 재사용합니다. 파일은 제출 ID, 사진 순번, 버전
조합으로 중복 생성을 방지합니다.

## Sheets 컬럼

```text
제출일 | 보호센터명 | 동물이름 | 동물소개 | 촬영자명 | 봉사단체명 | 드라이브폴더URL | 사진수
```

`사진수`는 두 저장본을 합친 수가 아니라 사용자가 선택한 원본 사진 수입니다.

## 검증

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

## Vercel 배포

1. 저장소를 Vercel에 연결합니다.
2. 기본 Next.js 설정을 사용합니다.
3. Production과 Preview 환경에 두 환경변수를 등록합니다.
4. 배포 후 `/photo-upload`에서 실제 사진 2장으로 통합 테스트합니다.

업로드된 Drive 파일은 소유자 계정의 기존 비공개 권한을 유지합니다.
