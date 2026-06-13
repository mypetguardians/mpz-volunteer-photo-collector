# Faster Upload Progress And Watermark Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce photo payloads, show truthful processing and byte-level upload progress, and make the source watermark easier to read without adding infrastructure.

**Architecture:** Keep sequential per-photo image processing and the existing two-variant concurrent upload flow. Move the upload HTTP request into a focused `xhr-upload.ts` module that reports browser-to-server bytes, then have the orchestrator combine processing, transfer, Drive wait, and completion into one progress model consumed by the existing panel.

**Tech Stack:** Next.js 15, React 19, TypeScript, Canvas API, XMLHttpRequest, Vitest, Testing Library, Tailwind CSS

---

## File Structure

- Modify `lib/photo-upload/constants.ts`: lower encoded image dimensions and target bytes.
- Modify `lib/photo-upload/client-image.ts`: report image-processing stages and enlarge watermark metrics.
- Create `lib/photo-upload/xhr-upload.ts`: send JSON with byte-level upload progress and normalize API errors.
- Modify `lib/photo-upload/orchestrator.ts`: aggregate processing, transfer, Drive wait, and completion progress.
- Modify `app/photo-upload/upload-form.tsx`: use the XHR uploader and pass the expanded progress state to the UI.
- Modify `components/photo-upload/progress-panel.tsx`: display the current stage, photo count, and truthful percentage.
- Modify focused tests under `tests/photo-upload/` for each behavior.

### Task 1: Reduce Encoded Image Payloads

**Files:**
- Modify: `lib/photo-upload/constants.ts`
- Test: `tests/photo-upload/client-image.test.ts`

- [x] **Step 1: Write the failing dimension and byte-limit tests**

```ts
import {
  MAX_ENCODED_BYTES,
  MAX_LONG_EDGE,
} from "@/lib/photo-upload/constants";

it("limits a large landscape image to a 2560px long edge", () => {
  expect(calculateDimensions(6000, 4000)).toEqual({
    width: 2560,
    height: 1707,
  });
});

it("targets encoded upload variants at two megabytes", () => {
  expect(MAX_LONG_EDGE).toBe(2560);
  expect(MAX_ENCODED_BYTES).toBe(2_000_000);
});
```

- [x] **Step 2: Run the focused test and verify RED**

Run: `npm test -- tests/photo-upload/client-image.test.ts`

Expected: FAIL because the current result is `3000×2000` and the byte target is `3_300_000`.

- [x] **Step 3: Change only the two limits**

```ts
export const MAX_ENCODED_BYTES = 2_000_000;
export const MAX_LONG_EDGE = 2560;
```

- [x] **Step 4: Run the focused test and verify GREEN**

Run: `npm test -- tests/photo-upload/client-image.test.ts`

Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add lib/photo-upload/constants.ts tests/photo-upload/client-image.test.ts
git commit -m "perf: reduce photo upload payloads"
```

### Task 2: Enlarge The Watermark And Report Processing Stages

**Files:**
- Modify: `lib/photo-upload/client-image.ts`
- Test: `tests/photo-upload/client-image.test.ts`

- [x] **Step 1: Write failing watermark and processing callback tests**

```ts
it("uses a larger readable watermark on normal photos", () => {
  expect(watermarkMetrics(3000, 2000)).toEqual({
    fontSize: 60,
    margin: 40,
    horizontalPadding: 36,
    verticalPadding: 24,
  });
});

it("keeps the minimum watermark readable on small photos", () => {
  expect(watermarkMetrics(320, 240)).toEqual({
    fontSize: 28,
    margin: 20,
    horizontalPadding: 18,
    verticalPadding: 12,
  });
});
```

Add a dependency-injected processing-stage test around a small exported stage notifier or the `processPhoto` callback interface:

```ts
const stages: PhotoProcessingStage[] = [];
await processPhoto(file, "출처: MPZ / 김봉사", (stage) => stages.push(stage));
expect(stages).toEqual(["decoding", "optimizing", "watermarking"]);
```

- [x] **Step 2: Run the focused test and verify RED**

Run: `npm test -- tests/photo-upload/client-image.test.ts`

Expected: FAIL with the old watermark values and missing callback parameter.

- [x] **Step 3: Implement larger metrics and stage callbacks**

```ts
export type PhotoProcessingStage =
  | "decoding"
  | "optimizing"
  | "watermarking";

export function watermarkMetrics(width: number, height: number) {
  const shortEdge = Math.min(width, height);
  return {
    fontSize: Math.max(28, Math.round(shortEdge * 0.03)),
    margin: Math.max(20, Math.round(shortEdge * 0.02)),
    horizontalPadding: Math.max(18, Math.round(shortEdge * 0.018)),
    verticalPadding: Math.max(12, Math.round(shortEdge * 0.012)),
  };
}
```

Use `18` as the fitted-label minimum. In `processPhoto`, emit `decoding` before decode, `optimizing` before the original encode, and `watermarking` before the watermarked encode.

- [x] **Step 4: Run the focused test and verify GREEN**

Run: `npm test -- tests/photo-upload/client-image.test.ts`

Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add lib/photo-upload/client-image.ts tests/photo-upload/client-image.test.ts
git commit -m "feat: enlarge watermark and report processing"
```

### Task 3: Add A Byte-Progress JSON Uploader

**Files:**
- Create: `lib/photo-upload/xhr-upload.ts`
- Create: `tests/photo-upload/xhr-upload.test.ts`

- [x] **Step 1: Write failing success, progress, API error, and network error tests**

Define a small fake `XMLHttpRequest` in the test and assert the desired API:

```ts
await postJsonWithUploadProgress(
  "/api/photo-upload/upload",
  { base64: "abc" },
  ({ loaded, total }) => progress.push([loaded, total]),
);

expect(progress).toEqual([[50, 100], [100, 100]]);
expect(request.method).toBe("POST");
expect(request.headers["content-type"]).toBe("application/json");
```

Also assert that a response `{ "ok": false, "error": "저장 실패" }` rejects with `저장 실패`, and `onerror` rejects with `네트워크 연결을 확인해 주세요.`.

- [x] **Step 2: Run the new test and verify RED**

Run: `npm test -- tests/photo-upload/xhr-upload.test.ts`

Expected: FAIL because `xhr-upload.ts` does not exist.

- [x] **Step 3: Implement the minimal XHR wrapper**

```ts
export type ByteProgress = { loaded: number; total: number };

export function postJsonWithUploadProgress<T>(
  url: string,
  body: unknown,
  onProgress?: (progress: ByteProgress) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", url);
    request.setRequestHeader("content-type", "application/json");
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress?.({ loaded: event.loaded, total: event.total });
      }
    };
    request.onerror = () =>
      reject(new Error("네트워크 연결을 확인해 주세요."));
    request.onload = () => {
      try {
        const result = JSON.parse(request.responseText) as T & {
          ok?: boolean;
          error?: string;
        };
        if (request.status < 200 || request.status >= 300 || result.ok === false) {
          reject(new Error(result.error || "업로드 요청에 실패했습니다."));
          return;
        }
        resolve(result);
      } catch {
        reject(new Error("업로드 서버의 응답을 확인하지 못했습니다."));
      }
    };
    request.send(JSON.stringify(body));
  });
}
```

- [x] **Step 4: Run the focused test and verify GREEN**

Run: `npm test -- tests/photo-upload/xhr-upload.test.ts`

Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add lib/photo-upload/xhr-upload.ts tests/photo-upload/xhr-upload.test.ts
git commit -m "feat: report upload byte progress"
```

### Task 4: Aggregate Truthful Submission Progress

**Files:**
- Modify: `lib/photo-upload/orchestrator.ts`
- Modify: `tests/photo-upload/orchestrator.test.ts`

- [x] **Step 1: Write failing stage and byte aggregation tests**

Change the injected signatures so `process` accepts a stage callback and `upload` accepts a byte callback. Capture progress and assert:

```ts
expect(progress).toEqual(
  expect.arrayContaining([
    expect.objectContaining({ phase: "processing", stage: "optimizing" }),
    expect.objectContaining({ phase: "transferring", percent: 55 }),
    expect.objectContaining({ phase: "saving", percent: 90 }),
    expect.objectContaining({ phase: "completing", percent: 95 }),
  ]),
);
```

Add a retry assertion that a failed request resets only that operation's byte count and completed variants remain counted.

- [x] **Step 2: Run the focused test and verify RED**

Run: `npm test -- tests/photo-upload/orchestrator.test.ts`

Expected: FAIL because the current progress model only counts completed variants.

- [x] **Step 3: Implement the expanded progress model**

Use:

```ts
export type UploadProgress = {
  phase: "processing" | "transferring" | "saving" | "completing";
  stage?: PhotoProcessingStage;
  percent: number;
  photoCurrent: number;
  photoTotal: number;
  fileName?: string;
};
```

Calculate overall progress with fixed truthful bands:

```ts
const processingPercent = (processedUnits / (photoTotal * 3)) * 20;
const transferPercent = (transferredBytes / totalTransferBytes) * 70;
const percent = Math.min(99, Math.round(processingPercent + transferPercent));
```

Before all blob sizes are known, use known bytes and completed-photo processing units; never advance the transfer band from elapsed time. Emit `saving` after each browser request reaches its byte total but before its response resolves, and `completing` before the final completion request.

- [x] **Step 4: Run the focused test and verify GREEN**

Run: `npm test -- tests/photo-upload/orchestrator.test.ts`

Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add lib/photo-upload/orchestrator.ts tests/photo-upload/orchestrator.test.ts
git commit -m "feat: aggregate truthful upload progress"
```

### Task 5: Connect The Uploader And Update The Progress Panel

**Files:**
- Modify: `app/photo-upload/upload-form.tsx`
- Modify: `components/photo-upload/progress-panel.tsx`
- Modify: `tests/photo-upload/progress-panel.test.tsx`
- Modify: `tests/photo-upload/upload-form.test.tsx`

- [x] **Step 1: Write failing panel tests and verify the form boundary with TypeScript**

```tsx
render(
  <ProgressPanel
    phase="transferring"
    percent={47}
    photoCurrent={2}
    photoTotal={4}
  />,
);
expect(screen.getByText("파일 전송 중 · 2/4장")).toBeInTheDocument();
expect(screen.getByText("47%")).toBeInTheDocument();
```

Add separate assertions for `사진 최적화 중`, `사진에 출처를 새기는 중`, `Google Drive 저장 중`, and `업로드 기록 저장 중`. In the form test, stub `XMLHttpRequest` and verify the upload route uses it while start and complete continue using `fetch`.

- [x] **Step 2: Run the focused tests and verify RED**

Run: `npm test -- tests/photo-upload/progress-panel.test.tsx tests/photo-upload/upload-form.test.tsx`

Expected: FAIL because the panel still derives percentage from variant counts and the form uses `fetch` for uploads.

- [x] **Step 3: Wire the new interfaces**

In `UploadForm`, replace only the upload request:

```ts
upload: async ({ blob, onByteProgress, ...value }) => {
  await postJsonWithUploadProgress(
    "/api/photo-upload/upload",
    { ...value, base64: await blobToBase64(blob) },
    onByteProgress,
  );
},
```

Pass `percent`, `photoCurrent`, `photoTotal`, `phase`, and `stage` to `ProgressPanel`. Render a concise current-stage label and keep the existing retry UI.

- [x] **Step 4: Run the focused tests and verify GREEN**

Run: `npm test -- tests/photo-upload/progress-panel.test.tsx tests/photo-upload/upload-form.test.tsx`

Expected: PASS.

- [x] **Step 5: Run the complete verification suite**

Run:

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

Expected: all commands exit 0 without warnings introduced by this change.

- [x] **Step 6: Inspect the mobile UI**

Run `npm run dev`, open `http://localhost:3000/photo-upload` in the in-app browser at a mobile viewport, and verify:

- stage labels do not wrap awkwardly;
- percentage and photo count remain visible;
- the progress bar stays inside the panel;
- retry UI remains reachable.

- [x] **Step 7: Commit**

```bash
git add app/photo-upload/upload-form.tsx components/photo-upload/progress-panel.tsx tests/photo-upload/progress-panel.test.tsx tests/photo-upload/upload-form.test.tsx
git commit -m "feat: show detailed photo upload progress"
```

### Task 6: Final Review And Deployment

**Files:**
- Review all files changed on this branch.

- [x] **Step 1: Review the branch diff**

Run: `git diff main...HEAD --check`

Expected: no whitespace errors.

- [x] **Step 2: Verify the production build again**

Run: `npm test && npm run lint && npm run typecheck && npm run build`

Expected: all commands exit 0.

- [ ] **Step 3: Deploy the branch to Vercel production**

Run: `npx --yes vercel@latest --prod`

Expected: deployment succeeds and aliases include `photo.mypetguardians.kr`.

- [ ] **Step 4: Verify the deployed route**

Open `https://photo.mypetguardians.kr/photo-upload` and confirm the updated assets load. Perform a real one-photo upload only when an appropriate test photo and valid submission data are available; otherwise verify route health and report that a live Drive write was not executed.
