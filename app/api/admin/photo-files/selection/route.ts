import { NextResponse } from "next/server";
import { z } from "zod";

import { assertAdminRequest } from "@/lib/photo-admin/admin-auth";
import { setPhotoSelection } from "@/lib/photo-admin/supabase-admin-service";

const selectionSchema = z.object({
  photoFileId: z.uuid(),
  selected: z.boolean(),
});

export async function POST(request: Request) {
  const authResponse = assertAdminRequest(request);
  if (authResponse) return authResponse;

  try {
    await setPhotoSelection(selectionSchema.parse(await request.json()));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to update admin photo selection", error);
    const status =
      error instanceof z.ZodError || error instanceof SyntaxError ? 400 : 502;
    return NextResponse.json(
      {
        ok: false,
        error:
          status === 400
            ? "사진 선택 정보를 확인해 주세요."
            : "사진 선택 상태를 저장하지 못했습니다.",
      },
      { status },
    );
  }
}
