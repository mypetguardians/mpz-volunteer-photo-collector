import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as selectionPost } from "@/app/api/admin/photo-files/selection/route";
import { POST as reviewStatusPost } from "@/app/api/admin/photo-submissions/review-status/route";
import { GET as submissionsGet } from "@/app/api/admin/photo-submissions/route";

const adminToken = "admin-test-token";
const photoFileId = "123e4567-e89b-42d3-a456-426614174111";
const secondPhotoFileId = "123e4567-e89b-42d3-a456-426614174112";
const submissionId = "123e4567-e89b-42d3-a456-426614174000";

describe("photo admin API routes", () => {
  beforeEach(() => {
    process.env.MPZ_ADMIN_TOKEN = adminToken;
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_ADMIN_KEY = "supabase-admin-key";
    process.env.SUPABASE_STORAGE_BUCKET = "volunteer-photos";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete process.env.MPZ_ADMIN_TOKEN;
    delete process.env.SUPABASE_ADMIN_KEY;
  });

  it("rejects admin list requests without the admin token", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await submissionsGet(
      new Request("http://localhost/api/admin/photo-submissions"),
    );

    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("lists completed submissions with temporary signed photo urls", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json([
          {
            id: submissionId,
            created_at: "2026-07-11T14:00:00.000Z",
            completed_at: "2026-07-11T14:01:00.000Z",
            status: "completed",
            shelter_name: "서울시립 동물복지 지원센터",
            animal_name: "마롱",
            animal_description: "사람을 좋아해요.",
            photographer_name: "유가희",
            organization_name: "단체",
            volunteer_phone_last4: "1234",
            review_status: "pending",
            photo_count: 1,
          },
        ]),
      )
      .mockResolvedValueOnce(
        Response.json([
          {
            id: photoFileId,
            submission_id: submissionId,
            created_at: "2026-07-11T14:00:30.000Z",
            photo_index: 0,
            storage_bucket: "volunteer-photos",
            storage_path: `original/2026-07-11/${submissionId}/photo_01.jpg`,
            original_file_name: "marong.jpg",
            content_type: "image/jpeg",
            byte_size: 1234,
            selected_for_promotion: false,
            watermark_status: "pending",
            watermarked_storage_path: null,
          },
          {
            id: secondPhotoFileId,
            submission_id: submissionId,
            created_at: "2026-07-11T14:00:31.000Z",
            photo_index: 1,
            storage_bucket: "volunteer-photos",
            storage_path: `original/2026-07-11/${submissionId}/photo_02.jpg`,
            original_file_name: "marong-2.jpg",
            content_type: "image/jpeg",
            byte_size: 5678,
            selected_for_promotion: true,
            watermark_status: "requested",
            watermarked_storage_path: null,
          },
        ]),
      )
      .mockResolvedValueOnce(
        Response.json([
          {
            signedURL:
              `/object/sign/volunteer-photos/original/2026-07-11/${submissionId}/photo_01.jpg?token=signed-1`,
          },
          {
            signedURL:
              `/object/sign/volunteer-photos/original/2026-07-11/${submissionId}/photo_02.jpg?token=signed-2`,
          },
        ]),
      )
      .mockResolvedValueOnce(
        Response.json([
          {
            signedURL:
              `/object/sign/volunteer-photos/render/image/authenticated/original/2026-07-11/${submissionId}/photo_01.jpg?token=thumb-1`,
          },
          {
            signedURL:
              `/object/sign/volunteer-photos/render/image/authenticated/original/2026-07-11/${submissionId}/photo_02.jpg?token=thumb-2`,
          },
        ]),
      );
    vi.stubGlobal("fetch", fetchMock);

    const response = await submissionsGet(
      new Request("http://localhost/api/admin/photo-submissions", {
        headers: { "x-admin-token": adminToken },
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      submissions: [
        {
          id: submissionId,
          animalName: "마롱",
          volunteerPhoneLast4: "1234",
          reviewStatus: "pending",
          photos: [
            {
              id: photoFileId,
              signedUrl:
                `https://example.supabase.co/storage/v1/object/sign/volunteer-photos/original/2026-07-11/${submissionId}/photo_01.jpg?token=signed-1`,
              thumbnailUrl:
                `https://example.supabase.co/storage/v1/object/sign/volunteer-photos/render/image/authenticated/original/2026-07-11/${submissionId}/photo_01.jpg?token=thumb-1`,
            },
            {
              id: secondPhotoFileId,
              signedUrl:
                `https://example.supabase.co/storage/v1/object/sign/volunteer-photos/original/2026-07-11/${submissionId}/photo_02.jpg?token=signed-2`,
              thumbnailUrl:
                `https://example.supabase.co/storage/v1/object/sign/volunteer-photos/render/image/authenticated/original/2026-07-11/${submissionId}/photo_02.jpg?token=thumb-2`,
            },
          ],
        },
      ],
    });
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      "/rest/v1/photo_submissions",
    );
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(String(fetchMock.mock.calls[2]?.[0])).toContain(
      "/storage/v1/object/sign/volunteer-photos",
    );
    expect(JSON.parse(String(fetchMock.mock.calls[2]?.[1]?.body))).toEqual({
      expiresIn: 3600,
      paths: [
        `original/2026-07-11/${submissionId}/photo_01.jpg`,
        `original/2026-07-11/${submissionId}/photo_02.jpg`,
      ],
    });
    expect(String(fetchMock.mock.calls[3]?.[0])).toContain(
      "/storage/v1/object/sign/volunteer-photos",
    );
    expect(JSON.parse(String(fetchMock.mock.calls[3]?.[1]?.body))).toEqual({
      expiresIn: 3600,
      paths: [
        `original/2026-07-11/${submissionId}/photo_01.jpg`,
        `original/2026-07-11/${submissionId}/photo_02.jpg`,
      ],
      transform: {
        width: 360,
        height: 360,
        resize: "cover",
        quality: 60,
      },
    });
  });

  it("marks selected photos as requested for watermark generation", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json([{ watermark_status: "pending" }]))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await selectionPost(
      new Request("http://localhost/api/admin/photo-files/selection", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-admin-token": adminToken,
        },
        body: JSON.stringify({
          photoFileId,
          selected: true,
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(fetchMock.mock.calls[1]?.[1]?.method).toBe("PATCH");
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({
      selected_for_promotion: true,
      watermark_status: "requested",
    });
  });

  it("marks submissions as review completed", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(null, {
        status: 204,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await reviewStatusPost(
      new Request("http://localhost/api/admin/photo-submissions/review-status", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-admin-token": adminToken,
        },
        body: JSON.stringify({
          submissionId,
          reviewStatus: "completed",
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe("PATCH");
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      review_status: "completed",
    });
  });
});
