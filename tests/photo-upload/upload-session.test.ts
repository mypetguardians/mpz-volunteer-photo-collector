import { describe, expect, it } from "vitest";

import {
  signUploadSession,
  verifyUploadSession,
} from "@/lib/photo-upload/upload-session";

describe("upload session", () => {
  it("round-trips a signed upload session", () => {
    const payload = {
      submissionId: "123e4567-e89b-42d3-a456-426614174000",
      photoCount: 2,
      originalPrefix:
        "original/2026-07-11/123e4567-e89b-42d3-a456-426614174000",
      expiresAt: Date.now() + 60_000,
    };

    const token = signUploadSession(payload, "secret");

    expect(verifyUploadSession(token, "secret")).toEqual(payload);
  });

  it("rejects tampered tokens", () => {
    const token = signUploadSession(
      {
        submissionId: "123e4567-e89b-42d3-a456-426614174000",
        photoCount: 1,
        originalPrefix:
          "original/2026-07-11/123e4567-e89b-42d3-a456-426614174000",
        expiresAt: Date.now() + 60_000,
      },
      "secret",
    );

    expect(() =>
      verifyUploadSession(`${token.slice(0, -1)}x`, "secret"),
    ).toThrow("Invalid upload session");
  });
});
