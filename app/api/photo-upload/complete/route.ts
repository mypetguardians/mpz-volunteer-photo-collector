import { NextResponse } from "next/server";
import { z } from "zod";

import { completeSubmission } from "@/lib/photo-upload/supabase-service";
import { verifyUploadSession } from "@/lib/photo-upload/upload-session";

const completeSchema = z.object({
  submissionId: z.uuid(),
  uploadSession: z.string().min(20),
});

export async function POST(request: Request) {
  try {
    const input = completeSchema.parse(await request.json());
    const secret = process.env.SUPABASE_UPLOAD_SESSION_SECRET;
    if (!secret) {
      throw new Error("Supabase upload session secret is not configured.");
    }
    const session = verifyUploadSession(input.uploadSession, secret);
    if (session.submissionId !== input.submissionId) {
      throw new Error("Upload session mismatch.");
    }
    await completeSubmission(input.submissionId, session.photoCount);

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError) {
      return NextResponse.json(
        { ok: false, error: "제출 완료 정보를 확인해 주세요." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      {
        ok: false,
        error: "제출 완료 처리에 실패했습니다. 잠시 후 다시 시도해 주세요.",
      },
      { status: 502 },
    );
  }
}
