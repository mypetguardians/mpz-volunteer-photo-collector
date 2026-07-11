import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as completePost } from "@/app/api/photo-upload/complete/route";
import { POST as startPost } from "@/app/api/photo-upload/start/route";
import { POST as uploadPost } from "@/app/api/photo-upload/upload/route";
import { signUploadSession } from "@/lib/photo-upload/upload-session";

const submissionId = "123e4567-e89b-42d3-a456-426614174000";
const uploadSession = signUploadSession(
  {
    submissionId,
    photoCount: 1,
    originalPrefix: `original/2026-07-11/${submissionId}`,
    expiresAt: Date.now() + 60_000,
  },
  "server-only-secret",
);

describe("photo upload API routes", () => {
  beforeEach(() => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_ANON_KEY = "supabase-anon-key";
    process.env.SUPABASE_UPLOAD_SESSION_SECRET = "server-only-secret";
    process.env.SUPABASE_STORAGE_BUCKET = "volunteer-photos";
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
          uploadSession,
          photoIndex: 0,
          variant: "original",
          fileName: "bomi.jpg",
          contentType: "image/jpeg",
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
          uploadSession,
          photoIndex: 0,
          variant: "watermarked",
          fileName: "bomi.jpg",
          contentType: "image/jpeg",
          base64: "YWJj",
        }),
      }),
    );

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not expose Supabase credentials when upstream fails", async () => {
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
          uploadSession,
          photoIndex: 0,
          variant: "original",
          fileName: "bomi.jpg",
          contentType: "image/jpeg",
          base64: "YWJj",
        }),
      }),
    );

    const body = await response.text();
    expect(body).not.toContain("supabase-anon-key");
    expect(body).not.toContain("server-only-secret");
  });

  it("adds a one-way request fingerprint when starting a submission", async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const request = JSON.parse(String(init?.body));
      expect(request.request_fingerprint).toMatch(/^[0-9a-f]{64}$/);
      expect(request.request_fingerprint).not.toContain("203.0.113.10");
      expect(request.volunteer_phone_last4).toBe("1234");
      expect(request.volunteer_user_id).toBeUndefined();
      return new Response(null, { status: 201 });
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
          volunteerPhoneLast4: "1234",
          directPhotoConsent: true,
          promotionConsent: true,
          honeypot: "",
          photoCount: 1,
        }),
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      storagePrefix: expect.stringContaining(submissionId),
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("uploads the original image to Supabase Storage and records the file row", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await uploadPost(
      new Request("http://localhost/api/photo-upload/upload", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          submissionId,
          uploadSession,
          photoIndex: 0,
          variant: "original",
          fileName: "bomi.jpg",
          contentType: "image/jpeg",
          base64: "YWJj",
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      `/storage/v1/object/volunteer-photos/original/2026-07-11/${submissionId}/photo_01.jpg`,
    );
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe("POST");
    expect(fetchMock.mock.calls[0]?.[1]?.headers).not.toMatchObject({
      "x-upsert": expect.any(String),
    });
    const record = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    expect(record).toMatchObject({
      submission_id: submissionId,
      photo_index: 0,
      variant: "original",
      original_file_name: "bomi.jpg",
      byte_size: 3,
    });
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

  it("completes a submission through the Supabase RPC", async () => {
    const fetchMock = vi.fn<typeof fetch>(
      async () => new Response(null, { status: 204 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await completePost(
      new Request("http://localhost/api/photo-upload/complete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          submissionId,
          uploadSession,
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      "/rest/v1/rpc/complete_photo_submission",
    );
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      target_submission_id: submissionId,
    });
  });
});
