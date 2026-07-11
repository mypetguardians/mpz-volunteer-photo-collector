import type { PhotoProcessingStage } from "./client-image";
import type { SubmissionMetadata, UploadVariant } from "./contracts";
import type { ByteProgress } from "./xhr-upload";

export type UploadProgress = {
  phase: "processing" | "transferring" | "saving" | "completing";
  stage?: PhotoProcessingStage;
  percent: number;
  photoCurrent: number;
  photoTotal: number;
  fileName?: string;
};

type UploadOperation = {
  submissionId: string;
  uploadSession: string;
  photoIndex: number;
  variant: UploadVariant;
  blob: Blob;
  fileName: string;
  contentType: string;
  onByteProgress?: (progress: ByteProgress) => void;
};

type UploadSubmissionOptions = {
  files: File[];
  metadata: SubmissionMetadata;
  process: (
    file: File,
    onStage?: (stage: PhotoProcessingStage) => void,
  ) => Promise<Blob>;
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
  | { ok: true; value: Blob }
  | { ok: false; error: unknown };

function processSafely(
  process: UploadSubmissionOptions["process"],
  file: File,
  onStage: (stage: PhotoProcessingStage) => void,
): Promise<ProcessingResult> {
  return process(file, onStage).then(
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
  const photoTotal = options.files.length;
  const operationTotal = photoTotal;
  const transferFractions = new Map<string, number>();
  let processingUnits = 0;
  let activePhotoIndex = 0;

  for (const key of completed) {
    transferFractions.set(key, 1);
  }

  const stageUnits: Record<PhotoProcessingStage, number> = {
    decoding: 0,
    optimizing: 1,
  };
  const emitProgress = (
    phase: UploadProgress["phase"],
    photoIndex: number,
    fileName?: string,
    stage?: PhotoProcessingStage,
  ) => {
    const transferredUnits = Array.from(
      transferFractions.values(),
    ).reduce((sum, value) => sum + value, 0);
    const processingPercent =
      photoTotal > 0 ? (processingUnits / (photoTotal * 2)) * 20 : 0;
    const transferPercent =
      operationTotal > 0 ? (transferredUnits / operationTotal) * 70 : 0;
    const savingPercent =
      operationTotal > 0 ? (completed.size / operationTotal) * 5 : 0;

    options.onProgress({
      phase,
      stage,
      percent:
        phase === "completing"
          ? 95
          : Math.min(
              95,
              Math.round(
                processingPercent + transferPercent + savingPercent,
              ),
            ),
      photoCurrent:
        photoTotal > 0 ? Math.min(photoTotal, photoIndex + 1) : 0,
      photoTotal,
      fileName,
    });
  };
  const reportProcessing = (
    photoIndex: number,
    file: File,
    stage: PhotoProcessingStage,
  ) => {
    processingUnits = Math.max(
      processingUnits,
      photoIndex * 2 + stageUnits[stage],
    );
    activePhotoIndex = photoIndex;
    emitProgress("processing", photoIndex, file.name, stage);
  };
  const pendingPhotoIndexes = options.files
    .map((_, photoIndex) => photoIndex)
    .filter(
      (photoIndex) =>
        !completed.has(operationKey(photoIndex, "original")),
    );
  let prepared: Promise<ProcessingResult> | undefined;

  for (let position = 0; position < pendingPhotoIndexes.length; position += 1) {
    const photoIndex = pendingPhotoIndexes[position];
    const file = options.files[photoIndex];

    if (!prepared) {
      prepared = processSafely(
        options.process,
        file,
        (stage) => reportProcessing(photoIndex, file, stage),
      );
    }

    const result = await prepared;
    if (!result.ok) {
      throw result.error;
    }
    const original = result.value;
    processingUnits = Math.max(processingUnits, photoIndex * 2 + 2);
    emitProgress(
      "processing",
      photoIndex,
      file.name,
      "optimizing",
    );
    const nextPhotoIndex = pendingPhotoIndexes[position + 1];

    if (nextPhotoIndex !== undefined) {
      const nextFile = options.files[nextPhotoIndex];
      prepared = processSafely(
        options.process,
        nextFile,
        (stage) => reportProcessing(nextPhotoIndex, nextFile, stage),
      );
    } else {
      prepared = undefined;
    }

    const key = operationKey(photoIndex, "original");
    await retry(
      () => {
        transferFractions.set(key, 0);
        emitProgress("transferring", photoIndex, file.name);
        return options.upload({
          submissionId: options.metadata.submissionId,
          uploadSession,
          photoIndex,
          variant: "original",
          blob: original,
          fileName: file.name,
          contentType: original.type || "image/jpeg",
          onByteProgress: ({ loaded, total }) => {
            const fraction =
              total > 0 ? Math.min(1, loaded / total) : 0;
            transferFractions.set(key, fraction);
            emitProgress(
              fraction >= 1 ? "saving" : "transferring",
              photoIndex,
              file.name,
            );
          },
        });
      },
      sleep,
    );
    transferFractions.set(key, 1);
    completed.add(key);
    emitProgress("saving", photoIndex, file.name);
  }

  emitProgress(
    "completing",
    Math.max(activePhotoIndex, photoTotal - 1),
  );
  await options.complete({
    submissionId: options.metadata.submissionId,
    uploadSession,
  });
}
