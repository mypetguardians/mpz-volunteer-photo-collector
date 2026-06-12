import { NextResponse } from "next/server";
import { z } from "zod";

import { callAppsScript } from "@/lib/photo-upload/apps-script-client";

const completeSchema = z.object({
  submissionId: z.uuid(),
  uploadSession: z.string().min(20),
});

export async function POST(request: Request) {
  try {
    const input = completeSchema.parse(await request.json());
    const result = await callAppsScript<{ ok: true }>(
      "completeSubmission",
      input,
    );

    return NextResponse.json(result);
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
