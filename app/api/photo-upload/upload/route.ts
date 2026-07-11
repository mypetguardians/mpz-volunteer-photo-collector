import { NextResponse } from "next/server";
import { z } from "zod";

import { uploadOriginalImage } from "@/lib/photo-upload/supabase-service";
import { verifyUploadSession } from "@/lib/photo-upload/upload-session";

const uploadSchema = z.object({
  submissionId: z.uuid(),
  uploadSession: z.string().min(20),
  photoIndex: z.number().int().min(0).max(9),
  variant: z.literal("original"),
  fileName: z.string().trim().min(1).max(255),
  contentType: z.literal("image/jpeg"),
  base64: z.string().min(1).max(4_400_000),
});

export async function POST(request: Request) {
  try {
    const input = uploadSchema.parse(await request.json());
    const secret = process.env.SUPABASE_UPLOAD_SESSION_SECRET;
    if (!secret) {
      throw new Error("Supabase upload session secret is not configured.");
    }
    const session = verifyUploadSession(input.uploadSession, secret);
    if (
      session.submissionId !== input.submissionId ||
      input.photoIndex >= session.photoCount
    ) {
      throw new Error("Upload session mismatch.");
    }
    const result = await uploadOriginalImage({
      submissionId: input.submissionId,
      photoIndex: input.photoIndex,
      originalPrefix: session.originalPrefix,
      originalFileName: input.fileName,
      contentType: input.contentType,
      bytes: Buffer.from(input.base64, "base64"),
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (
      error instanceof z.ZodError &&
      error.issues.some((issue) => issue.path[0] === "base64")
    ) {
      return NextResponse.json(
        { ok: false, error: "사진 용량이 너무 큽니다." },
        { status: 413 },
      );
    }
    if (error instanceof z.ZodError || error instanceof SyntaxError) {
      return NextResponse.json(
        { ok: false, error: "사진 업로드 정보를 확인해 주세요." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      {
        ok: false,
        error: "사진 업로드에 실패했습니다. 잠시 후 다시 시도해 주세요.",
      },
      { status: 502 },
    );
  }
}
