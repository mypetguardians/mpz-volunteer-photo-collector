# MPZ Volunteer Photo Collector MVP Design

## 1. Goal

Build a single mobile-first `/photo-upload` page that lets animal shelter
volunteers upload adoption-promotion photos without an account. The system
stores images in the MPZ Google Drive owned by `52bosomi@gmail.com` and appends
one submission row to Google Sheets. It does not use a database or provide an
admin page.

## 2. Scope

### Included

- One public upload page at `/photo-upload`
- Required shelter, animal, photographer, photo, and consent fields
- Optional volunteer organization field
- Up to 10 images per submission
- Client-side image optimization and watermark generation
- Sequential upload with progress, retry, and resumable failure handling
- Google Drive folder creation or reuse
- Google Sheets submission logging
- Submission completion screen
- Apps Script deployment and setup guide

### Excluded

- Login, signup, or Kakao authentication
- Database
- Admin page
- Photo selection or adoption-page integration
- AI and EXIF analysis
- Source-credit workflow beyond the generated watermark

## 3. User Experience

The selected visual direction is the photo-first option.

1. The page opens with a short MPZ introduction and a large photo picker.
2. The volunteer selects 1 to 10 photos at once.
3. The volunteer enters shelter name, animal name, photographer name, and
   optional organization name.
4. The volunteer accepts both required consent statements.
5. One tap on `업로드하기` begins the process.
6. The page shows image preparation and upload progress without requiring
   additional user actions.
7. On success, the page displays:

   ```text
   사진 업로드가 완료되었습니다.

   보내주신 사진은
   유기동물 입양 홍보에 활용될 수 있습니다.

   감사합니다.
   ```

The sentence `선택한 사진은 제출 전까지 전송되지 않습니다.` is not shown.

The interface uses a warm cream and coral palette, large touch targets, clear
Korean labels, and a single-column mobile layout. Desktop users see the same
form centered at a readable maximum width.

## 4. Input Rules

- Shelter name: required, trimmed, 1 to 80 characters
- Animal name: required, trimmed, 1 to 80 characters
- Photographer name: required, trimmed, 1 to 60 characters
- Organization name: optional, trimmed, up to 80 characters
- Photos: required, 1 to 10 files
- Accepted source formats: JPEG, PNG, WebP, and HEIC/HEIF
- Maximum source size: 15 MB per photo
- Direct-photography consent: required
- MPZ promotional-use consent: required

Unsupported, oversized, or unreadable images are rejected before upload with a
specific Korean error message.

## 5. Image Processing

Image processing happens in the browser before network upload.

- Correct image orientation while decoding.
- Resize only when necessary so the longest edge is at most 3000 pixels.
- Encode as JPEG, initially at 85% quality.
- Keep reducing JPEG quality in small steps only when the encoded result would
  exceed the safe upload payload.
- Target a binary JPEG size at or below 3.3 MB so Base64 plus JSON remains
  below the Vercel Function 4.5 MB request-body limit.
- Never reduce below the configured quality floor. If the image still exceeds
  the safe payload, reduce dimensions in controlled steps while preserving the
  aspect ratio.
- Remove EXIF metadata as a consequence of browser re-encoding.

Two JPEG derivatives are produced:

1. Optimized image without a watermark
2. Watermarked image using the same optimized pixels

The watermark appears at the lower right:

- With organization: `출처: 봉사단체명 / 촬영자명`
- Without organization: `출처: 촬영자명`
- White semibold text on a rounded translucent black background
- Font size and padding scale with image dimensions
- A safe margin keeps it away from the image edges

## 6. Architecture

### Next.js application

The application uses Next.js App Router, TypeScript, and Tailwind CSS.

- The browser owns form state, preview state, image processing, sequencing,
  progress, and local retry state.
- Next.js route handlers proxy small JSON requests to Apps Script.
- The Apps Script secret is stored only in server environment variables.
- The browser never receives the Apps Script secret.

### Google Apps Script

The Apps Script web app is deployed by `52bosomi@gmail.com`, executes as the
owner, and is accessible to anonymous callers through the Next.js proxy.

It handles four actions:

- `startSubmission`: validate metadata and return an idempotent submission
  folder context
- `uploadImage`: save one Base64 JPEG into `original` or `watermarked`
- `completeSubmission`: verify expected uploads and append one Sheets row
- `health`: verify deployment configuration without writing data

Every request includes a shared secret and a versioned action payload. Apps
Script validates the secret with constant-shape comparison before processing.

## 7. Data Flow

1. The browser creates a cryptographically random submission ID, and the
   Next.js start route validates the form metadata.
2. Next.js calls `startSubmission`.
3. Apps Script creates or reuses the following folders:

   ```text
   MPZ_봉사자사진/
   └─ YYYY-MM-DD/
      └─ 보호센터명/
         └─ 동물이름/
            └─ 촬영자명/
               ├─ original/
               └─ watermarked/
   ```

4. For each selected photo, the browser creates both derivatives.
5. The browser uploads the optimized original and then its watermarked partner,
   one request at a time.
6. Apps Script writes files using collision-resistant names:

   ```text
   HHmmss_<submission-id-short>_photo_01.jpg
   HHmmss_<submission-id-short>_photo_01_watermarked.jpg
   ```

7. After all expected files are confirmed, Next.js calls
   `completeSubmission`.
8. Apps Script appends one row to Sheets:

   ```text
   제출일 | 보호센터명 | 동물이름 | 동물소개 | 촬영자명 | 봉사단체명 | 드라이브폴더URL | 사진수
   ```

9. The browser shows the completion screen.

`사진수` counts selected source photos, not both stored derivatives.

## 8. Folder Reuse and Idempotency

- Folder names are sanitized to remove Drive path ambiguity and control
  characters while retaining readable Korean text.
- Existing date, shelter, animal, photographer, `original`, and `watermarked`
  folders are reused.
- A script lock prevents concurrent folder and Sheet mutations from racing.
- Each upload operation is keyed by submission ID, variant, and photo index.
- If the same operation is retried, Apps Script returns the existing file
  instead of creating another.
- `completeSubmission` stores completed submission IDs in a hidden worksheet
  named `_submissions`; repeated completion calls do not append duplicate rows.

## 9. Failure Handling

- Each file request is retried automatically up to two additional times with a
  short increasing delay.
- The browser records the next incomplete photo and variant in memory.
- A failed submission stays on the form and provides `다시 시도`.
- Retry resumes at the first incomplete operation instead of starting over.
- Files already written to Drive remain in place and are reused by idempotency
  checks.
- Sheets is written only after every original and watermarked file is present.
- Refreshing or closing the page may lose local retry state; already uploaded
  files remain in Drive but no Sheets row is added. Orphan cleanup is an
  operational task outside this MVP.
- User-facing errors avoid Google internals and provide a retry instruction.

## 10. Abuse Controls

Authentication is intentionally omitted to reduce volunteer drop-off.

- File count, source size, type, text length, and consent validation
- Honeypot field for basic bot rejection
- Same-origin Next.js API access
- Apps Script shared-secret verification
- Short-lived signed upload session returned by `startSubmission`
- Per-session operation count and expected photo count validation
- No public Drive permissions are added to uploaded files

The MVP does not promise strong identity or determined-abuser prevention.
CAPTCHA or social login can be added later if actual abuse appears.

## 11. Privacy and Security

- Google credentials and passwords are never collected.
- The Apps Script shared secret is never committed or sent to the browser.
- Drive folders and files inherit the owner's private Drive permissions.
- Source EXIF metadata, including possible location data, is removed during
  re-encoding.
- Consent is validated both in the browser and on the server boundary.
- Logs must not include Base64 image data or secrets.

## 12. Cost and Capacity

- Google Drive storage uses the existing Google One 100 GB allocation.
- Apps Script and Sheets add no separate infrastructure charge within Google's
  quotas.
- The Next.js app targets the Vercel Hobby free plan.
- Uploads are sequential to avoid Apps Script concurrency bursts.
- The design targets up to 100 submissions per day initially.
- Growth beyond that level should be monitored for Apps Script execution
  failures, Drive storage, and Vercel usage. A future storage adapter can move
  binary uploads to object storage without changing the page workflow.

## 13. Environment Variables

The Next.js deployment requires:

```text
GOOGLE_APPS_SCRIPT_URL
GOOGLE_APPS_SCRIPT_SECRET
```

The Apps Script project uses Script Properties:

```text
ROOT_FOLDER_ID
SPREADSHEET_ID
SHARED_SECRET
UPLOAD_SESSION_SIGNING_SECRET
SHEET_NAME
```

`SHEET_NAME` defaults to `업로드기록` when omitted.

## 14. Planned File Structure

```text
app/
├─ api/photo-upload/
│  ├─ complete/route.ts
│  ├─ start/route.ts
│  └─ upload/route.ts
├─ photo-upload/
│  ├─ page.tsx
│  └─ upload-form.tsx
├─ globals.css
└─ layout.tsx
components/photo-upload/
├─ consent-fields.tsx
├─ photo-picker.tsx
├─ progress-panel.tsx
└─ success-panel.tsx
lib/photo-upload/
├─ apps-script-client.ts
├─ client-image.ts
├─ constants.ts
├─ contracts.ts
├─ orchestrator.ts
└─ validation.ts
apps-script/
├─ Code.gs
├─ appsscript.json
└─ README.md
tests/
├─ photo-upload/
│  ├─ client-image.test.ts
│  ├─ orchestrator.test.ts
│  ├─ upload-form.test.tsx
│  └─ validation.test.ts
└─ setup.ts
```

## 15. Testing

- Unit tests cover metadata validation, file validation, watermark labels,
  safe encoded-size behavior, folder-safe naming, and upload sequencing.
- Orchestrator tests prove original-before-watermark ordering, retry behavior,
  resume behavior, and completion only after all uploads.
- Component tests cover required fields, two required consents, maximum photo
  count, progress display, retry, and success copy.
- Route tests verify secret isolation, Apps Script error mapping, and request
  size rejection.
- Apps Script pure helpers are kept separate enough to test locally where
  practical; deployment is additionally verified with a health request and a
  manual test submission.
- Final verification runs lint, type checking, unit tests, production build,
  and a mobile browser walkthrough.

## 16. Operational Setup

Before production use, the owner creates:

1. A private Drive folder named `MPZ_봉사자사진`
2. A Google Sheet with the seven required visible columns
3. An Apps Script project populated from `apps-script/`
4. Script Properties containing the Drive folder ID, Sheet ID, and secrets
5. A web-app deployment that executes as `52bosomi@gmail.com`
6. Matching Vercel environment variables

No password, OAuth client secret, or Google service-account key is required.
