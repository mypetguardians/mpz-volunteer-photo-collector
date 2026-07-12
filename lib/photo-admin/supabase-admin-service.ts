import { createWatermarkedJpeg } from "./watermark";

const DEFAULT_BUCKET = "volunteer-photos";
const SIGNED_URL_EXPIRES_IN_SECONDS = 60 * 60;
const ADMIN_THUMBNAIL_TRANSFORM = {
  width: 360,
  height: 360,
  resize: "cover",
  quality: 60,
} as const;

type SupabaseAdminConfig = {
  url: string;
  apiKey: string;
  bucket: string;
};

type SubmissionRow = {
  id: string;
  created_at: string;
  completed_at: string | null;
  status: string;
  review_status?: ReviewStatus;
  shelter_name: string;
  animal_name: string;
  animal_description: string;
  photographer_name: string;
  organization_name: string;
  volunteer_phone_last4?: string;
  photo_count: number;
};

type PhotoFileRow = {
  id: string;
  submission_id: string;
  created_at: string;
  photo_index: number;
  storage_bucket: string;
  storage_path: string;
  original_file_name: string;
  content_type: string;
  byte_size: number;
  selected_for_promotion: boolean;
  watermark_status: string;
  watermarked_storage_path: string | null;
};

type SubmissionWatermarkRow = Pick<
  SubmissionRow,
  "photographer_name" | "organization_name"
>;

export type AdminPhotoFile = {
  id: string;
  photoIndex: number;
  signedUrl: string;
  thumbnailUrl: string;
  watermarkedUrl: string;
  originalFileName: string;
  byteSize: number;
  selectedForPromotion: boolean;
  watermarkStatus: string;
};

export type AdminSubmission = {
  id: string;
  createdAt: string;
  completedAt: string | null;
  reviewStatus: ReviewStatus;
  shelterName: string;
  animalName: string;
  animalDescription: string;
  photographerName: string;
  organizationName: string;
  volunteerPhoneLast4: string;
  photoCount: number;
  photos: AdminPhotoFile[];
};

export type SetPhotoSelectionInput = {
  photoFileId: string;
  selected: boolean;
};

export type ReviewStatus = "pending" | "completed";

export type SetSubmissionReviewStatusInput = {
  submissionId: string;
  reviewStatus: ReviewStatus;
};

export type SetSubmissionReviewStatusResult = {
  watermarkedPhotos: Array<{
    id: string;
    watermarkedUrl: string;
  }>;
};

function config(): SupabaseAdminConfig {
  const url = process.env.SUPABASE_URL;
  const apiKey =
    process.env.SUPABASE_ADMIN_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !apiKey) {
    throw new Error("Supabase admin service is not configured.");
  }

  return {
    url: url.replace(/\/$/, ""),
    apiKey,
    bucket: process.env.SUPABASE_STORAGE_BUCKET || DEFAULT_BUCKET,
  };
}

function headers(configValue: SupabaseAdminConfig): HeadersInit {
  return {
    apikey: configValue.apiKey,
    authorization: `Bearer ${configValue.apiKey}`,
  };
}

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    throw new Error(await response.text());
  }
  return (await response.json()) as T;
}

async function assertOk(response: Response): Promise<void> {
  if (!response.ok) {
    throw new Error(await response.text());
  }
}

async function readBytes(response: Response): Promise<Buffer> {
  if (!response.ok) {
    throw new Error(await response.text());
  }

  return Buffer.from(await response.arrayBuffer());
}

function restUrl(path: string, params: Record<string, string>): string {
  const supabase = config();
  const searchParams = new URLSearchParams(params);
  return `${supabase.url}/rest/v1/${path}?${searchParams.toString()}`;
}

function signedUrlFromResponse(
  supabase: SupabaseAdminConfig,
  result: { signedURL?: string; signedUrl?: string },
): string {
  const signedUrl = result.signedURL || result.signedUrl || "";
  if (signedUrl.startsWith("http")) return signedUrl;
  return `${supabase.url}/storage/v1${signedUrl}`;
}

function isMissingVolunteerPhoneColumn(errorText: string): boolean {
  return (
    errorText.includes("volunteer_phone_last4") &&
    (errorText.includes("column") || errorText.includes("schema cache"))
  );
}

function isMissingReviewStatusColumn(errorText: string): boolean {
  return (
    errorText.includes("review_status") &&
    (errorText.includes("column") || errorText.includes("schema cache"))
  );
}

function watermarkedPathFor(storagePath: string): string {
  const path = storagePath.startsWith("original/")
    ? storagePath.replace(/^original\//, "watermarked/")
    : `watermarked/${storagePath}`;

  if (/\.[a-z0-9]+$/i.test(path)) {
    return path.replace(/\.[a-z0-9]+$/i, "_watermarked.jpg");
  }

  return `${path}_watermarked.jpg`;
}

async function createSignedUrls(
  supabase: SupabaseAdminConfig,
  storagePaths: string[],
  transform?: typeof ADMIN_THUMBNAIL_TRANSFORM,
): Promise<Map<string, string>> {
  if (storagePaths.length === 0) return new Map();

  const response = await fetch(
    `${supabase.url}/storage/v1/object/sign/${supabase.bucket}`,
    {
      method: "POST",
      headers: {
        ...headers(supabase),
        "content-type": "application/json",
      },
      body: JSON.stringify({
        expiresIn: SIGNED_URL_EXPIRES_IN_SECONDS,
        paths: storagePaths,
        ...(transform ? { transform } : {}),
      }),
    },
  );

  const results = await readJson<Array<{ signedURL?: string; signedUrl?: string }>>(
    response,
  );

  return new Map(
    storagePaths.map((path, index) => [
      path,
      signedUrlFromResponse(supabase, results[index] || {}),
    ]),
  );
}

async function fetchSubmissionRows(
  supabase: SupabaseAdminConfig,
  includeVolunteerPhoneLast4: boolean,
  includeReviewStatus: boolean,
): Promise<SubmissionRow[]> {
  const selectFields = [
    "id",
    "created_at",
    "completed_at",
    "status",
    includeReviewStatus ? "review_status" : "",
    "shelter_name",
    "animal_name",
    "animal_description",
    "photographer_name",
    "organization_name",
    includeVolunteerPhoneLast4 ? "volunteer_phone_last4" : "",
    "photo_count",
  ].filter(Boolean);

  const submissionResponse = await fetch(
    restUrl("photo_submissions", {
      select: selectFields.join(","),
      status: "eq.completed",
      order: "completed_at.desc.nullslast,created_at.desc",
      limit: "50",
    }),
    { headers: headers(supabase) },
  );

  if (!submissionResponse.ok) {
    const errorText = await submissionResponse.text();
    if (includeReviewStatus && isMissingReviewStatusColumn(errorText)) {
      return fetchSubmissionRows(supabase, includeVolunteerPhoneLast4, false);
    }
    if (
      includeVolunteerPhoneLast4 &&
      isMissingVolunteerPhoneColumn(errorText)
    ) {
      return fetchSubmissionRows(supabase, false, includeReviewStatus);
    }
    throw new Error(errorText);
  }

  return (await submissionResponse.json()) as SubmissionRow[];
}

export async function listAdminSubmissions(): Promise<AdminSubmission[]> {
  const supabase = config();
  const submissions = await fetchSubmissionRows(supabase, true, true);

  if (submissions.length === 0) return [];

  const submissionIds = submissions.map((submission) => submission.id);
  const filesResponse = await fetch(
    restUrl("photo_files", {
      select:
        "id,submission_id,created_at,photo_index,storage_bucket,storage_path,original_file_name,content_type,byte_size,selected_for_promotion,watermark_status,watermarked_storage_path",
      submission_id: `in.(${submissionIds.join(",")})`,
      variant: "eq.original",
      order: "photo_index.asc",
    }),
    { headers: headers(supabase) },
  );
  const files = await readJson<PhotoFileRow[]>(filesResponse);
  const filesBySubmission = new Map<string, PhotoFileRow[]>();

  for (const file of files) {
    const list = filesBySubmission.get(file.submission_id) || [];
    list.push(file);
    filesBySubmission.set(file.submission_id, list);
  }

  const signedUrls = await createSignedUrls(
    supabase,
    files.map((file) => file.storage_path),
  );
  const thumbnailUrls = await createSignedUrls(
    supabase,
    files.map((file) => file.storage_path),
    ADMIN_THUMBNAIL_TRANSFORM,
  );
  const watermarkedPaths = files
    .map((file) => file.watermarked_storage_path)
    .filter((path): path is string => Boolean(path));
  const watermarkedUrls = await createSignedUrls(supabase, watermarkedPaths);

  return submissions.map((submission) => ({
    id: submission.id,
    createdAt: submission.created_at,
    completedAt: submission.completed_at,
    reviewStatus: submission.review_status || "pending",
    shelterName: submission.shelter_name,
    animalName: submission.animal_name,
    animalDescription: submission.animal_description,
    photographerName: submission.photographer_name,
    organizationName: submission.organization_name,
    volunteerPhoneLast4: submission.volunteer_phone_last4 || "",
    photoCount: submission.photo_count,
    photos: (filesBySubmission.get(submission.id) || []).map((file) => ({
      id: file.id,
      photoIndex: file.photo_index,
      signedUrl: signedUrls.get(file.storage_path) || "",
      thumbnailUrl:
        thumbnailUrls.get(file.storage_path) ||
        signedUrls.get(file.storage_path) ||
        "",
      watermarkedUrl: file.watermarked_storage_path
        ? watermarkedUrls.get(file.watermarked_storage_path) || ""
        : "",
      originalFileName: file.original_file_name,
      byteSize: file.byte_size,
      selectedForPromotion: file.selected_for_promotion,
      watermarkStatus: file.watermark_status,
    })),
  }));
}

export async function setPhotoSelection({
  photoFileId,
  selected,
}: SetPhotoSelectionInput): Promise<void> {
  const supabase = config();
  const currentResponse = await fetch(
    restUrl("photo_files", {
      select: "watermark_status",
      id: `eq.${photoFileId}`,
      variant: "eq.original",
      limit: "1",
    }),
    { headers: headers(supabase) },
  );
  const [current] = await readJson<{ watermark_status: string }[]>(
    currentResponse,
  );

  if (!current) {
    throw new Error("photo file not found");
  }

  const body: {
    selected_for_promotion: boolean;
    watermark_status?: string;
  } = {
    selected_for_promotion: selected,
  };

  if (selected) {
    body.watermark_status = "requested";
  } else if (current.watermark_status !== "completed") {
    body.watermark_status = "pending";
  }

  const updateResponse = await fetch(
    restUrl("photo_files", {
      id: `eq.${photoFileId}`,
      variant: "eq.original",
    }),
    {
      method: "PATCH",
      headers: {
        ...headers(supabase),
        "content-type": "application/json",
        prefer: "return=minimal",
      },
      body: JSON.stringify(body),
    },
  );

  await assertOk(updateResponse);
}

export async function setSubmissionReviewStatus({
  submissionId,
  reviewStatus,
}: SetSubmissionReviewStatusInput): Promise<SetSubmissionReviewStatusResult> {
  const supabase = config();

  const watermarkedPhotoIds =
    reviewStatus === "completed"
      ? await generateWatermarksForSelectedPhotos(supabase, submissionId)
      : [];

  const updateResponse = await fetch(
    restUrl("photo_submissions", {
      id: `eq.${submissionId}`,
      status: "eq.completed",
    }),
    {
      method: "PATCH",
      headers: {
        ...headers(supabase),
        "content-type": "application/json",
        prefer: "return=minimal",
      },
      body: JSON.stringify({ review_status: reviewStatus }),
    },
  );

  await assertOk(updateResponse);

  return {
    watermarkedPhotos: await signedWatermarkedPhotos(
      supabase,
      watermarkedPhotoIds,
    ),
  };
}

async function fetchSubmissionForWatermark(
  supabase: SupabaseAdminConfig,
  submissionId: string,
): Promise<SubmissionWatermarkRow> {
  const response = await fetch(
    restUrl("photo_submissions", {
      select: "photographer_name,organization_name",
      id: `eq.${submissionId}`,
      status: "eq.completed",
      limit: "1",
    }),
    { headers: headers(supabase) },
  );
  const [submission] = await readJson<SubmissionWatermarkRow[]>(response);

  if (!submission) {
    throw new Error("submission not found");
  }

  return submission;
}

async function fetchSelectedOriginalPhotos(
  supabase: SupabaseAdminConfig,
  submissionId: string,
): Promise<PhotoFileRow[]> {
  const response = await fetch(
    restUrl("photo_files", {
      select:
        "id,submission_id,created_at,photo_index,storage_bucket,storage_path,original_file_name,content_type,byte_size,selected_for_promotion,watermark_status,watermarked_storage_path",
      submission_id: `eq.${submissionId}`,
      variant: "eq.original",
      selected_for_promotion: "eq.true",
      order: "photo_index.asc",
    }),
    { headers: headers(supabase) },
  );

  return readJson<PhotoFileRow[]>(response);
}

async function updateOriginalWatermarkStatus(
  supabase: SupabaseAdminConfig,
  photoFileId: string,
  body: {
    watermark_status: "processing" | "completed" | "failed";
    watermarked_storage_path?: string;
  },
): Promise<void> {
  const response = await fetch(
    restUrl("photo_files", {
      id: `eq.${photoFileId}`,
      variant: "eq.original",
    }),
    {
      method: "PATCH",
      headers: {
        ...headers(supabase),
        "content-type": "application/json",
        prefer: "return=minimal",
      },
      body: JSON.stringify(body),
    },
  );

  await assertOk(response);
}

async function downloadStorageObject(
  supabase: SupabaseAdminConfig,
  storagePath: string,
): Promise<Buffer> {
  const response = await fetch(
    `${supabase.url}/storage/v1/object/${supabase.bucket}/${storagePath}`,
    { headers: headers(supabase) },
  );

  return readBytes(response);
}

async function uploadWatermarkedObject(
  supabase: SupabaseAdminConfig,
  storagePath: string,
  bytes: Buffer,
): Promise<void> {
  const response = await fetch(
    `${supabase.url}/storage/v1/object/${supabase.bucket}/${storagePath}`,
    {
      method: "POST",
      headers: {
        ...headers(supabase),
        "content-type": "image/jpeg",
        "x-upsert": "true",
      },
      body: new Blob([new Uint8Array(bytes)], { type: "image/jpeg" }),
    },
  );

  await assertOk(response);
}

async function generateWatermarksForSelectedPhotos(
  supabase: SupabaseAdminConfig,
  submissionId: string,
): Promise<Array<{ id: string; storagePath: string }>> {
  const [submission, photos] = await Promise.all([
    fetchSubmissionForWatermark(supabase, submissionId),
    fetchSelectedOriginalPhotos(supabase, submissionId),
  ]);
  const generatedPhotos: Array<{ id: string; storagePath: string }> = [];

  for (const photo of photos) {
    if (
      photo.watermark_status === "completed" &&
      photo.watermarked_storage_path
    ) {
      generatedPhotos.push({
        id: photo.id,
        storagePath: photo.watermarked_storage_path,
      });
      continue;
    }

    try {
      await updateOriginalWatermarkStatus(supabase, photo.id, {
        watermark_status: "processing",
      });

      const originalBytes = await downloadStorageObject(
        supabase,
        photo.storage_path,
      );
      const watermarkedBytes = await createWatermarkedJpeg({
        source: originalBytes,
        organizationName: submission.organization_name,
        photographerName: submission.photographer_name,
      });
      const watermarkedStoragePath = watermarkedPathFor(photo.storage_path);

      await uploadWatermarkedObject(
        supabase,
        watermarkedStoragePath,
        watermarkedBytes,
      );
      await updateOriginalWatermarkStatus(supabase, photo.id, {
        watermark_status: "completed",
        watermarked_storage_path: watermarkedStoragePath,
      });
      generatedPhotos.push({
        id: photo.id,
        storagePath: watermarkedStoragePath,
      });
    } catch (error) {
      await updateOriginalWatermarkStatus(supabase, photo.id, {
        watermark_status: "failed",
      });
      throw error;
    }
  }

  return generatedPhotos;
}

async function signedWatermarkedPhotos(
  supabase: SupabaseAdminConfig,
  photos: Array<{ id: string; storagePath: string }>,
): Promise<Array<{ id: string; watermarkedUrl: string }>> {
  const signedUrls = await createSignedUrls(
    supabase,
    photos.map((photo) => photo.storagePath),
  );

  return photos.map((photo) => ({
    id: photo.id,
    watermarkedUrl: signedUrls.get(photo.storagePath) || "",
  }));
}
