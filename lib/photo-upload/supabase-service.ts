import type { SubmissionMetadata } from "./contracts";

const DEFAULT_BUCKET = "volunteer-photos";

type SupabaseConfig = {
  url: string;
  apiKey: string;
  bucket: string;
};

export type CreateSubmissionInput = {
  metadata: SubmissionMetadata;
  requestFingerprint: string;
};

export type UploadOriginalInput = {
  submissionId: string;
  photoIndex: number;
  originalPrefix: string;
  originalFileName: string;
  contentType: string;
  bytes: Buffer;
};

function config(): SupabaseConfig {
  const url = process.env.SUPABASE_URL;
  const apiKey =
    process.env.SUPABASE_ANON_KEY ||
    process.env.SUPABASE_API_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !apiKey) {
    throw new Error("Supabase upload service is not configured.");
  }

  return {
    url: url.replace(/\/$/, ""),
    apiKey,
    bucket: process.env.SUPABASE_STORAGE_BUCKET || DEFAULT_BUCKET,
  };
}

function headers(configValue: SupabaseConfig): HeadersInit {
  return {
    apikey: configValue.apiKey,
    authorization: `Bearer ${configValue.apiKey}`,
  };
}

async function assertOk(response: Response): Promise<void> {
  if (!response.ok) {
    throw new Error(await response.text());
  }
}

function isMissingVolunteerPhoneColumn(errorText: string): boolean {
  return (
    errorText.includes("volunteer_phone_last4") &&
    (errorText.includes("Could not find") ||
      errorText.includes("schema cache") ||
      errorText.includes("column"))
  );
}

function todaySeoul(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function originalPrefixFor(submissionId: string): string {
  return `original/${todaySeoul()}/${submissionId}`;
}

export async function createSubmission({
  metadata,
  requestFingerprint,
}: CreateSubmissionInput): Promise<void> {
  const supabase = config();
  const body = {
    id: metadata.submissionId,
    shelter_name: metadata.shelterName,
    animal_name: metadata.animalName,
    animal_description: metadata.animalDescription,
    photographer_name: metadata.photographerName,
    organization_name: metadata.organizationName,
    volunteer_phone_last4: metadata.volunteerPhoneLast4,
    photo_count: metadata.photoCount,
    direct_photo_consent: metadata.directPhotoConsent,
    promotion_consent: metadata.promotionConsent,
    request_fingerprint: requestFingerprint,
  };
  const response = await fetch(`${supabase.url}/rest/v1/photo_submissions`, {
    method: "POST",
    headers: {
      ...headers(supabase),
      "content-type": "application/json",
      prefer: "return=minimal",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorText = await response.text();
    if (isMissingVolunteerPhoneColumn(errorText)) {
      const { volunteer_phone_last4: _ignored, ...fallbackBody } = body;
      void _ignored;
      const fallbackResponse = await fetch(
        `${supabase.url}/rest/v1/photo_submissions`,
        {
          method: "POST",
          headers: {
            ...headers(supabase),
            "content-type": "application/json",
            prefer: "return=minimal",
          },
          body: JSON.stringify(fallbackBody),
        },
      );
      await assertOk(fallbackResponse);
      return;
    }
    throw new Error(errorText);
  }

  await assertOk(response);
}

export async function uploadOriginalImage({
  submissionId,
  photoIndex,
  originalPrefix,
  originalFileName,
  contentType,
  bytes,
}: UploadOriginalInput): Promise<{ storagePath: string }> {
  const supabase = config();
  const number = String(photoIndex + 1).padStart(2, "0");
  const storagePath = `${originalPrefix}/photo_${number}.jpg`;
  const uploadResponse = await fetch(
    `${supabase.url}/storage/v1/object/${supabase.bucket}/${storagePath}`,
    {
      method: "POST",
      headers: {
        ...headers(supabase),
        "content-type": "image/jpeg",
      },
      body: new Blob([new Uint8Array(bytes)], { type: "image/jpeg" }),
    },
  );

  await assertOk(uploadResponse);

  const recordResponse = await fetch(
    `${supabase.url}/rest/v1/photo_files`,
    {
      method: "POST",
      headers: {
        ...headers(supabase),
        "content-type": "application/json",
        prefer: "return=minimal",
      },
      body: JSON.stringify({
        submission_id: submissionId,
        photo_index: photoIndex,
        variant: "original",
        storage_bucket: supabase.bucket,
        storage_path: storagePath,
        original_file_name: originalFileName,
        content_type: contentType || "image/jpeg",
        byte_size: bytes.byteLength,
      }),
    },
  );

  await assertOk(recordResponse);

  return { storagePath };
}

export async function completeSubmission(
  submissionId: string,
  _photoCount: number,
): Promise<void> {
  void _photoCount;

  const supabase = config();
  const completeResponse = await fetch(
    `${supabase.url}/rest/v1/rpc/complete_photo_submission`,
    {
      method: "POST",
      headers: {
        ...headers(supabase),
        "content-type": "application/json",
        prefer: "return=minimal",
      },
      body: JSON.stringify({
        target_submission_id: submissionId,
      }),
    },
  );

  await assertOk(completeResponse);
}
