import { NextResponse } from "next/server";
import { z } from "zod";

import { callAppsScript } from "@/lib/photo-upload/apps-script-client";

const uploadSchema = z.object({
  submissionId: z.uuid(),
  uploadSession: z.string().min(20),
  photoIndex: z.number().int().min(0).max(9),
  variant: z.enum(["original", "watermarked"]),
  base64: z.string().min(1).max(4_400_000),
});

export async function POST(request: Request) {
  try {
    const input = uploadSchema.parse(await request.json());
    const result = await callAppsScript<{ ok: true; fileId?: string }>(
      "uploadImage",
      input,
    );

    return NextResponse.json(result);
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
