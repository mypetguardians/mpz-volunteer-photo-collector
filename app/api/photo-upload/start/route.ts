import { createHmac } from "node:crypto";

import { NextResponse } from "next/server";
import { z } from "zod";

import {
  AppsScriptError,
  callAppsScript,
} from "@/lib/photo-upload/apps-script-client";
import type { StartResponse } from "@/lib/photo-upload/contracts";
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
    const secret = process.env.GOOGLE_APPS_SCRIPT_SECRET;
    if (!secret) {
      throw new AppsScriptError("Google upload service is not configured.");
    }
    const result = await callAppsScript<StartResponse>("startSubmission", {
      ...metadata,
      requestFingerprint: clientFingerprint(request, secret),
    });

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
