# MPZ Volunteer Photo Collector

보호센터 봉사자가 로그인 없이 사진을 업로드하면 Supabase Storage와
Postgres에 저장하는 모바일 우선 Next.js 업로드 서비스입니다.

이 저장소는 한 달 내외 임시 운영을 목표로 하되, 이후 MPZ 통합 서버로
마이그레이션하기 쉽도록 사진/제출 기록을 DB 구조로 남깁니다.

## 주요 기능

- `/photo-upload` 한 페이지
- 사진 1-10장 동시 선택
- 원본 입력 파일 장당 최대 15MB
- JPEG, PNG, WebP, HEIC/HEIF 지원
- 브라우저에서 긴 변 최대 2560px, JPEG 85%부터 적응형 최적화
- 최적화된 원본만 즉시 업로드
- 제출 기록과 사진별 storage path를 Supabase DB에 저장
- 나중에 봉사자 계정과 연결할 수 있도록 `volunteer_user_id` 컬럼 확보
- 로그인, 관리자 페이지, 채택 UI, 워터마크 자동 생성은 현 단계 제외

## 로컬 실행

Node.js 20.19 이상이 필요합니다.

```bash
npm install
cp .env.example .env.local
npm run dev
```

브라우저에서 `http://localhost:3000/photo-upload`를 엽니다.

## Supabase 준비

새 Supabase 프로젝트를 만든 뒤 SQL Editor에서 아래 파일을 실행합니다.

```text
supabase/migrations/202607110001_photo_uploads.sql
```

생성되는 리소스:

- Storage bucket: `volunteer-photos`
- Table: `photo_submissions`
- Table: `photo_files`

두 테이블은 RLS가 켜져 있고, 로그인 없는 MVP 업로드에 필요한
`anon` insert/update 정책만 제한적으로 엽니다. Storage bucket은 private
상태를 유지하며, 원본 업로드 경로(`original/...`)에 대한 쓰기만 허용합니다.

## 환경변수

```dotenv
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=replace-with-project-anon-or-publishable-key
SUPABASE_UPLOAD_SESSION_SECRET=replace-with-a-long-random-secret
SUPABASE_STORAGE_BUCKET=volunteer-photos
```

- `SUPABASE_ANON_KEY`는 Supabase RLS 정책으로 제한된 업로드용 키입니다.
- 어떤 값에도 `NEXT_PUBLIC_` 접두사를 붙이지 않습니다.
- Vercel Production 환경변수에도 같은 값을 등록해야 합니다.

## 데이터 구조

`photo_submissions`는 제출 단위 정보를 저장합니다.

- 보호센터명
- 동물 이름
- 동물 소개
- 촬영자 이름
- 봉사단체명
- 사진 수
- 동의 여부
- 요청 fingerprint
- 추후 연결용 `volunteer_user_id`

`photo_files`는 사진별 정보를 저장합니다.

- 제출 ID
- 사진 순서
- storage bucket/path
- 원본 파일명
- 파일 크기
- 채택 여부
- 워터마크 상태
- 추후 연결용 `volunteer_user_id`

## 이미지 처리

1. 사용자는 최대 10장을 한 번에 선택합니다.
2. 각 이미지는 긴 변 최대 2560px로 조정됩니다.
3. JPEG 85%로 시작해 2MB를 넘는 경우에만 품질과 크기를 단계적으로
   조정합니다.
4. 최적화된 원본만 Supabase Storage에 업로드합니다.
5. 브라우저 재인코딩 과정에서 위치 정보를 포함한 EXIF 메타데이터는
   제거됩니다.

## 검증

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

## Vercel 배포

1. Vercel 환경변수에 Supabase 값을 등록합니다.
2. Production 배포를 실행합니다.
3. `/photo-upload`에서 실제 사진 1-2장으로 통합 테스트합니다.
