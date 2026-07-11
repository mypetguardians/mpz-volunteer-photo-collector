import { createHmac } from "node:crypto";

import { NextResponse } from "next/server";
import { z } from "zod";

import type { StartResponse } from "@/lib/photo-upload/contracts";
import {
  createSubmission,
  originalPrefixFor,
} from "@/lib/photo-upload/supabase-service";
import { signUploadSession } from "@/lib/photo-upload/upload-session";
import { validateMetadata } from "@/lib/photo-upload/validation";

function clientFingerprint(request: Request, secret: string): string {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";

  return createHmac("sha256", secret).update(ip).digest("hex");
}

export async function POST(request: Request) {
  try {
    const metadata = validateMetadata(await request.json());
    const secret = process.env.SUPABASE_UPLOAD_SESSION_SECRET;
    if (!secret) {
      throw new Error("Supabase upload session secret is not configured.");
    }
    const storagePrefix = originalPrefixFor(metadata.submissionId);
    await createSubmission({
      metadata,
      requestFingerprint: clientFingerprint(request, secret),
    });

    const result: StartResponse = {
      ok: true,
      uploadSession: signUploadSession(
        {
          submissionId: metadata.submissionId,
          photoCount: metadata.photoCount,
          originalPrefix: storagePrefix,
          expiresAt: Date.now() + 60 * 60 * 1000,
        },
        secret,
      ),
      storagePrefix,
      startedAt: new Date().toISOString(),
    };

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError) {
      return NextResponse.json(
        { ok: false, error: "제출 정보를 확인해 주세요." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      {
        ok: false,
        error: "사진 저장 서비스를 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.",
      },
      { status: 502 },
    );
  }
}
