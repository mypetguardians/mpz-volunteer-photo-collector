# Deferred Watermark Generation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Complete volunteer photo submissions after uploading optimized originals only, leaving watermark generation for a later batch process.

**Architecture:** The browser will decode and optimize each selected photo once, upload a single `original` variant, and report progress across one operation per photo. Apps Script will continue creating an empty `watermarked` folder for future batch output, but its signed upload session and completion check will only reference original files.

**Tech Stack:** Next.js 15, React 19, TypeScript, Vitest, Google Apps Script, Google Drive, Google Sheets

---

### Task 1: Make Browser Processing Original-Only

**Files:**
- Modify: `tests/photo-upload/client-image.test.ts`
- Modify: `lib/photo-upload/client-image.ts`
- Modify: `app/photo-upload/upload-form.tsx`
- Modify: `components/photo-upload/progress-panel.tsx`
- Modify: `tests/photo-upload/progress-panel.test.tsx`

- [x] **Step 1: Write failing tests**

Update the `processPhoto` test to expect only `decoding` and `optimizing`, one canvas draw, and a single returned `Blob`. Remove the progress-panel expectation for the `watermarking` stage.

- [x] **Step 2: Verify the tests fail**

Run: `npm test -- tests/photo-upload/client-image.test.ts tests/photo-upload/progress-panel.test.tsx`

Expected: FAIL because `processPhoto` still creates a watermarked image and reports `watermarking`.

- [x] **Step 3: Implement original-only processing**

Change `processPhoto(file, onStage)` to return the optimized original `Blob`. Remove the watermark label from the form-to-orchestrator call and remove `watermarking` from `PhotoProcessingStage`.

- [x] **Step 4: Verify the focused tests pass**

Run: `npm test -- tests/photo-upload/client-image.test.ts tests/photo-upload/progress-panel.test.tsx`

Expected: PASS.

### Task 2: Upload One Operation Per Photo

**Files:**
- Modify: `tests/photo-upload/orchestrator.test.ts`
- Modify: `lib/photo-upload/orchestrator.ts`
- Modify: `lib/photo-upload/contracts.ts`
- Modify: `tests/photo-upload/api-routes.test.ts`
- Modify: `app/api/photo-upload/upload/route.ts`

- [x] **Step 1: Write failing tests**

Update orchestration tests to require one `original` upload per photo, original-only retry bookkeeping, and progress calculated from one operation and two processing stages. Add an API-route assertion that rejects `watermarked`.

- [x] **Step 2: Verify the tests fail**

Run: `npm test -- tests/photo-upload/orchestrator.test.ts tests/photo-upload/api-routes.test.ts`

Expected: FAIL because the orchestrator and upload route still support two variants.

- [x] **Step 3: Implement single-variant orchestration**

Make the processor return one `Blob`, upload it with `variant: "original"`, calculate progress from `photoTotal`, and narrow `UploadVariant` and the route schema to `"original"`.

- [x] **Step 4: Verify the focused tests pass**

Run: `npm test -- tests/photo-upload/orchestrator.test.ts tests/photo-upload/api-routes.test.ts`

Expected: PASS.

### Task 3: Complete After Originals Reach Drive

**Files:**
- Modify: `tests/photo-upload/apps-script-folder.test.ts`
- Modify: `apps-script/Code.gs`
- Modify: `apps-script/README.md`

- [x] **Step 1: Write a failing source-contract test**

Require Apps Script to create the future `watermarked` folder while signing only `originalFolderId`, accepting only the original variant, and checking the original folder once during completion.

- [x] **Step 2: Verify the test fails**

Run: `npm test -- tests/photo-upload/apps-script-folder.test.ts`

Expected: FAIL because the upload session and completion assertion still require both variants.

- [x] **Step 3: Implement original-only completion**

Keep `getOrCreateFolder_(submissionFolder, "watermarked")`, remove its ID from the session, reject non-original uploads, and verify only original operation markers before appending the Sheets row.

- [x] **Step 4: Verify the focused test passes**

Run: `npm test -- tests/photo-upload/apps-script-folder.test.ts`

Expected: PASS.

### Task 4: Full Verification

**Files:**
- Modify only if verification exposes a regression.

- [x] **Step 1: Run all automated checks**

Run:

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

Expected: all commands succeed.

- [x] **Step 2: Review the final diff**

Run: `git diff --check && git diff --stat && git status --short`

Expected: no whitespace errors and only scoped files are changed.
