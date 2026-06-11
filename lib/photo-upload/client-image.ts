import {
  INITIAL_JPEG_QUALITY,
  MAX_ENCODED_BYTES,
  MAX_LONG_EDGE,
  MIN_JPEG_QUALITY,
} from "./constants";

const MAX_ENCODING_ATTEMPTS = 20;
const QUALITY_STEP = 0.05;
const DIMENSION_SCALE_STEP = 0.9;
const BASE64_CHUNK_SIZE = 0x8000;

export type EncodingAttempt = {
  width: number;
  height: number;
  quality: number;
};

export type ProcessedPair = {
  original: Blob;
  watermarked: Blob;
};

export function calculateDimensions(
  width: number,
  height: number,
  maxEdge = MAX_LONG_EDGE,
): { width: number; height: number } {
  const scale = Math.min(1, maxEdge / Math.max(width, height));

  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
  };
}

export function nextEncodingAttempt(
  attempt: EncodingAttempt,
): EncodingAttempt {
  const quality = Math.round(attempt.quality * 100) / 100;

  if (quality > MIN_JPEG_QUALITY) {
    return {
      ...attempt,
      quality: Math.max(
        MIN_JPEG_QUALITY,
        Math.round((quality - QUALITY_STEP) * 100) / 100,
      ),
    };
  }

  return {
    width: Math.max(1, Math.round(attempt.width * DIMENSION_SCALE_STEP)),
    height: Math.max(1, Math.round(attempt.height * DIMENSION_SCALE_STEP)),
    quality: INITIAL_JPEG_QUALITY,
  };
}

export function encodingAttempts(
  initialAttempt: EncodingAttempt,
  maxAttempts = MAX_ENCODING_ATTEMPTS,
): EncodingAttempt[] {
  const attempts: EncodingAttempt[] = [];
  let attempt = initialAttempt;

  for (
    let count = 0;
    count < Math.max(0, Math.floor(maxAttempts));
    count += 1
  ) {
    attempts.push(attempt);
    attempt = nextEncodingAttempt(attempt);
  }

  return attempts;
}

export function watermarkMetrics(
  width: number,
  height: number,
): {
  fontSize: number;
  margin: number;
  horizontalPadding: number;
  verticalPadding: number;
} {
  const shortEdge = Math.min(width, height);

  return {
    fontSize: Math.max(20, Math.round(shortEdge * 0.02)),
    margin: Math.max(20, Math.round(shortEdge * 0.02)),
    horizontalPadding: Math.max(14, Math.round(shortEdge * 0.014)),
    verticalPadding: Math.max(10, Math.round(shortEdge * 0.01)),
  };
}

function isHeic(file: File): boolean {
  return (
    /^image\/hei[cf]$/i.test(file.type) || /\.hei[cf]$/i.test(file.name)
  );
}

async function sourceBlob(file: File): Promise<Blob> {
  if (!isHeic(file)) {
    return file;
  }

  const { default: convertHeic } = await import("heic2any");
  const converted = await convertHeic({
    blob: file,
    toType: "image/jpeg",
    quality: 0.95,
  });
  const blob = Array.isArray(converted) ? converted[0] : converted;

  if (!blob) {
    throw new Error(
      "HEIC 사진을 변환하지 못했습니다. JPEG로 변환한 뒤 다시 선택해 주세요.",
    );
  }

  return blob;
}

async function decode(file: File): Promise<ImageBitmap> {
  const blob = await sourceBlob(file);

  try {
    return await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch {
    return createImageBitmap(blob);
  }
}

function canvasBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
          return;
        }

        reject(
          new Error(
            "사진을 JPEG로 변환하지 못했습니다. 다른 사진을 선택해 주세요.",
          ),
        );
      },
      "image/jpeg",
      quality,
    );
  });
}

function drawRoundedRectangle(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const boundedRadius = Math.min(radius, width / 2, height / 2);

  context.beginPath();
  context.moveTo(x + boundedRadius, y);
  context.lineTo(x + width - boundedRadius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + boundedRadius);
  context.lineTo(x + width, y + height - boundedRadius);
  context.quadraticCurveTo(
    x + width,
    y + height,
    x + width - boundedRadius,
    y + height,
  );
  context.lineTo(x + boundedRadius, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - boundedRadius);
  context.lineTo(x, y + boundedRadius);
  context.quadraticCurveTo(x, y, x + boundedRadius, y);
  context.closePath();
}

function drawWatermark(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  label: string,
): void {
  const metrics = watermarkMetrics(width, height);
  context.font = `600 ${metrics.fontSize}px Arial, sans-serif`;

  const textWidth = context.measureText(label).width;
  const boxWidth = textWidth + metrics.horizontalPadding * 2;
  const boxHeight = metrics.fontSize + metrics.verticalPadding * 2;
  const x = width - metrics.margin - boxWidth;
  const y = height - metrics.margin - boxHeight;

  context.fillStyle = "rgba(0, 0, 0, 0.58)";
  drawRoundedRectangle(
    context,
    x,
    y,
    boxWidth,
    boxHeight,
    metrics.verticalPadding,
  );
  context.fill();

  context.fillStyle = "#fff";
  context.textBaseline = "middle";
  context.fillText(
    label,
    x + metrics.horizontalPadding,
    y + boxHeight / 2,
  );
}

function createCanvas(
  bitmap: ImageBitmap,
  attempt: EncodingAttempt,
  label?: string,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = attempt.width;
  canvas.height = attempt.height;

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error(
      "이 브라우저에서는 사진 처리를 사용할 수 없습니다. 최신 브라우저에서 다시 시도해 주세요.",
    );
  }

  context.drawImage(bitmap, 0, 0, attempt.width, attempt.height);
  if (label) {
    drawWatermark(context, attempt.width, attempt.height, label);
  }

  return canvas;
}

async function encode(bitmap: ImageBitmap, label?: string): Promise<Blob> {
  const dimensions = calculateDimensions(bitmap.width, bitmap.height);
  const attempts = encodingAttempts({
    ...dimensions,
    quality: INITIAL_JPEG_QUALITY,
  });

  for (const attempt of attempts) {
    const canvas = createCanvas(bitmap, attempt, label);
    const blob = await canvasBlob(canvas, attempt.quality);

    if (blob.size <= MAX_ENCODED_BYTES) {
      return blob;
    }
  }

  throw new Error(
    "사진 용량을 업로드 가능한 크기로 줄이지 못했습니다. 더 작은 사진을 선택해 주세요.",
  );
}

function actionableProcessingError(error: unknown): Error {
  if (error instanceof Error && /[가-힣]/.test(error.message)) {
    return error;
  }

  return new Error(
    "사진을 처리하지 못했습니다. 파일을 다시 선택하거나 JPEG 형식으로 변환해 주세요.",
    { cause: error },
  );
}

export async function processPhoto(
  file: File,
  label: string,
): Promise<ProcessedPair> {
  let bitmap: ImageBitmap | undefined;

  try {
    bitmap = await decode(file);
    const original = await encode(bitmap);
    const watermarked = await encode(bitmap, label);

    return { original, watermarked };
  } catch (error) {
    throw actionableProcessingError(error);
  } finally {
    bitmap?.close();
  }
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";

  for (let offset = 0; offset < bytes.length; offset += BASE64_CHUNK_SIZE) {
    binary += String.fromCharCode(
      ...bytes.subarray(offset, offset + BASE64_CHUNK_SIZE),
    );
  }

  return btoa(binary);
}
