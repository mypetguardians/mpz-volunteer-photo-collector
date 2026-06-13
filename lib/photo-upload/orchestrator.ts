import type { ProcessedPair } from "./client-image";
import type { SubmissionMetadata, UploadVariant } from "./contracts";

export type UploadProgress = {
  phase: "preparing" | "uploading" | "completing";
  current: number;
  total: number;
  fileName?: string;
};

type UploadOperation = {
  submissionId: string;
  uploadSession: string;
  photoIndex: number;
  variant: UploadVariant;
  blob: Blob;
};

type UploadSubmissionOptions = {
  files: File[];
  label: string;
  metadata: SubmissionMetadata;
  process: (file: File, label: string) => Promise<ProcessedPair>;
  start: (
    metadata: SubmissionMetadata,
  ) => Promise<{ uploadSession: string }>;
  upload: (operation: UploadOperation) => Promise<void>;
  complete: (input: {
    submissionId: string;
    uploadSession: string;
  }) => Promise<void>;
  onProgress: (progress: UploadProgress) => void;
  completedOperations?: Set<string>;
  sleep?: (milliseconds: number) => Promise<void>;
};

function operationKey(photoIndex: number, variant: UploadVariant): string {
  return `${photoIndex}:${variant}`;
}

type ProcessingResult =
  | { ok: true; value: ProcessedPair }
  | { ok: false; error: unknown };

function processSafely(
  process: UploadSubmissionOptions["process"],
  file: File,
  label: string,
): Promise<ProcessingResult> {
  return process(file, label).then(
    (value) => ({ ok: true, value }),
    (error: unknown) => ({ ok: false, error }),
  );
}

async function retry(
  operation: () => Promise<void>,
  sleep: (milliseconds: number) => Promise<void>,
): Promise<void> {
  let lastError: unknown;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await operation();
      return;
    } catch (error) {
      lastError = error;
      if (attempt < 2) {
        await sleep(400 * (attempt + 1));
      }
    }
  }

  throw lastError;
}

export async function uploadSubmission(
  options: UploadSubmissionOptions,
): Promise<void> {
  const sleep =
    options.sleep ??
    ((milliseconds: number) =>
      new Promise<void>((resolve) => setTimeout(resolve, milliseconds)));
  const completed = options.completedOperations ?? new Set<string>();
  const { uploadSession } = await options.start(options.metadata);
  const total = options.files.length * 2;
  let current = completed.size;
  const pendingPhotoIndexes = options.files
    .map((_, photoIndex) => photoIndex)
    .filter((photoIndex) =>
      (["original", "watermarked"] as const).some(
        (variant) => !completed.has(operationKey(photoIndex, variant)),
      ),
    );
  let prepared: Promise<ProcessingResult> | undefined;

  for (let position = 0; position < pendingPhotoIndexes.length; position += 1) {
    const photoIndex = pendingPhotoIndexes[position];
    const file = options.files[photoIndex];
    const variants = ["original", "watermarked"] as const;

    if (!prepared) {
      options.onProgress({
        phase: "preparing",
        current,
        total,
        fileName: file.name,
      });
      prepared = processSafely(options.process, file, options.label);
    }

    const result = await prepared;
    if (!result.ok) {
      throw result.error;
    }
    const processed = result.value;
    const nextPhotoIndex = pendingPhotoIndexes[position + 1];

    if (nextPhotoIndex !== undefined) {
      const nextFile = options.files[nextPhotoIndex];
      prepared = processSafely(options.process, nextFile, options.label);
    } else {
      prepared = undefined;
    }

    await Promise.all(
      variants.map(async (variant) => {
        const key = operationKey(photoIndex, variant);
        if (completed.has(key)) {
          return;
        }

        options.onProgress({
          phase: "uploading",
          current,
          total,
          fileName: file.name,
        });
        await retry(
          () =>
            options.upload({
              submissionId: options.metadata.submissionId,
              uploadSession,
              photoIndex,
              variant,
              blob: processed[variant],
            }),
          sleep,
        );
        completed.add(key);
        current += 1;
      }),
    );
  }

  options.onProgress({ phase: "completing", current, total });
  await options.complete({
    submissionId: options.metadata.submissionId,
    uploadSession,
  });
}
