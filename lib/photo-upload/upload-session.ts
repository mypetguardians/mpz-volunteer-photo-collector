import { createHmac, timingSafeEqual } from "node:crypto";

export type UploadSessionPayload = {
  submissionId: string;
  photoCount: number;
  originalPrefix: string;
  expiresAt: number;
};

function base64UrlEncode(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

function base64UrlDecode(value: string): string {
  return Buffer.from(value, "base64url").toString("utf8");
}

function hmac(value: string, secret: string): string {
  return createHmac("sha256", secret).update(value).digest("base64url");
}

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}

export function signUploadSession(
  payload: UploadSessionPayload,
  secret: string,
): string {
  const body = base64UrlEncode(JSON.stringify(payload));
  return `${body}.${hmac(body, secret)}`;
}

export function verifyUploadSession(
  token: string,
  secret: string,
): UploadSessionPayload {
  const [body, signature] = token.split(".");

  if (!body || !signature || !safeEqual(signature, hmac(body, secret))) {
    throw new Error("Invalid upload session");
  }

  const payload = JSON.parse(base64UrlDecode(body)) as UploadSessionPayload;
  if (Date.now() > payload.expiresAt) {
    throw new Error("Expired upload session");
  }

  return payload;
}
