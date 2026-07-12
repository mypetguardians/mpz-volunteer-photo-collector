import { NextResponse } from "next/server";
import { z } from "zod";

import { assertAdminRequest } from "@/lib/photo-admin/admin-auth";
import { setSubmissionReviewStatus } from "@/lib/photo-admin/supabase-admin-service";

const reviewStatusSchema = z.object({
  submissionId: z.uuid(),
  reviewStatus: z.enum(["pending", "completed"]),
});

export async function POST(request: Request) {
  const authResponse = assertAdminRequest(request);
  if (authResponse) return authResponse;

  try {
    const result = await setSubmissionReviewStatus(
      reviewStatusSchema.parse(await request.json()),
    );
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("Failed to update admin submission review status", error);
    const status =
      error instanceof z.ZodError || error instanceof SyntaxError ? 400 : 502;
    return NextResponse.json(
      {
        ok: false,
        error:
          status === 400
            ? "처리 상태 정보를 확인해 주세요."
            : "처리 상태를 저장하지 못했습니다.",
      },
      { status },
    );
  }
}
