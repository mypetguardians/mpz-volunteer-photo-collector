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

export type PhotoProcessingStage =
  | "decoding"
  | "optimizing"
  | "watermarking";

type DecodedImage = {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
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
    fontSize: Math.max(28, Math.round(shortEdge * 0.03)),
    margin: Math.max(20, Math.round(shortEdge * 0.02)),
    horizontalPadding: Math.max(18, Math.round(shortEdge * 0.018)),
    verticalPadding: Math.max(12, Math.round(shortEdge * 0.012)),
  };
}

export function fitWatermarkLabel(
  label: string,
  maxTextWidth: number,
  initialFontSize: number,
  minFontSize: number,
  measureText: (text: string, fontSize: number) => number,
): { text: string; fontSize: number; textWidth: number } {
  const minimum = Math.min(initialFontSize, minFontSize);

  for (
    let fontSize = initialFontSize;
    fontSize >= minimum;
    fontSize -= 1
  ) {
    const textWidth = measureText(label, fontSize);
    if (textWidth <= maxTextWidth) {
      return { text: label, fontSize, textWidth };
    }
  }

  const characters = Array.from(label);
  const ellipsis = "...";

  while (characters.length > 0) {
    const text = `${characters.join("")}${ellipsis}`;
    const textWidth = measureText(text, minimum);

    if (textWidth <= maxTextWidth) {
      return { text, fontSize: minimum, textWidth };
    }

    characters.pop();
  }

  const textWidth = measureText(ellipsis, minimum);
  return {
    text: textWidth <= maxTextWidth ? ellipsis : "",
    fontSize: minimum,
    textWidth: textWidth <= maxTextWidth ? textWidth : 0,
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

async function decode(file: File): Promise<DecodedImage> {
  const blob = await sourceBlob(file);
  const objectUrl = URL.createObjectURL(blob);

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () =>
        reject(new Error("사진을 불러오지 못했습니다."));
      element.src = objectUrl;
    });

    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      close: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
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
  const maxTextWidth = Math.max(
    0,
    width - metrics.margin * 2 - metrics.horizontalPadding * 2,
  );
  const fitted = fitWatermarkLabel(
    label,
    maxTextWidth,
    metrics.fontSize,
    18,
    (text, fontSize) => {
      context.font = `600 ${fontSize}px Arial, sans-serif`;
      return context.measureText(text).width;
    },
  );
  context.font = `600 ${fitted.fontSize}px Arial, sans-serif`;

  const boxWidth = fitted.textWidth + metrics.horizontalPadding * 2;
  const boxHeight = fitted.fontSize + metrics.verticalPadding * 2;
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
    fitted.text,
    x + metrics.horizontalPadding,
    y + boxHeight / 2,
  );
}

function createCanvas(
  image: DecodedImage,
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

  context.drawImage(
    image.source,
    0,
    0,
    attempt.width,
    attempt.height,
  );
  if (label) {
    drawWatermark(context, attempt.width, attempt.height, label);
  }

  return canvas;
}

async function encode(
  image: DecodedImage,
  label?: string,
): Promise<Blob> {
  const dimensions = calculateDimensions(image.width, image.height);
  const attempts = encodingAttempts({
    ...dimensions,
    quality: INITIAL_JPEG_QUALITY,
  });

  for (const attempt of attempts) {
    const canvas = createCanvas(image, attempt, label);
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
  onStage?: (stage: PhotoProcessingStage) => void,
): Promise<ProcessedPair> {
  let image: DecodedImage | undefined;

  try {
    onStage?.("decoding");
    image = await decode(file);
    onStage?.("optimizing");
    const original = await encode(image);
    onStage?.("watermarking");
    const watermarked = await encode(image, label);

    return { original, watermarked };
  } catch (error) {
    throw actionableProcessingError(error);
  } finally {
    image?.close();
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
