import { describe, expect, it, vi } from "vitest";

import {
  uploadSubmission,
  type UploadProgress,
} from "@/lib/photo-upload/orchestrator";

const metadata = {
  submissionId: "123e4567-e89b-42d3-a456-426614174000",
  shelterName: "행복센터",
  animalName: "봄이",
  animalDescription: "사람을 좋아해요.",
  photographerName: "김봉사",
  organizationName: "MPZ 봉사단",
  directPhotoConsent: true,
  promotionConsent: true,
  honeypot: "",
  photoCount: 2,
} as const;

describe("uploadSubmission", () => {
  it("reports processing, byte transfer, Drive saving, and completion progress", async () => {
    const progress: UploadProgress[] = [];

    await uploadSubmission({
      files: [new File(["a"], "a.jpg", { type: "image/jpeg" })],
      label: "김봉사",
      metadata: { ...metadata, photoCount: 1 },
      process: async (_file, _label, onStage) => {
        onStage?.("decoding");
        onStage?.("optimizing");
        onStage?.("watermarking");
        return {
          original: new Blob(["0123456789"]),
          watermarked: new Blob(["0123456789"]),
        };
      },
      start: async () => ({ uploadSession: "session" }),
      upload: async ({ onByteProgress }) => {
        onByteProgress?.({ loaded: 5, total: 10 });
        onByteProgress?.({ loaded: 10, total: 10 });
      },
      complete: async () => undefined,
      onProgress: (value) => progress.push(value),
    });

    expect(progress).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          phase: "processing",
          stage: "optimizing",
          photoCurrent: 1,
          photoTotal: 1,
          percent: 7,
        }),
        expect.objectContaining({
          phase: "transferring",
          photoCurrent: 1,
          photoTotal: 1,
          percent: 55,
        }),
        expect.objectContaining({
          phase: "saving",
          photoCurrent: 1,
          photoTotal: 1,
          percent: 93,
        }),
        expect.objectContaining({
          phase: "completing",
          photoCurrent: 1,
          photoTotal: 1,
          percent: 95,
        }),
      ]),
    );
  });

  it("uploads both variants concurrently and prepares the next photo", async () => {
    const calls: string[] = [];
    let releaseFirstPhotoUploads: () => void = () => undefined;
    const firstPhotoUploads = new Promise<void>((resolve) => {
      releaseFirstPhotoUploads = resolve;
    });

    const submission = uploadSubmission({
      files: [
        new File(["a"], "a.jpg", { type: "image/jpeg" }),
        new File(["b"], "b.jpg", { type: "image/jpeg" }),
      ],
      label: "MPZ 봉사단 / 김봉사",
      metadata,
      process: async (file) => {
        calls.push(`process:${file.name}`);
        return {
          original: new Blob(["original"]),
          watermarked: new Blob(["watermarked"]),
        };
      },
      start: async () => ({ uploadSession: "session" }),
      upload: async ({ photoIndex, variant }) => {
        calls.push(`upload:${photoIndex}:${variant}`);
        if (photoIndex === 0) {
          await firstPhotoUploads;
        }
      },
      complete: async () => {
        calls.push("complete");
      },
      onProgress: vi.fn(),
    });

    await vi.waitFor(() => {
      expect(calls).toEqual(
        expect.arrayContaining([
          "process:a.jpg",
          "process:b.jpg",
          "upload:0:original",
          "upload:0:watermarked",
        ]),
      );
    });
    expect(calls).not.toContain("upload:1:original");

    releaseFirstPhotoUploads();
    await submission;

    expect(calls).toEqual(
      expect.arrayContaining([
        "upload:1:original",
        "upload:1:watermarked",
        "complete",
      ]),
    );
    expect(calls.at(-1)).toBe("complete");
  });

  it("retries an individual failed operation twice before succeeding", async () => {
    let originalAttempts = 0;

    await uploadSubmission({
      files: [new File(["a"], "a.jpg", { type: "image/jpeg" })],
      label: "김봉사",
      metadata: { ...metadata, photoCount: 1 },
      process: async () => ({
        original: new Blob(["original"]),
        watermarked: new Blob(["watermarked"]),
      }),
      start: async () => ({ uploadSession: "session" }),
      upload: async ({ variant }) => {
        if (variant === "original") {
          originalAttempts += 1;
          if (originalAttempts < 3) throw new Error("temporary");
        }
      },
      complete: async () => undefined,
      onProgress: vi.fn(),
      sleep: async () => undefined,
    });

    expect(originalAttempts).toBe(3);
  });

  it("skips completed operations when retrying the same submission", async () => {
    const calls: string[] = [];
    const completedOperations = new Set(["0:original"]);

    await uploadSubmission({
      files: [new File(["a"], "a.jpg", { type: "image/jpeg" })],
      label: "김봉사",
      metadata: { ...metadata, photoCount: 1 },
      process: async () => ({
        original: new Blob(["original"]),
        watermarked: new Blob(["watermarked"]),
      }),
      start: async () => ({ uploadSession: "session" }),
      upload: async ({ variant }) => {
        calls.push(variant);
      },
      complete: async () => undefined,
      onProgress: vi.fn(),
      completedOperations,
    });

    expect(calls).toEqual(["watermarked"]);
    expect(completedOperations).toEqual(
      new Set(["0:original", "0:watermarked"]),
    );
  });

  it("does not complete when an upload still fails after retries", async () => {
    const complete = vi.fn();

    await expect(
      uploadSubmission({
        files: [new File(["a"], "a.jpg", { type: "image/jpeg" })],
        label: "김봉사",
        metadata: { ...metadata, photoCount: 1 },
        process: async () => ({
          original: new Blob(["original"]),
          watermarked: new Blob(["watermarked"]),
        }),
        start: async () => ({ uploadSession: "session" }),
        upload: async () => {
          throw new Error("still failing");
        },
        complete,
        onProgress: vi.fn(),
        sleep: async () => undefined,
      }),
    ).rejects.toThrow("still failing");

    expect(complete).not.toHaveBeenCalled();
  });
});
