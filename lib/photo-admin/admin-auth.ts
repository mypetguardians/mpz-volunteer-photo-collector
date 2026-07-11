import { timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  if (leftBuffer.length !== rightBuffer.length) return false;
  return timingSafeEqual(leftBuffer, rightBuffer);
}

export function assertAdminRequest(request: Request): NextResponse | null {
  const expected = process.env.MPZ_ADMIN_TOKEN;
  if (!expected) {
    return NextResponse.json(
      { ok: false, error: "관리자 접근 설정이 필요합니다." },
      { status: 503 },
    );
  }

  const token = request.headers.get("x-admin-token") || "";
  if (!token || !safeEqual(token, expected)) {
    return NextResponse.json(
      { ok: false, error: "관리자 인증이 필요합니다." },
      { status: 401 },
    );
  }

  return null;
}
