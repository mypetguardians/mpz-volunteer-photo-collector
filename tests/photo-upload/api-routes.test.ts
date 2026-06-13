import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as completePost } from "@/app/api/photo-upload/complete/route";
import { POST as startPost } from "@/app/api/photo-upload/start/route";
import { POST as uploadPost } from "@/app/api/photo-upload/upload/route";

const submissionId = "123e4567-e89b-42d3-a456-426614174000";

describe("photo upload API routes", () => {
  beforeEach(() => {
    process.env.GOOGLE_APPS_SCRIPT_URL = "https://example.test/exec";
    process.env.GOOGLE_APPS_SCRIPT_SECRET = "server-only-secret";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("rejects an encoded image larger than the safe request limit", async () => {
    const response = await uploadPost(
      new Request("http://localhost/api/photo-upload/upload", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          submissionId,
          uploadSession: "s".repeat(20),
          photoIndex: 0,
          variant: "original",
          base64: "a".repeat(4_400_001),
        }),
      }),
    );

    expect(response.status).toBe(413);
  });

  it("rejects watermarked variants from the public upload API", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await uploadPost(
      new Request("http://localhost/api/photo-upload/upload", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          submissionId,
          uploadSession: "s".repeat(20),
          photoIndex: 0,
          variant: "watermarked",
          base64: "YWJj",
        }),
      }),
    );

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not expose the Apps Script secret when upstream fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("upstream failure", { status: 500 })),
    );

    const response = await uploadPost(
      new Request("http://localhost/api/photo-upload/upload", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          submissionId,
          uploadSession: "s".repeat(20),
          photoIndex: 0,
          variant: "original",
          base64: "YWJj",
        }),
      }),
    );

    expect(await response.text()).not.toContain("server-only-secret");
  });

  it("adds a one-way request fingerprint when starting a submission", async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const request = JSON.parse(String(init?.body));
      expect(request.secret).toBe("server-only-secret");
      expect(request.payload.requestFingerprint).toMatch(/^[0-9a-f]{64}$/);
      expect(request.payload.requestFingerprint).not.toContain("203.0.113.10");
      return new Response(
        JSON.stringify({
          ok: true,
          uploadSession: "s".repeat(20),
          folderUrl: "https://drive.google.com/example",
          startedAt: new Date().toISOString(),
        }),
        { status: 200 },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await startPost(
      new Request("http://localhost/api/photo-upload/start", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "203.0.113.10",
        },
        body: JSON.stringify({
          submissionId,
          shelterName: "행복센터",
          animalName: "봄이",
          animalDescription: "사람을 좋아하고 산책을 즐겨요.",
          photographerName: "김봉사",
          organizationName: "",
          directPhotoConsent: true,
          promotionConsent: true,
          honeypot: "",
          photoCount: 1,
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("validates completion requests before proxying", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await completePost(
      new Request("http://localhost/api/photo-upload/complete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          submissionId: "not-a-uuid",
          uploadSession: "short",
        }),
      }),
    );

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
