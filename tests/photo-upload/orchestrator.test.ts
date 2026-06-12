import { describe, expect, it, vi } from "vitest";

import { uploadSubmission } from "@/lib/photo-upload/orchestrator";

const metadata = {
  submissionId: "123e4567-e89b-42d3-a456-426614174000",
  shelterName: "행복센터",
  animalName: "봄이",
  photographerName: "김봉사",
  organizationName: "MPZ 봉사단",
  directPhotoConsent: true,
  promotionConsent: true,
  honeypot: "",
  photoCount: 2,
} as const;

describe("uploadSubmission", () => {
  it("uploads original then watermark for each photo before completing", async () => {
    const calls: string[] = [];

    await uploadSubmission({
      files: [
        new File(["a"], "a.jpg", { type: "image/jpeg" }),
        new File(["b"], "b.jpg", { type: "image/jpeg" }),
      ],
      label: "MPZ 봉사단 / 김봉사",
      metadata,
      process: async () => ({
        original: new Blob(["original"]),
        watermarked: new Blob(["watermarked"]),
      }),
      start: async () => ({ uploadSession: "session" }),
      upload: async ({ photoIndex, variant }) => {
        calls.push(`${photoIndex}:${variant}`);
      },
      complete: async () => {
        calls.push("complete");
      },
      onProgress: vi.fn(),
    });

    expect(calls).toEqual([
      "0:original",
      "0:watermarked",
      "1:original",
      "1:watermarked",
      "complete",
    ]);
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
