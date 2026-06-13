# iOS Photo Orientation Fix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Preserve the visible orientation, aspect ratio, and full content of iPhone EXIF-rotated photos while retaining the existing optimization and watermark pipeline.

**Architecture:** Replace `createImageBitmap` with an internal `HTMLImageElement` decoder that exposes display-oriented dimensions and a cleanup function. Keep Canvas encoding, JPEG limits, upload requests, progress reporting, Google Drive storage, and watermark behavior unchanged.

**Tech Stack:** TypeScript, HTMLImageElement, Blob URLs, Canvas API, Vitest, jsdom, Next.js 15

---

## File Structure

- Modify `lib/photo-upload/client-image.ts`: decode source blobs through an image element and release Blob URLs.
- Modify `tests/photo-upload/client-image.test.ts`: reproduce EXIF-oriented dimensions, verify full-canvas drawing, and verify cleanup.
- Use `/Users/summer/Downloads/ㅇ.jpeg` and `/Users/summer/Downloads/233029_915b6cdc_photo_02_watermarked.jpg` only for local verification; do not add them to git.

### Task 1: Reproduce Display-Oriented Image Decoding

**Files:**
- Modify: `tests/photo-upload/client-image.test.ts`

- [ ] **Step 1: Write a failing image-element orientation test**

Stub `URL.createObjectURL`, `URL.revokeObjectURL`, and the global `Image` constructor. The fake image reports `naturalWidth = 3024` and `naturalHeight = 4032`, representing the display orientation of the provided EXIF orientation `6` photo.

```ts
it("uses the display-oriented dimensions of an iPhone photo", async () => {
  const draws: unknown[][] = [];
  installFakeImage({ naturalWidth: 3024, naturalHeight: 4032 });
  installCanvas((...args) => draws.push(args));

  await processPhoto(file, "출처: 단체 / 유가희");

  expect(draws[0].slice(1)).toEqual([0, 0, 1920, 2560]);
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npm test -- tests/photo-upload/client-image.test.ts`

Expected: FAIL because `processPhoto` still calls `createImageBitmap` and does not construct an image element.

### Task 2: Replace createImageBitmap With HTMLImageElement

**Files:**
- Modify: `lib/photo-upload/client-image.ts`
- Modify: `tests/photo-upload/client-image.test.ts`

- [ ] **Step 1: Add the internal decoded-image type**

```ts
type DecodedImage = {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
};
```

- [ ] **Step 2: Implement Blob URL image loading**

```ts
async function decode(file: File): Promise<DecodedImage> {
  const blob = await sourceBlob(file);
  const objectUrl = URL.createObjectURL(blob);

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("사진을 불러오지 못했습니다."));
      element.src = objectUrl;
    });

    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      close: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}
```

- [ ] **Step 3: Update Canvas and encoding signatures**

Change `createCanvas` and `encode` to accept `DecodedImage`. Use `decoded.width` and `decoded.height` for `calculateDimensions`, and draw `decoded.source` across the full output Canvas.

```ts
context.drawImage(
  decoded.source,
  0,
  0,
  attempt.width,
  attempt.height,
);
```

Call `decoded.close()` in `processPhoto`'s `finally` block.

- [ ] **Step 4: Run the focused test and verify GREEN**

Run: `npm test -- tests/photo-upload/client-image.test.ts`

Expected: PASS.

- [ ] **Step 5: Add cleanup and error regression tests**

```ts
it("revokes the photo Blob URL after successful processing", async () => {
  await processPhoto(file, "출처: 단체 / 유가희");
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test-photo");
});

it("revokes the photo Blob URL when image loading fails", async () => {
  installFailingImage();
  await expect(processPhoto(file, "출처: 단체 / 유가희")).rejects.toThrow();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test-photo");
});
```

- [ ] **Step 6: Run the focused test again**

Run: `npm test -- tests/photo-upload/client-image.test.ts`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add lib/photo-upload/client-image.ts tests/photo-upload/client-image.test.ts
git commit -m "fix: preserve iOS photo orientation"
```

### Task 3: Verify The Provided Real Photo And Full Project

**Files:**
- No source files added for the provided photos.

- [ ] **Step 1: Verify source and broken-output evidence**

Use Sharp metadata to confirm:

```text
source: 4032×3024, orientation 6, auto-oriented 3024×4032
broken output: 1920×2560
broken output black region: starts at y=1920
```

- [ ] **Step 2: Process the real source through a browser harness**

Open the local upload page and select `/Users/summer/Downloads/ㅇ.jpeg`, or run a focused browser harness that invokes the client processor. Save the generated Blob to a temporary file outside the repository.

Expected:

- output dimensions are `1920×2560`;
- the image content reaches the bottom edge;
- no solid black 640px band exists;
- the watermark is placed over the visible photo at the lower right.

- [ ] **Step 3: Run complete verification**

Run:

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

Expected: all commands exit 0.

- [ ] **Step 4: Commit plan completion**

Mark completed plan items and commit the plan update.

### Task 4: Merge And Deploy

**Files:**
- Review all files changed on `codex/fix-ios-photo-orientation`.

- [ ] **Step 1: Review branch diff**

Run: `git diff main...HEAD --check`

Expected: no whitespace errors or unrelated changes.

- [ ] **Step 2: Merge into main after user selects local merge**

Run:

```bash
git switch main
git merge codex/fix-ios-photo-orientation
```

- [ ] **Step 3: Re-run verification on main**

Run: `npm test && npm run lint && npm run typecheck && npm run build`

Expected: all commands exit 0.

- [ ] **Step 4: Deploy to Vercel production**

Run: `npx --yes vercel@latest --prod`

Expected: deployment succeeds and aliases `https://photo.mypetguardians.kr`.

- [ ] **Step 5: Verify production route**

Open `https://photo.mypetguardians.kr/photo-upload` and confirm the page loads without console errors. A real Drive write is only performed when the user explicitly authorizes another submission.
