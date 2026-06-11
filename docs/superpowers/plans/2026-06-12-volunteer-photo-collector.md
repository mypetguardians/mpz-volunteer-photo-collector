# MPZ Volunteer Photo Collector MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a production-ready, mobile-first `/photo-upload` page that creates optimized and watermarked photo copies, uploads them sequentially to Google Drive through Apps Script, and records one row per completed submission in Google Sheets.

**Architecture:** The browser validates and processes images, then calls same-origin Next.js route handlers for submission start, individual image uploads, and completion. The route handlers keep shared secrets server-side and proxy versioned JSON to an owner-executed Google Apps Script web app, which provides idempotent Drive and Sheets writes without a database.

**Tech Stack:** Next.js 16.2.9, React 19.2.7, TypeScript 6.0.3, Tailwind CSS 4.3.0, Zod 4.4.3, heic2any 0.0.4, Vitest 4.1.8, Testing Library 16.3.2, Google Apps Script

---

## Environment Variables

Create `.env.example` with public-safe names only:

```dotenv
GOOGLE_APPS_SCRIPT_URL=https://script.google.com/macros/s/DEPLOYMENT_ID/exec
GOOGLE_APPS_SCRIPT_SECRET=replace-with-a-long-random-secret
```

Set matching Apps Script Script Properties:

```text
ROOT_FOLDER_ID=<ID from the MPZ_봉사자사진 Drive folder URL>
SPREADSHEET_ID=<ID from the Google Sheet URL>
SHARED_SECRET=<same value as GOOGLE_APPS_SCRIPT_SECRET>
UPLOAD_SESSION_SIGNING_SECRET=<a different long random secret kept only in Apps Script>
SHEET_NAME=업로드기록
```

Secrets must never use a `NEXT_PUBLIC_` prefix.

## File Structure

```text
app/
├─ api/photo-upload/
│  ├─ complete/route.ts       # validates and proxies completion requests
│  ├─ start/route.ts          # validates and proxies submission metadata
│  └─ upload/route.ts         # enforces payload size and proxies one JPEG
├─ photo-upload/
│  ├─ page.tsx                # page metadata and server-rendered shell
│  └─ upload-form.tsx         # client form, previews, progress, retry state
├─ globals.css                # Tailwind import, theme, global presentation
├─ layout.tsx                 # Korean document metadata and font setup
└─ page.tsx                   # redirect to /photo-upload
components/photo-upload/
├─ consent-fields.tsx         # two required consent controls
├─ photo-picker.tsx           # large picker and selected-photo preview list
├─ progress-panel.tsx         # processing/upload progress and retry UI
└─ success-panel.tsx          # required completion copy
lib/photo-upload/
├─ apps-script-client.ts      # server-only Apps Script fetch wrapper
├─ client-image.ts            # decode, resize, encode, watermark
├─ constants.ts               # upload and image limits
├─ contracts.ts               # shared request/response types
├─ orchestrator.ts            # sequential operation and retry state machine
└─ validation.ts              # Zod metadata and file validation
types/
└─ heic2any.d.ts              # local declaration for untyped package
apps-script/
├─ Code.gs                    # Drive/Sheets web-app implementation
├─ appsscript.json            # scopes and Asia/Seoul timezone
└─ README.md                  # owner setup and deployment instructions
tests/
├─ photo-upload/
│  ├─ api-routes.test.ts
│  ├─ client-image.test.ts
│  ├─ orchestrator.test.ts
│  ├─ upload-form.test.tsx
│  └─ validation.test.ts
└─ setup.ts
```

### Task 1: Scaffold the Next.js and Test Foundation

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `next.config.ts`
- Create: `postcss.config.mjs`
- Create: `eslint.config.mjs`
- Create: `vitest.config.ts`
- Create: `tests/setup.ts`
- Create: `.env.example`
- Create: `app/layout.tsx`
- Create: `app/globals.css`
- Create: `app/page.tsx`

- [ ] **Step 1: Create the package manifest**

```json
{
  "name": "mpz-volunteer-photo-collector",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "eslint .",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "heic2any": "0.0.4",
    "next": "16.2.9",
    "react": "19.2.7",
    "react-dom": "19.2.7",
    "zod": "4.4.3"
  },
  "devDependencies": {
    "@tailwindcss/postcss": "4.3.0",
    "@testing-library/jest-dom": "6.9.1",
    "@testing-library/react": "16.3.2",
    "@types/node": "25.9.3",
    "@types/react": "19.2.17",
    "@types/react-dom": "19.2.3",
    "@vitejs/plugin-react": "6.0.2",
    "eslint": "10.4.1",
    "eslint-config-next": "16.2.9",
    "jsdom": "29.1.1",
    "tailwindcss": "4.3.0",
    "typescript": "6.0.3",
    "vitest": "4.1.8"
  }
}
```

- [ ] **Step 2: Install dependencies**

Run: `npm install`

Expected: `node_modules/` and `package-lock.json` are created without audit errors that block installation.

- [ ] **Step 3: Add TypeScript, Next.js, Tailwind, ESLint, and Vitest configuration**

```ts
// next.config.ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
};

export default nextConfig;
```

```json
// tsconfig.json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": false,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "react-jsx",
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": { "@/*": ["./*"] }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules", "apps-script"]
}
```

```js
// postcss.config.mjs
export default {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};
```

```js
// eslint.config.mjs
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", "coverage/**", "apps-script/**"]),
]);
```

```ts
// vitest.config.ts
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": new URL("./", import.meta.url).pathname } },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    clearMocks: true,
    passWithNoTests: true,
  },
});
```

```ts
// tests/setup.ts
import "@testing-library/jest-dom/vitest";
```

- [ ] **Step 4: Add the application shell and environment template**

```tsx
// app/layout.tsx
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MPZ 봉사 사진 보내기",
  description: "유기동물 입양 홍보를 위한 봉사 사진 업로드",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
```

```css
/* app/globals.css */
@import "tailwindcss";

:root {
  color-scheme: light;
  --background: #fffaf5;
  --foreground: #342b25;
  --coral: #e86f51;
}

* { box-sizing: border-box; }
body {
  margin: 0;
  background: var(--background);
  color: var(--foreground);
  font-family: Arial, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif;
}
button, input { font: inherit; }
```

```tsx
// app/page.tsx
import { redirect } from "next/navigation";

export default function Home() {
  redirect("/photo-upload");
}
```

```dotenv
# .env.example
GOOGLE_APPS_SCRIPT_URL=https://script.google.com/macros/s/DEPLOYMENT_ID/exec
GOOGLE_APPS_SCRIPT_SECRET=replace-with-a-long-random-secret
```

- [ ] **Step 5: Run foundation checks**

Run: `npm run typecheck && npm run lint && npm test`

Expected: all commands exit `0`; Vitest reports no test files yet without configuration errors.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json tsconfig.json next.config.ts postcss.config.mjs eslint.config.mjs vitest.config.ts tests/setup.ts .env.example app
git commit -m "chore: scaffold photo collector app"
```

### Task 2: Define Contracts and Validation

**Files:**
- Create: `lib/photo-upload/constants.ts`
- Create: `lib/photo-upload/contracts.ts`
- Create: `lib/photo-upload/validation.ts`
- Create: `tests/photo-upload/validation.test.ts`

- [ ] **Step 1: Write failing validation tests**

```ts
// tests/photo-upload/validation.test.ts
import { describe, expect, it } from "vitest";
import { validateFiles, validateMetadata, watermarkLabel } from "@/lib/photo-upload/validation";

describe("photo upload validation", () => {
  it("trims valid metadata and requires both consents", () => {
    expect(validateMetadata({
      shelterName: " 행복센터 ",
      animalName: " 봄이 ",
      photographerName: " 김봉사 ",
      organizationName: "",
      directPhotoConsent: true,
      promotionConsent: true,
      honeypot: "",
      photoCount: 2,
      submissionId: "123e4567-e89b-42d3-a456-426614174000",
    })).toMatchObject({ shelterName: "행복센터", animalName: "봄이" });
  });

  it("rejects more than ten photos", () => {
    const files = Array.from({ length: 11 }, (_, i) =>
      new File(["x"], `${i}.jpg`, { type: "image/jpeg" }),
    );
    expect(() => validateFiles(files)).toThrow("사진은 최대 10장");
  });

  it("rejects a source file over 15 MB", () => {
    const file = new File([new Uint8Array(15 * 1024 * 1024 + 1)], "large.jpg", {
      type: "image/jpeg",
    });
    expect(() => validateFiles([file])).toThrow("15MB 이하");
  });

  it("formats the watermark label with or without organization", () => {
    expect(watermarkLabel("MPZ 봉사단", "김봉사")).toBe("MPZ 봉사단 / 김봉사");
    expect(watermarkLabel("", "김봉사")).toBe("김봉사");
  });
});
```

- [ ] **Step 2: Run tests and confirm RED**

Run: `npm test -- tests/photo-upload/validation.test.ts`

Expected: FAIL because `@/lib/photo-upload/validation` does not exist.

- [ ] **Step 3: Implement constants, contracts, and validators**

```ts
// lib/photo-upload/constants.ts
export const MAX_PHOTOS = 10;
export const MAX_SOURCE_BYTES = 15 * 1024 * 1024;
export const MAX_ENCODED_BYTES = 3_300_000;
export const MAX_LONG_EDGE = 3000;
export const INITIAL_JPEG_QUALITY = 0.85;
export const MIN_JPEG_QUALITY = 0.66;
export const ACCEPTED_MIME_TYPES = new Set([
  "image/jpeg", "image/png", "image/webp", "image/heic", "image/heif",
]);
```

```ts
// lib/photo-upload/contracts.ts
export type SubmissionMetadata = {
  submissionId: string;
  shelterName: string;
  animalName: string;
  photographerName: string;
  organizationName: string;
  directPhotoConsent: true;
  promotionConsent: true;
  honeypot: string;
  photoCount: number;
};

export type UploadVariant = "original" | "watermarked";

export type StartResponse = {
  ok: true;
  uploadSession: string;
  folderUrl: string;
  startedAt: string;
};

export type UploadImageRequest = {
  submissionId: string;
  uploadSession: string;
  photoIndex: number;
  variant: UploadVariant;
  base64: string;
};

export type CompleteRequest = {
  submissionId: string;
  uploadSession: string;
};
```

```ts
// lib/photo-upload/validation.ts
import { z } from "zod";
import {
  ACCEPTED_MIME_TYPES, MAX_PHOTOS, MAX_SOURCE_BYTES,
} from "./constants";

const metadataSchema = z.object({
  submissionId: z.uuid(),
  shelterName: z.string().trim().min(1).max(80),
  animalName: z.string().trim().min(1).max(80),
  photographerName: z.string().trim().min(1).max(60),
  organizationName: z.string().trim().max(80),
  directPhotoConsent: z.literal(true),
  promotionConsent: z.literal(true),
  honeypot: z.literal(""),
  photoCount: z.number().int().min(1).max(MAX_PHOTOS),
});

export function validateMetadata(input: unknown) {
  return metadataSchema.parse(input);
}

export function validateFiles(files: File[]) {
  if (files.length < 1) throw new Error("사진을 1장 이상 선택해 주세요.");
  if (files.length > MAX_PHOTOS) throw new Error("사진은 최대 10장까지 선택할 수 있습니다.");
  for (const file of files) {
    if (file.size > MAX_SOURCE_BYTES) throw new Error("사진은 장당 15MB 이하만 가능합니다.");
    if (!ACCEPTED_MIME_TYPES.has(file.type)) throw new Error("지원하지 않는 사진 형식입니다.");
  }
  return files;
}

export function watermarkLabel(organizationName: string, photographerName: string) {
  return organizationName.trim()
    ? `${organizationName.trim()} / ${photographerName.trim()}`
    : photographerName.trim();
}
```

- [ ] **Step 4: Run tests and confirm GREEN**

Run: `npm test -- tests/photo-upload/validation.test.ts`

Expected: 4 tests pass.

- [ ] **Step 5: Commit**

```bash
git add lib/photo-upload tests/photo-upload/validation.test.ts
git commit -m "feat: validate photo submissions"
```

### Task 3: Implement Browser Image Processing

**Files:**
- Create: `lib/photo-upload/client-image.ts`
- Create: `types/heic2any.d.ts`
- Create: `tests/photo-upload/client-image.test.ts`

- [ ] **Step 1: Write failing pure-function tests**

```ts
// tests/photo-upload/client-image.test.ts
import { describe, expect, it } from "vitest";
import {
  calculateDimensions, nextEncodingAttempt, watermarkMetrics,
} from "@/lib/photo-upload/client-image";

describe("client image processing", () => {
  it("limits the longest edge to 3000 pixels", () => {
    expect(calculateDimensions(6000, 4000, 3000)).toEqual({ width: 3000, height: 2000 });
    expect(calculateDimensions(1200, 900, 3000)).toEqual({ width: 1200, height: 900 });
  });

  it("reduces quality before dimensions", () => {
    expect(nextEncodingAttempt({ width: 3000, height: 2000, quality: 0.85 }))
      .toEqual({ width: 3000, height: 2000, quality: 0.8 });
  });

  it("scales watermark metrics from the short edge", () => {
    expect(watermarkMetrics(3000, 2000)).toMatchObject({
      fontSize: 40,
      margin: 40,
      horizontalPadding: 28,
    });
  });
});
```

- [ ] **Step 2: Run tests and confirm RED**

Run: `npm test -- tests/photo-upload/client-image.test.ts`

Expected: FAIL because `client-image.ts` does not exist.

- [ ] **Step 3: Implement decoding, adaptive encoding, and watermark rendering**

```ts
// types/heic2any.d.ts
declare module "heic2any" {
  export default function heic2any(options: {
    blob: Blob;
    toType?: string;
    quality?: number;
  }): Promise<Blob | Blob[]>;
}
```

```ts
// lib/photo-upload/client-image.ts
import {
  INITIAL_JPEG_QUALITY, MAX_ENCODED_BYTES, MAX_LONG_EDGE, MIN_JPEG_QUALITY,
} from "./constants";

type Attempt = { width: number; height: number; quality: number };
export type ProcessedPair = { original: Blob; watermarked: Blob };

export function calculateDimensions(width: number, height: number, maxEdge = MAX_LONG_EDGE) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

export function nextEncodingAttempt(attempt: Attempt): Attempt {
  if (attempt.quality > MIN_JPEG_QUALITY) {
    return { ...attempt, quality: Math.max(MIN_JPEG_QUALITY, +(attempt.quality - 0.05).toFixed(2)) };
  }
  return {
    width: Math.round(attempt.width * 0.9),
    height: Math.round(attempt.height * 0.9),
    quality: INITIAL_JPEG_QUALITY,
  };
}

export function watermarkMetrics(width: number, height: number) {
  const shortEdge = Math.min(width, height);
  return {
    fontSize: Math.max(20, Math.round(shortEdge * 0.02)),
    margin: Math.max(20, Math.round(shortEdge * 0.02)),
    horizontalPadding: Math.max(14, Math.round(shortEdge * 0.014)),
    verticalPadding: Math.max(10, Math.round(shortEdge * 0.01)),
  };
}

async function decode(file: File) {
  const isHeic = /image\/hei[cf]/.test(file.type) || /\.hei[cf]$/i.test(file.name);
  const source = isHeic
    ? await (await import("heic2any")).default({ blob: file, toType: "image/jpeg", quality: 0.95 })
    : file;
  const blob = Array.isArray(source) ? source[0] : source;
  return createImageBitmap(blob, { imageOrientation: "from-image" });
}

function canvasBlob(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error("사진을 JPEG로 변환하지 못했습니다.")),
      "image/jpeg",
      quality,
    );
  });
}

function drawWatermark(ctx: CanvasRenderingContext2D, width: number, height: number, label: string) {
  const m = watermarkMetrics(width, height);
  ctx.font = `600 ${m.fontSize}px Arial, sans-serif`;
  const textWidth = ctx.measureText(label).width;
  const boxWidth = textWidth + m.horizontalPadding * 2;
  const boxHeight = m.fontSize + m.verticalPadding * 2;
  const x = width - m.margin - boxWidth;
  const y = height - m.margin - boxHeight;
  ctx.fillStyle = "rgba(0, 0, 0, 0.58)";
  ctx.beginPath();
  ctx.roundRect(x, y, boxWidth, boxHeight, m.verticalPadding);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + m.horizontalPadding, y + boxHeight / 2);
}

async function encode(bitmap: ImageBitmap, label?: string) {
  const size = calculateDimensions(bitmap.width, bitmap.height);
  let attempt: Attempt = { ...size, quality: INITIAL_JPEG_QUALITY };
  for (let count = 0; count < 20; count += 1) {
    const canvas = document.createElement("canvas");
    canvas.width = attempt.width;
    canvas.height = attempt.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("사진 처리 기능을 사용할 수 없습니다.");
    ctx.drawImage(bitmap, 0, 0, attempt.width, attempt.height);
    if (label) drawWatermark(ctx, attempt.width, attempt.height, label);
    const blob = await canvasBlob(canvas, attempt.quality);
    if (blob.size <= MAX_ENCODED_BYTES) return blob;
    attempt = nextEncodingAttempt(attempt);
  }
  throw new Error("사진 용량을 업로드 가능한 크기로 줄이지 못했습니다.");
}

export async function processPhoto(file: File, label: string): Promise<ProcessedPair> {
  const bitmap = await decode(file);
  try {
    const original = await encode(bitmap);
    const watermarked = await encode(bitmap, label);
    return { original, watermarked };
  } finally {
    bitmap.close();
  }
}

export async function blobToBase64(blob: Blob) {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}
```

- [ ] **Step 4: Run tests and confirm GREEN**

Run: `npm test -- tests/photo-upload/client-image.test.ts`

Expected: 3 tests pass.

- [ ] **Step 5: Commit**

```bash
git add lib/photo-upload/client-image.ts types/heic2any.d.ts tests/photo-upload/client-image.test.ts
git commit -m "feat: optimize and watermark photos"
```

### Task 4: Build the Sequential Upload Orchestrator

**Files:**
- Create: `lib/photo-upload/orchestrator.ts`
- Create: `tests/photo-upload/orchestrator.test.ts`

- [ ] **Step 1: Write failing sequencing and retry tests**

```ts
// tests/photo-upload/orchestrator.test.ts
import { describe, expect, it, vi } from "vitest";
import { uploadSubmission } from "@/lib/photo-upload/orchestrator";

describe("uploadSubmission", () => {
  it("uploads original then watermark for every photo before completing", async () => {
    const calls: string[] = [];
    await uploadSubmission({
      files: [new File(["a"], "a.jpg"), new File(["b"], "b.jpg")],
      label: "봉사단 / 김봉사",
      metadata: { submissionId: "id" } as never,
      process: async () => ({ original: new Blob(["o"]), watermarked: new Blob(["w"]) }),
      start: async () => ({ uploadSession: "session" }),
      upload: async ({ photoIndex, variant }) => { calls.push(`${photoIndex}:${variant}`); },
      complete: async () => { calls.push("complete"); },
      onProgress: vi.fn(),
    });
    expect(calls).toEqual([
      "0:original", "0:watermarked", "1:original", "1:watermarked", "complete",
    ]);
  });

  it("retries a failed image operation twice", async () => {
    let attempts = 0;
    await uploadSubmission({
      files: [new File(["a"], "a.jpg")],
      label: "김봉사",
      metadata: { submissionId: "id" } as never,
      process: async () => ({ original: new Blob(["o"]), watermarked: new Blob(["w"]) }),
      start: async () => ({ uploadSession: "session" }),
      upload: async () => {
        attempts += 1;
        if (attempts < 3) throw new Error("temporary");
      },
      complete: async () => undefined,
      onProgress: vi.fn(),
      sleep: async () => undefined,
    });
    expect(attempts).toBe(4);
  });

  it("skips operations already completed before a retry", async () => {
    const calls: string[] = [];
    await uploadSubmission({
      files: [new File(["a"], "a.jpg")],
      label: "김봉사",
      metadata: { submissionId: "id" } as never,
      process: async () => ({ original: new Blob(["o"]), watermarked: new Blob(["w"]) }),
      start: async () => ({ uploadSession: "session" }),
      upload: async ({ variant }) => { calls.push(variant); },
      complete: async () => undefined,
      onProgress: vi.fn(),
      completedOperations: new Set(["0:original"]),
    });
    expect(calls).toEqual(["watermarked"]);
  });
});
```

- [ ] **Step 2: Run tests and confirm RED**

Run: `npm test -- tests/photo-upload/orchestrator.test.ts`

Expected: FAIL because `orchestrator.ts` does not exist.

- [ ] **Step 3: Implement the state machine**

```ts
// lib/photo-upload/orchestrator.ts
import type { SubmissionMetadata, UploadVariant } from "./contracts";
import type { ProcessedPair } from "./client-image";

type Progress = {
  phase: "preparing" | "uploading" | "completing";
  current: number;
  total: number;
  fileName?: string;
};

type Options = {
  files: File[];
  label: string;
  metadata: SubmissionMetadata;
  process: (file: File, label: string) => Promise<ProcessedPair>;
  start: (metadata: SubmissionMetadata) => Promise<{ uploadSession: string }>;
  upload: (input: {
    submissionId: string;
    uploadSession: string;
    photoIndex: number;
    variant: UploadVariant;
    blob: Blob;
  }) => Promise<void>;
  complete: (input: { submissionId: string; uploadSession: string }) => Promise<void>;
  onProgress: (progress: Progress) => void;
  sleep?: (ms: number) => Promise<void>;
  completedOperations?: Set<string>;
};

async function retry(operation: () => Promise<void>, sleep: (ms: number) => Promise<void>) {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await operation();
      return;
    } catch (error) {
      lastError = error;
      if (attempt < 2) await sleep(400 * (attempt + 1));
    }
  }
  throw lastError;
}

export async function uploadSubmission(options: Options) {
  const sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const completed = options.completedOperations ?? new Set<string>();
  const { uploadSession } = await options.start(options.metadata);
  const total = options.files.length * 2;
  let current = 0;

  for (let photoIndex = 0; photoIndex < options.files.length; photoIndex += 1) {
    const file = options.files[photoIndex];
    options.onProgress({ phase: "preparing", current, total, fileName: file.name });
    const pair = await options.process(file, options.label);
    for (const variant of ["original", "watermarked"] as const) {
      const operationKey = `${photoIndex}:${variant}`;
      if (completed.has(operationKey)) {
        current += 1;
        continue;
      }
      options.onProgress({ phase: "uploading", current, total, fileName: file.name });
      await retry(() => options.upload({
        submissionId: options.metadata.submissionId,
        uploadSession,
        photoIndex,
        variant,
        blob: pair[variant],
      }), sleep);
      completed.add(operationKey);
      current += 1;
    }
  }

  options.onProgress({ phase: "completing", current, total });
  await options.complete({ submissionId: options.metadata.submissionId, uploadSession });
}
```

- [ ] **Step 4: Run tests and confirm GREEN**

Run: `npm test -- tests/photo-upload/orchestrator.test.ts`

Expected: 3 tests pass, including ordering, retries, and resume behavior.

- [ ] **Step 5: Commit**

```bash
git add lib/photo-upload/orchestrator.ts tests/photo-upload/orchestrator.test.ts
git commit -m "feat: sequence resilient photo uploads"
```

### Task 5: Add the Server-Side Apps Script Proxy

**Files:**
- Create: `lib/photo-upload/apps-script-client.ts`
- Create: `app/api/photo-upload/start/route.ts`
- Create: `app/api/photo-upload/upload/route.ts`
- Create: `app/api/photo-upload/complete/route.ts`
- Create: `tests/photo-upload/api-routes.test.ts`

- [ ] **Step 1: Write failing route tests**

```ts
// tests/photo-upload/api-routes.test.ts
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as uploadPost } from "@/app/api/photo-upload/upload/route";

describe("photo upload API", () => {
  beforeEach(() => {
    process.env.GOOGLE_APPS_SCRIPT_URL = "https://example.test/exec";
    process.env.GOOGLE_APPS_SCRIPT_SECRET = "secret";
    vi.stubGlobal("fetch", vi.fn(async () =>
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    ));
  });

  it("rejects an encoded image larger than the safe binary limit", async () => {
    const request = new Request("http://localhost/api/photo-upload/upload", {
      method: "POST",
      body: JSON.stringify({
        submissionId: crypto.randomUUID(),
        uploadSession: "s".repeat(20),
        photoIndex: 0,
        variant: "original",
        base64: "a".repeat(4_500_000),
      }),
    });
    const response = await uploadPost(request);
    expect(response.status).toBe(413);
  });

  it("does not expose the Apps Script secret in responses", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("upstream failure", { status: 500 })));
    const response = await uploadPost(new Request("http://localhost/api/photo-upload/upload", {
      method: "POST",
      body: JSON.stringify({
        submissionId: crypto.randomUUID(),
        uploadSession: "s".repeat(20),
        photoIndex: 0,
        variant: "original",
        base64: "YWJj",
      }),
    }));
    expect(await response.text()).not.toContain("secret");
  });
});
```

- [ ] **Step 2: Run tests and confirm RED**

Run: `npm test -- tests/photo-upload/api-routes.test.ts`

Expected: FAIL because route modules do not exist.

- [ ] **Step 3: Implement the server-only client and routes**

```ts
// lib/photo-upload/apps-script-client.ts
export async function callAppsScript<T>(action: string, payload: unknown): Promise<T> {
  const url = process.env.GOOGLE_APPS_SCRIPT_URL;
  const secret = process.env.GOOGLE_APPS_SCRIPT_SECRET;
  if (!url || !secret) throw new Error("Google upload service is not configured.");

  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ version: 1, action, secret, payload }),
    redirect: "follow",
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Apps Script request failed: ${response.status}`);
  const result = await response.json() as { ok: boolean; error?: string } & T;
  if (!result.ok) throw new Error(result.error || "Apps Script rejected the request.");
  return result;
}
```

```ts
// app/api/photo-upload/start/route.ts
import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { callAppsScript } from "@/lib/photo-upload/apps-script-client";
import type { StartResponse } from "@/lib/photo-upload/contracts";
import { validateMetadata } from "@/lib/photo-upload/validation";

export async function POST(request: Request) {
  try {
    const metadata = validateMetadata(await request.json());
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
      || request.headers.get("x-real-ip")
      || "unknown";
    const secret = process.env.GOOGLE_APPS_SCRIPT_SECRET;
    if (!secret) throw new Error("Missing upload secret");
    const requestFingerprint = createHmac("sha256", secret).update(ip).digest("hex");
    const result = await callAppsScript<StartResponse>("startSubmission", {
      ...metadata,
      requestFingerprint,
    });
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ ok: false, error: "제출 정보를 확인해 주세요." }, { status: 400 });
  }
}
```

```ts
// app/api/photo-upload/upload/route.ts
import { NextResponse } from "next/server";
import { z } from "zod";
import { callAppsScript } from "@/lib/photo-upload/apps-script-client";

const schema = z.object({
  submissionId: z.uuid(),
  uploadSession: z.string().min(20),
  photoIndex: z.number().int().min(0).max(9),
  variant: z.enum(["original", "watermarked"]),
  base64: z.string().min(1).max(4_400_000),
});

export async function POST(request: Request) {
  try {
    const input = schema.parse(await request.json());
    const result = await callAppsScript<{ ok: true }>("uploadImage", input);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof z.ZodError && error.issues.some((issue) => issue.path[0] === "base64")) {
      return NextResponse.json({ ok: false, error: "사진 용량이 너무 큽니다." }, { status: 413 });
    }
    return NextResponse.json({ ok: false, error: "사진 업로드에 실패했습니다." }, { status: 400 });
  }
}
```

```ts
// app/api/photo-upload/complete/route.ts
import { NextResponse } from "next/server";
import { z } from "zod";
import { callAppsScript } from "@/lib/photo-upload/apps-script-client";

const schema = z.object({ submissionId: z.uuid(), uploadSession: z.string().min(20) });

export async function POST(request: Request) {
  try {
    const input = schema.parse(await request.json());
    return NextResponse.json(await callAppsScript("completeSubmission", input));
  } catch {
    return NextResponse.json({ ok: false, error: "제출 완료 처리에 실패했습니다." }, { status: 400 });
  }
}
```

- [ ] **Step 4: Run tests and confirm GREEN**

Run: `npm test -- tests/photo-upload/api-routes.test.ts`

Expected: both route tests pass.

- [ ] **Step 5: Commit**

```bash
git add lib/photo-upload/apps-script-client.ts app/api/photo-upload tests/photo-upload/api-routes.test.ts
git commit -m "feat: proxy uploads to apps script"
```

### Task 6: Build the Mobile-First Upload Interface

**Files:**
- Create: `app/photo-upload/page.tsx`
- Create: `app/photo-upload/upload-form.tsx`
- Create: `components/photo-upload/photo-picker.tsx`
- Create: `components/photo-upload/consent-fields.tsx`
- Create: `components/photo-upload/progress-panel.tsx`
- Create: `components/photo-upload/success-panel.tsx`
- Create: `tests/photo-upload/upload-form.test.tsx`
- Modify: `app/globals.css`

- [ ] **Step 1: Write failing component tests**

```tsx
// tests/photo-upload/upload-form.test.tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { UploadForm } from "@/app/photo-upload/upload-form";

describe("UploadForm", () => {
  it("shows the photo-first flow and both required consents", () => {
    render(<UploadForm />);
    expect(screen.getByText("사진 추가하기")).toBeInTheDocument();
    expect(screen.getByLabelText("보호센터명")).toBeRequired();
    expect(screen.getByLabelText("본인이 직접 촬영한 사진입니다.")).toBeRequired();
    expect(screen.getByLabelText("MPZ의 입양 홍보 및 콘텐츠 활용에 동의합니다.")).toBeRequired();
  });

  it("does not show the removed pre-submit sentence", () => {
    render(<UploadForm />);
    expect(screen.queryByText("선택한 사진은 제출 전까지 전송되지 않습니다."))
      .not.toBeInTheDocument();
  });

  it("shows the required completion copy", () => {
    render(<UploadForm initialStatus="success" />);
    expect(screen.getByText("사진 업로드가 완료되었습니다.")).toBeInTheDocument();
    expect(screen.getByText(/유기동물 입양 홍보에 활용될 수 있습니다/)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run tests and confirm RED**

Run: `npm test -- tests/photo-upload/upload-form.test.tsx`

Expected: FAIL because `UploadForm` does not exist.

- [ ] **Step 3: Implement focused presentational components**

```tsx
// components/photo-upload/success-panel.tsx
export function SuccessPanel() {
  return (
    <section className="rounded-3xl bg-white p-8 text-center shadow-sm">
      <div className="mx-auto mb-5 grid size-16 place-items-center rounded-full bg-[#fff0e9] text-3xl text-[#e86f51]">✓</div>
      <h1 className="text-2xl font-bold">사진 업로드가 완료되었습니다.</h1>
      <p className="mt-5 leading-7 text-[#756a62]">
        보내주신 사진은<br />유기동물 입양 홍보에 활용될 수 있습니다.
      </p>
      <p className="mt-5 font-semibold">감사합니다.</p>
    </section>
  );
}
```

```tsx
// components/photo-upload/consent-fields.tsx
export function ConsentFields({ disabled = false }: { disabled?: boolean }) {
  const rows = [
    ["directPhotoConsent", "본인이 직접 촬영한 사진입니다."],
    ["promotionConsent", "MPZ의 입양 홍보 및 콘텐츠 활용에 동의합니다."],
  ] as const;
  return (
    <fieldset className="mt-6 space-y-3">
      <legend className="sr-only">사진 활용 동의</legend>
      {rows.map(([name, label]) => (
        <label key={name} className="flex items-start gap-3 text-sm leading-6">
          <input className="mt-1 size-5 accent-[#e86f51]" type="checkbox" name={name} required disabled={disabled} />
          <span>{label}</span>
        </label>
      ))}
    </fieldset>
  );
}
```

```tsx
// components/photo-upload/progress-panel.tsx
export function ProgressPanel({ current, total, error, onRetry }: {
  current: number; total: number; error?: string; onRetry?: () => void;
}) {
  const percent = total ? Math.round((current / total) * 100) : 0;
  return (
    <div className="mt-6 rounded-2xl bg-[#fff4ef] p-4" role="status">
      <div className="flex justify-between text-sm font-semibold">
        <span>{error ? "업로드가 잠시 멈췄습니다" : "사진을 안전하게 보내고 있어요"}</span>
        <span>{percent}%</span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#f4d8cd]">
        <div className="h-full bg-[#e86f51]" style={{ width: `${percent}%` }} />
      </div>
      {error && (
        <>
          <p className="mt-3 text-sm text-red-700">{error}</p>
          <button type="button" onClick={onRetry} className="mt-3 font-bold text-[#c45339]">다시 시도</button>
        </>
      )}
    </div>
  );
}
```

```tsx
// components/photo-upload/photo-picker.tsx
export function PhotoPicker({ files, disabled, onChange, onRemove }: {
  files: File[];
  disabled: boolean;
  onChange: (files: File[]) => void;
  onRemove: (index: number) => void;
}) {
  return (
    <section>
      <label className="grid min-h-40 cursor-pointer place-items-center rounded-3xl border-2 border-dashed border-[#efad99] bg-[#fff4ef] p-6 text-center">
        <input
          className="sr-only"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
          multiple
          disabled={disabled}
          onChange={(event) => {
            onChange(Array.from(event.target.files ?? []));
            event.currentTarget.value = "";
          }}
        />
        <span>
          <span className="mx-auto grid size-11 place-items-center rounded-full bg-white text-2xl text-[#d75e42]">＋</span>
          <strong className="mt-3 block text-base">사진 추가하기</strong>
          <small className="mt-1 block text-[#8e776d]">JPG, PNG, HEIC · 최대 10장</small>
        </span>
      </label>
      {files.length > 0 && (
        <ul className="mt-4 space-y-2">
          {files.map((file, index) => (
            <li key={`${file.name}-${file.lastModified}`} className="flex items-center justify-between rounded-xl bg-white px-4 py-3 text-sm">
              <span className="min-w-0 truncate">{file.name} · {(file.size / 1024 / 1024).toFixed(1)}MB</span>
              <button type="button" disabled={disabled} onClick={() => onRemove(index)} className="ml-3 shrink-0 font-bold text-[#c45339]">
                삭제
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
```

- [ ] **Step 4: Implement the form and wire the orchestrator**

```tsx
// app/photo-upload/upload-form.tsx
"use client";

import { FormEvent, useRef, useState } from "react";
import { ConsentFields } from "@/components/photo-upload/consent-fields";
import { PhotoPicker } from "@/components/photo-upload/photo-picker";
import { ProgressPanel } from "@/components/photo-upload/progress-panel";
import { SuccessPanel } from "@/components/photo-upload/success-panel";
import { blobToBase64, processPhoto } from "@/lib/photo-upload/client-image";
import type { SubmissionMetadata } from "@/lib/photo-upload/contracts";
import { uploadSubmission } from "@/lib/photo-upload/orchestrator";
import { validateFiles, validateMetadata, watermarkLabel } from "@/lib/photo-upload/validation";

type Status = "idle" | "uploading" | "error" | "success";

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json() as { ok?: boolean; error?: string } & T;
  if (!response.ok || result.ok === false) {
    throw new Error(result.error || "업로드 요청에 실패했습니다.");
  }
  return result;
}

export function UploadForm({ initialStatus = "idle" }: {
  initialStatus?: "idle" | "success";
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<Status>(initialStatus);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [error, setError] = useState("");
  const retryRef = useRef<null | (() => Promise<void>)>(null);
  const completedOperations = useRef(new Set<string>());

  if (status === "success") return <SuccessPanel />;

  async function run(metadata: SubmissionMetadata, selectedFiles: File[]) {
    setStatus("uploading");
    setError("");
    const label = watermarkLabel(metadata.organizationName, metadata.photographerName);
    const execute = async () => {
      setStatus("uploading");
      setError("");
      try {
        await uploadSubmission({
          files: selectedFiles,
          label,
          metadata,
          process: processPhoto,
          completedOperations: completedOperations.current,
          start: (value) => postJson("/api/photo-upload/start", value),
          upload: async ({ blob, ...value }) => {
            await postJson("/api/photo-upload/upload", {
              ...value,
              base64: await blobToBase64(blob),
            });
          },
          complete: async (value) => {
            await postJson("/api/photo-upload/complete", value);
          },
          onProgress: ({ current, total }) => setProgress({ current, total }),
        });
        setStatus("success");
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "업로드에 실패했습니다.");
        setStatus("error");
      }
    };
    retryRef.current = execute;
    await execute();
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    retryRef.current = null;
    try {
      validateFiles(files);
      const data = new FormData(event.currentTarget);
      const metadata = validateMetadata({
        submissionId: crypto.randomUUID(),
        shelterName: data.get("shelterName"),
        animalName: data.get("animalName"),
        photographerName: data.get("photographerName"),
        organizationName: data.get("organizationName") ?? "",
        directPhotoConsent: data.get("directPhotoConsent") === "on",
        promotionConsent: data.get("promotionConsent") === "on",
        honeypot: data.get("website") ?? "",
        photoCount: files.length,
      });
      completedOperations.current = new Set();
      await run(metadata, files);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "입력 내용을 확인해 주세요.");
      setStatus("error");
    }
  }

  const busy = status === "uploading";
  const inputClass = "mt-2 h-12 w-full rounded-xl border border-[#e5dcd4] bg-white px-4 outline-none focus:border-[#e86f51]";

  return (
    <section className="rounded-[2rem] bg-[#fffdf9] p-5 shadow-[0_18px_50px_rgba(88,62,45,0.1)] sm:p-8">
      <header className="mb-6">
        <p className="text-xs font-extrabold tracking-[0.2em] text-[#d75e42]">MPZ</p>
        <h1 className="mt-3 text-3xl font-bold tracking-[-0.04em]">봉사 사진 보내기</h1>
        <p className="mt-2 text-sm leading-6 text-[#7b6f67]">사진을 먼저 고르고, 간단한 정보만 적어주세요.</p>
      </header>

      <form onSubmit={onSubmit}>
        <PhotoPicker
          files={files}
          disabled={busy}
          onChange={(next) => {
            try {
              validateFiles(next);
              setFiles(next);
              setError("");
              if (status === "error") setStatus("idle");
            } catch (caught) {
              setError(caught instanceof Error ? caught.message : "사진을 확인해 주세요.");
              setStatus("error");
            }
          }}
          onRemove={(index) => setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))}
        />

        <div className="mt-7 space-y-5">
          <label className="block text-sm font-bold">보호센터명 <span className="text-[#e86f51]">*</span>
            <input className={inputClass} name="shelterName" aria-label="보호센터명" maxLength={80} required disabled={busy} />
          </label>
          <label className="block text-sm font-bold">아이 이름 <span className="text-[#e86f51]">*</span>
            <input className={inputClass} name="animalName" aria-label="아이 이름" maxLength={80} required disabled={busy} />
          </label>
          <label className="block text-sm font-bold">촬영자 이름 <span className="text-[#e86f51]">*</span>
            <input className={inputClass} name="photographerName" aria-label="촬영자 이름" maxLength={60} required disabled={busy} />
          </label>
          <label className="block text-sm font-bold">단체명 <span className="font-normal text-[#a3968d]">(선택)</span>
            <input className={inputClass} name="organizationName" aria-label="단체명" maxLength={80} disabled={busy} />
          </label>
          <input name="website" tabIndex={-1} autoComplete="off" className="hidden" />
        </div>

        <ConsentFields disabled={busy} />
        {(busy || status === "error") && (
          <ProgressPanel
            current={progress.current}
            total={progress.total}
            error={status === "error" ? error : undefined}
            onRetry={() => retryRef.current?.()}
          />
        )}
        {status === "error" && !retryRef.current && <p className="mt-4 text-sm text-red-700" role="alert">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="mt-7 h-14 w-full rounded-2xl bg-[#e86f51] font-extrabold text-white shadow-lg shadow-[#e86f51]/20 disabled:cursor-wait disabled:opacity-60"
        >
          {busy ? "업로드 중..." : "업로드하기"}
        </button>
      </form>
    </section>
  );
}
```

- [ ] **Step 5: Add the page shell**

```tsx
// app/photo-upload/page.tsx
import { UploadForm } from "./upload-form";

export default function PhotoUploadPage() {
  return (
    <main className="min-h-screen px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-xl">
        <UploadForm />
      </div>
    </main>
  );
}
```

- [ ] **Step 6: Run component tests and quality checks**

Run: `npm test -- tests/photo-upload/upload-form.test.tsx && npm run typecheck && npm run lint`

Expected: 3 component tests pass; TypeScript and ESLint exit `0`.

- [ ] **Step 7: Commit**

```bash
git add app/photo-upload app/globals.css components/photo-upload tests/photo-upload/upload-form.test.tsx
git commit -m "feat: add mobile photo upload experience"
```

### Task 7: Implement Google Apps Script Storage

**Files:**
- Create: `apps-script/Code.gs`
- Create: `apps-script/appsscript.json`
- Create: `apps-script/README.md`

- [ ] **Step 1: Add the Apps Script manifest**

```json
{
  "timeZone": "Asia/Seoul",
  "dependencies": {},
  "exceptionLogging": "STACKDRIVER",
  "runtimeVersion": "V8",
  "oauthScopes": [
    "https://www.googleapis.com/auth/drive",
    "https://www.googleapis.com/auth/spreadsheets"
  ]
}
```

- [ ] **Step 2: Implement the versioned web-app endpoint**

`Code.gs` must contain these concrete functions:

```js
function doPost(e) {
  try {
    var request = JSON.parse(e.postData.contents);
    assertSecret_(request.secret);
    if (request.version !== 1) throw new Error("Unsupported request version");
    var handlers = {
      health: health_,
      startSubmission: startSubmission_,
      uploadImage: uploadImage_,
      completeSubmission: completeSubmission_
    };
    if (!handlers[request.action]) throw new Error("Unknown action");
    return json_(handlers[request.action](request.payload || {}));
  } catch (error) {
    console.error(error && error.stack ? error.stack : error);
    return json_({ ok: false, error: "요청을 처리하지 못했습니다." });
  }
}

function assertSecret_(actual) {
  var expected = PropertiesService.getScriptProperties().getProperty("SHARED_SECRET");
  if (!expected || !actual || expected.length !== actual.length) throw new Error("Unauthorized");
  var mismatch = 0;
  for (var i = 0; i < expected.length; i += 1) mismatch |= expected.charCodeAt(i) ^ actual.charCodeAt(i);
  if (mismatch !== 0) throw new Error("Unauthorized");
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

function health_() {
  var properties = PropertiesService.getScriptProperties();
  DriveApp.getFolderById(requiredProperty_(properties, "ROOT_FOLDER_ID"));
  SpreadsheetApp.openById(requiredProperty_(properties, "SPREADSHEET_ID"));
  requiredProperty_(properties, "UPLOAD_SESSION_SIGNING_SECRET");
  return { ok: true };
}

function startSubmission_(payload) {
  validateMetadata_(payload);
  rateLimit_(payload.requestFingerprint);
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var properties = PropertiesService.getScriptProperties();
    var root = DriveApp.getFolderById(requiredProperty_(properties, "ROOT_FOLDER_ID"));
    var shelter = getOrCreateFolder_(root, safeSegment_(payload.shelterName));
    var animal = getOrCreateFolder_(shelter, safeSegment_(payload.animalName));
    var now = new Date();
    var date = Utilities.formatDate(now, "Asia/Seoul", "yyyy-MM-dd");
    var timeLabel = Utilities.formatDate(now, "Asia/Seoul", "HHmmss");
    var submissionFolder = getOrCreateFolder_(
      animal,
      date + "_" + safeSegment_(payload.photographerName)
    );
    var original = getOrCreateFolder_(submissionFolder, "original");
    var watermarked = getOrCreateFolder_(submissionFolder, "watermarked");
    var session = {
      submissionId: payload.submissionId,
      shelterName: payload.shelterName.trim(),
      animalName: payload.animalName.trim(),
      photographerName: payload.photographerName.trim(),
      organizationName: String(payload.organizationName || "").trim(),
      photoCount: payload.photoCount,
      folderId: submissionFolder.getId(),
      folderUrl: submissionFolder.getUrl(),
      originalFolderId: original.getId(),
      watermarkedFolderId: watermarked.getId(),
      timeLabel: timeLabel,
      expiresAt: now.getTime() + 60 * 60 * 1000
    };
    return {
      ok: true,
      uploadSession: signSession_(session),
      folderUrl: session.folderUrl,
      startedAt: now.toISOString()
    };
  } finally {
    lock.releaseLock();
  }
}

function uploadImage_(payload) {
  var session = verifySession_(payload.uploadSession);
  if (payload.submissionId !== session.submissionId) throw new Error("Submission mismatch");
  if (!Number.isInteger(payload.photoIndex) ||
      payload.photoIndex < 0 ||
      payload.photoIndex >= session.photoCount) {
    throw new Error("Invalid photo index");
  }
  if (payload.variant !== "original" && payload.variant !== "watermarked") {
    throw new Error("Invalid variant");
  }
  if (typeof payload.base64 !== "string" || payload.base64.length > 4400000) {
    throw new Error("Invalid image payload");
  }

  var folderId = payload.variant === "original"
    ? session.originalFolderId
    : session.watermarkedFolderId;
  var folder = DriveApp.getFolderById(folderId);
  var marker = operationMarker_(session.submissionId, payload.photoIndex, payload.variant);
  var existing = findFileByDescription_(folder, marker);
  if (existing) return { ok: true, fileId: existing.getId(), reused: true };

  var bytes = Utilities.base64Decode(payload.base64);
  if (bytes.length > 3300000) throw new Error("Image too large");
  var number = String(payload.photoIndex + 1).padStart(2, "0");
  var shortId = session.submissionId.replace(/-/g, "").slice(0, 8);
  var suffix = payload.variant === "watermarked" ? "_watermarked" : "";
  var fileName = session.timeLabel + "_" + shortId + "_photo_" + number + suffix + ".jpg";
  var blob = Utilities.newBlob(bytes, "image/jpeg", fileName);
  var file = folder.createFile(blob);
  file.setDescription(marker);
  return { ok: true, fileId: file.getId(), reused: false };
}

function completeSubmission_(payload) {
  var session = verifySession_(payload.uploadSession);
  if (payload.submissionId !== session.submissionId) throw new Error("Submission mismatch");
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    assertAllFilesPresent_(session);
    var properties = PropertiesService.getScriptProperties();
    var spreadsheet = SpreadsheetApp.openById(requiredProperty_(properties, "SPREADSHEET_ID"));
    var sheetName = properties.getProperty("SHEET_NAME") || "업로드기록";
    var sheet = spreadsheet.getSheetByName(sheetName) || spreadsheet.insertSheet(sheetName);
    ensureHeaders_(sheet);
    var submissions = spreadsheet.getSheetByName("_submissions") ||
      spreadsheet.insertSheet("_submissions");
    if (submissions.getLastRow() === 0) submissions.appendRow(["submissionId"]);
    var match = submissions.createTextFinder(session.submissionId).matchEntireCell(true).findNext();
    if (match) return { ok: true, duplicate: true };

    sheet.appendRow([
      new Date(),
      session.shelterName,
      session.animalName,
      session.photographerName,
      session.organizationName,
      session.folderUrl,
      session.photoCount
    ]);
    submissions.appendRow([session.submissionId]);
    submissions.hideSheet();
    return { ok: true, duplicate: false };
  } finally {
    lock.releaseLock();
  }
}

function validateMetadata_(payload) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      .test(String(payload.submissionId || ""))) throw new Error("Invalid submission ID");
  validateText_(payload.shelterName, 80, true);
  validateText_(payload.animalName, 80, true);
  validateText_(payload.photographerName, 60, true);
  validateText_(payload.organizationName || "", 80, false);
  if (payload.directPhotoConsent !== true || payload.promotionConsent !== true) {
    throw new Error("Consent required");
  }
  if (payload.honeypot !== "") throw new Error("Bot rejected");
  if (!Number.isInteger(payload.photoCount) || payload.photoCount < 1 || payload.photoCount > 10) {
    throw new Error("Invalid photo count");
  }
  if (!/^[0-9a-f]{64}$/.test(String(payload.requestFingerprint || ""))) {
    throw new Error("Invalid request fingerprint");
  }
}

function rateLimit_(fingerprint) {
  var cache = CacheService.getScriptCache();
  var key = "rate:" + fingerprint;
  var count = Number(cache.get(key) || "0");
  if (count >= 60) throw new Error("Rate limit exceeded");
  cache.put(key, String(count + 1), 3600);
}

function validateText_(value, max, required) {
  var text = String(value || "").trim();
  if ((required && !text) || text.length > max) throw new Error("Invalid text");
}

function safeSegment_(value) {
  var segment = String(value)
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!segment) throw new Error("Invalid folder name");
  return segment.slice(0, 100);
}

function getOrCreateFolder_(parent, name) {
  var folders = parent.getFoldersByName(name);
  return folders.hasNext() ? folders.next() : parent.createFolder(name);
}

function operationMarker_(submissionId, photoIndex, variant) {
  return submissionId + ":" + photoIndex + ":" + variant;
}

function findFileByDescription_(folder, marker) {
  var files = folder.getFiles();
  while (files.hasNext()) {
    var file = files.next();
    if (file.getDescription() === marker) return file;
  }
  return null;
}

function assertAllFilesPresent_(session) {
  var folders = {
    original: DriveApp.getFolderById(session.originalFolderId),
    watermarked: DriveApp.getFolderById(session.watermarkedFolderId)
  };
  ["original", "watermarked"].forEach(function(variant) {
    for (var index = 0; index < session.photoCount; index += 1) {
      var marker = operationMarker_(session.submissionId, index, variant);
      if (!findFileByDescription_(folders[variant], marker)) throw new Error("Missing image");
    }
  });
}

function ensureHeaders_(sheet) {
  var headers = ["제출일", "보호센터명", "아이이름", "촬영자명", "단체명", "드라이브폴더URL", "사진수"];
  if (sheet.getLastRow() === 0) sheet.appendRow(headers);
}

function signSession_(session) {
  var json = JSON.stringify(session);
  var body = Utilities.base64EncodeWebSafe(json, Utilities.Charset.UTF_8).replace(/=+$/, "");
  var signature = hmac_(body);
  return body + "." + signature;
}

function verifySession_(token) {
  var parts = String(token || "").split(".");
  if (parts.length !== 2 || !safeEqual_(parts[1], hmac_(parts[0]))) {
    throw new Error("Invalid upload session");
  }
  var session = JSON.parse(
    Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString()
  );
  if (Date.now() > session.expiresAt) throw new Error("Expired upload session");
  return session;
}

function hmac_(value) {
  var secret = requiredProperty_(
    PropertiesService.getScriptProperties(),
    "UPLOAD_SESSION_SIGNING_SECRET"
  );
  return Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(value, secret)
  ).replace(/=+$/, "");
}

function safeEqual_(left, right) {
  if (!left || !right || left.length !== right.length) return false;
  var mismatch = 0;
  for (var i = 0; i < left.length; i += 1) {
    mismatch |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return mismatch === 0;
}

function requiredProperty_(properties, name) {
  var value = properties.getProperty(name);
  if (!value) throw new Error("Missing Script Property: " + name);
  return value;
}
```

- [ ] **Step 3: Add the owner setup guide**

```markdown
# Google Apps Script Setup

1. Sign in to Google as `52bosomi@gmail.com`.
2. Create a private Drive folder named `MPZ_봉사자사진` and copy its folder ID.
3. Create a Google Sheet for upload records and copy its spreadsheet ID.
4. Open [Apps Script](https://script.google.com), create a project, and replace
   its files with `Code.gs` and `appsscript.json` from this directory.
5. In Project Settings > Script Properties, add:
   - `ROOT_FOLDER_ID`
   - `SPREADSHEET_ID`
   - `SHARED_SECRET`
   - `UPLOAD_SESSION_SIGNING_SECRET`
   - `SHEET_NAME` with value `업로드기록`
6. Choose Deploy > New deployment > Web app.
7. Set Execute as to `Me` and Who has access to `Anyone`.
8. Authorize Drive and Sheets access, then copy the deployed `/exec` URL.
9. Put that URL in Next.js as `GOOGLE_APPS_SCRIPT_URL`; put the same
   `SHARED_SECRET` value in `GOOGLE_APPS_SCRIPT_SECRET`.
10. Make a real two-photo submission. Confirm two files in `original`, two in
    `watermarked`, and one visible Sheet row with `사진수` equal to `2`.

Never share the Google password. Never commit Script Properties, `.env.local`,
or any secret value to Git.
```

- [ ] **Step 4: Verify Apps Script syntax locally**

Run:

```bash
node --check apps-script/Code.gs
node -e 'JSON.parse(require("fs").readFileSync("apps-script/appsscript.json","utf8")); console.log("manifest ok")'
```

Expected: no syntax error and `manifest ok`.

- [ ] **Step 5: Commit**

```bash
git add apps-script
git commit -m "feat: store submissions in google drive"
```

### Task 8: Complete Documentation and End-to-End Verification

**Files:**
- Create: `README.md`
- Modify: `.gitignore`
- Modify: `.env.example`

- [ ] **Step 1: Document local development and deployment**

````markdown
# MPZ Volunteer Photo Collector

모바일 봉사자가 로그인 없이 사진을 보내면 Google Drive와 Google Sheets에
정리하는 Next.js MVP입니다.

## Local Development

1. `npm install`
2. `cp .env.example .env.local`
3. `apps-script/README.md`에 따라 Google Apps Script를 배포합니다.
4. `.env.local`에 Apps Script URL과 공유 비밀값을 입력합니다.
5. `npm run dev`
6. `http://localhost:3000/photo-upload`를 엽니다.

## Environment

- `GOOGLE_APPS_SCRIPT_URL`: 배포된 Apps Script `/exec` URL
- `GOOGLE_APPS_SCRIPT_SECRET`: Apps Script `SHARED_SECRET`과 같은 값

## Upload Rules

- 한 번에 1-10장
- 원본 입력은 장당 최대 15MB
- JPEG, PNG, WebP, HEIC/HEIF 지원
- 긴 변 최대 3000px, JPEG 85%부터 시작
- Vercel 요청 한도를 위해 각 처리본은 최대 3.3MB까지 적응형 최적화
- `original` 최적화본과 `watermarked` 워터마크본을 모두 저장

## Drive Layout

```text
MPZ_봉사자사진/
└─ 보호센터명/
   └─ 아이이름/
      └─ YYYY-MM-DD_촬영자명/
         ├─ original/
         └─ watermarked/
```

## Sheet Columns

`제출일 | 보호센터명 | 아이이름 | 촬영자명 | 단체명 | 드라이브폴더URL | 사진수`

## Checks

Run `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build`.

## Vercel

Import the repository, keep the default Next.js settings, and add the two
environment variables above to Production and Preview. The Google Drive files
remain private to the owner account.
````

- [ ] **Step 2: Run the complete automated verification**

Run:

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

Expected: all tests pass, no type or lint errors, and Next.js reports a
successful production build containing `/photo-upload` and all three API
routes.

- [ ] **Step 3: Start the local app**

Run: `npm run dev`

Expected: Next.js prints a local URL, normally `http://localhost:3000`.

- [ ] **Step 4: Verify the page in a 390x844 browser viewport**

Check:

- `/` redirects to `/photo-upload`
- photo picker appears before text fields
- touch targets are at least 44 px high
- selecting 1-10 supported photos renders a removable list
- selecting 11 photos or a file over 15 MB shows a Korean error
- both consent boxes are required
- removed sentence is absent
- loading progress and retry UI fit without horizontal scrolling
- success panel exactly matches the approved copy

- [ ] **Step 5: Run a configured integration submission**

After the owner has configured Apps Script:

- Submit two photos with an organization name.
- Confirm four files in `original/` and `watermarked/` across the two variants.
- Confirm the watermark reads `단체명 / 촬영자명`.
- Confirm one visible Sheets row with `사진수 = 2`.
- Repeat the completion request and confirm no duplicate row.
- Submit without an organization and confirm watermark reads only the
  photographer name.

- [ ] **Step 6: Commit**

```bash
git add README.md .gitignore .env.example
git commit -m "docs: add setup and verification guide"
```

- [ ] **Step 7: Inspect final changes**

Run: `git status --short && git log --oneline --decorate -8`

Expected: clean worktree and focused commits for scaffold, validation, image
processing, orchestration, proxy routes, UI, Apps Script, and documentation.
