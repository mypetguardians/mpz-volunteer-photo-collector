# 사진 업로드 성능 최적화 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Google Apps Script 파일 저장의 불필요한 전역 잠금과 완료 단계의 반복 폴더 순회를 제거해 업로드 시간을 줄인다.

**Architecture:** 브라우저의 한 사진당 두 변형 병렬 전송은 유지하고, Apps Script의 `uploadImage_`만 잠금 없이 저장하도록 변경한다. 완료 단계는 변형 폴더마다 파일을 한 번 순회해 marker 인덱스를 만들고, 누락 검증과 중복 정리를 메모리에서 수행한다.

**Tech Stack:** Next.js 15, TypeScript, Vitest, Google Apps Script V8, Google DriveApp, clasp

---

### Task 1: 파일 저장 직렬화 제거

**Files:**
- Modify: `apps-script/Code.gs`
- Modify: `tests/photo-upload/apps-script-folder.test.ts`

- [ ] **Step 1: `uploadImage_`에 전체 스크립트 잠금이 없음을 요구하는 실패 테스트 작성**

```ts
it("does not serialize individual image writes with the script lock", () => {
  const uploadStart = source.indexOf("function uploadImage_(payload)");
  const uploadEnd = source.indexOf("function completeSubmission_(payload)");
  const uploadSource = source.slice(uploadStart, uploadEnd);

  expect(uploadSource).not.toContain("withScriptLock_");
  expect(uploadSource).toContain("folder.createFile(blob)");
});
```

- [ ] **Step 2: 테스트를 실행해 기존 잠금 때문에 실패하는지 확인**

Run: `npm test -- tests/photo-upload/apps-script-folder.test.ts`

Expected: FAIL because `uploadImage_` contains `withScriptLock_`.

- [ ] **Step 3: 파일 저장 블록에서만 잠금 제거**

```js
var folderId =
  payload.variant === "original"
    ? session.originalFolderId
    : session.watermarkedFolderId;
var folder = DriveApp.getFolderById(folderId);
var marker = operationMarker_(
  session.submissionId,
  payload.photoIndex,
  payload.variant
);
var existing = findFileByDescription_(folder, marker);
if (existing) {
  return { ok: true, fileId: existing.getId(), reused: true };
}

// 기존 파일명과 blob 생성 로직을 유지한다.
var file = folder.createFile(blob);
file.setDescription(marker);
return { ok: true, fileId: file.getId(), reused: false };
```

`startSubmission_`과 `completeSubmission_`의 `withScriptLock_`은 그대로 둔다.

- [ ] **Step 4: 잠금 회귀 테스트 통과 확인**

Run: `npm test -- tests/photo-upload/apps-script-folder.test.ts`

Expected: the new lock test passes.

### Task 2: 완료 검증을 폴더당 단일 순회로 변경

**Files:**
- Modify: `apps-script/Code.gs`
- Modify: `tests/photo-upload/apps-script-folder.test.ts`

- [ ] **Step 1: marker 인덱스와 단일 순회 구조의 실패 테스트 작성**

```ts
it("indexes each variant folder once during completion", () => {
  expect(source).toContain("function indexFilesByDescription_(folder)");
  expect(source).toContain(
    "original: indexFilesByDescription_(DriveApp.getFolderById(session.originalFolderId))",
  );
  expect(source).toContain(
    "watermarked: indexFilesByDescription_(DriveApp.getFolderById(session.watermarkedFolderId))",
  );

  const assertionStart = source.indexOf("function assertAllFilesPresent_(session)");
  const assertionEnd = source.indexOf("function ensureHeaders_(sheet)");
  const assertionSource = source.slice(assertionStart, assertionEnd);
  expect(assertionSource).not.toContain("findFileByDescription_");
});
```

- [ ] **Step 2: 테스트를 실행해 marker 인덱스 부재로 실패하는지 확인**

Run: `npm test -- tests/photo-upload/apps-script-folder.test.ts`

Expected: FAIL because `indexFilesByDescription_` does not exist.

- [ ] **Step 3: 폴더 파일 인덱스와 중복 정리 구현**

```js
function indexFilesByDescription_(folder) {
  var indexed = {};
  var files = folder.getFiles();
  while (files.hasNext()) {
    var file = files.next();
    var marker = file.getDescription();
    if (!marker) continue;

    if (!indexed[marker]) {
      indexed[marker] = file;
      continue;
    }

    try {
      file.setTrashed(true);
    } catch (error) {
      console.warn("Duplicate cleanup failed: " + marker);
    }
  }
  return indexed;
}

function assertAllFilesPresent_(session) {
  var indexed = {
    original: indexFilesByDescription_(
      DriveApp.getFolderById(session.originalFolderId)
    ),
    watermarked: indexFilesByDescription_(
      DriveApp.getFolderById(session.watermarkedFolderId)
    )
  };

  ["original", "watermarked"].forEach(function(variant) {
    for (var index = 0; index < session.photoCount; index += 1) {
      var marker = operationMarker_(session.submissionId, index, variant);
      if (!indexed[variant][marker]) throw new Error("Missing image");
    }
  });
}
```

- [ ] **Step 4: Apps Script 구조 테스트 통과 확인**

Run: `npm test -- tests/photo-upload/apps-script-folder.test.ts`

Expected: all Apps Script tests PASS.

### Task 3: 전체 검증과 배포

**Files:**
- Verify: all project files
- Deploy: `apps-script/Code.gs`, `apps-script/appsscript.json`

- [ ] **Step 1: 전체 테스트와 정적 검사 실행**

Run: `npm test`

Expected: all tests PASS.

Run: `npm run lint`

Expected: exit code 0.

Run: `npm run typecheck`

Expected: exit code 0.

- [ ] **Step 2: Next.js 프로덕션 빌드 실행**

Run: `npm run build`

Expected: production build completes successfully.

- [ ] **Step 3: Apps Script 원격 소스 갱신**

Run: `npx --yes @google/clasp@latest push --force`

Expected: exactly `Code.gs` and `appsscript.json` are pushed.

- [ ] **Step 4: Apps Script 웹 앱 배포 버전 갱신**

기존 deployment ID `AKfycby1AQX-dKElOCPC6GGXUCIMkbb6dBIXqrGq99UCAOvJU_DxcR-DutivmoTelUDq64WQcg`를 새 버전으로 갱신한다. 실행 사용자와 접근 권한은 기존 설정을 유지한다.

- [ ] **Step 5: Apps Script health 요청 확인**

Run: configured `GOOGLE_APPS_SCRIPT_URL`로 `health` POST 요청

Expected: `{"ok":true}`.

- [ ] **Step 6: Vercel 운영 배포**

Run: `npx --yes vercel@latest --prod --yes`

Expected: deployment is aliased to `https://photo.mypetguardians.kr`.

- [ ] **Step 7: 운영 URL 응답 확인**

Run: `curl -sS -I -L "https://photo.mypetguardians.kr/photo-upload?v=upload-performance-20260613"`

Expected: HTTP 200.
