import { NextResponse } from "next/server";

import { assertAdminRequest } from "@/lib/photo-admin/admin-auth";
import { listAdminSubmissions } from "@/lib/photo-admin/supabase-admin-service";

export async function GET(request: Request) {
  const authResponse = assertAdminRequest(request);
  if (authResponse) return authResponse;

  try {
    return NextResponse.json({
      ok: true,
      submissions: await listAdminSubmissions(),
    });
  } catch (error) {
    console.error("Failed to list admin photo submissions", error);
    return NextResponse.json(
      {
        ok: false,
        error: "사진 목록을 불러오지 못했습니다. 관리자 설정을 확인해 주세요.",
      },
      { status: 502 },
    );
  }
}
