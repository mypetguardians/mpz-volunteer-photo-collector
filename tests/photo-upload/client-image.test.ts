import { afterEach, describe, expect, it, vi } from "vitest";

import {
  blobToBase64,
  calculateDimensions,
  encodingAttempts,
  fitWatermarkLabel,
  nextEncodingAttempt,
  processPhoto,
  type PhotoProcessingStage,
  watermarkMetrics,
} from "@/lib/photo-upload/client-image";
import {
  MAX_ENCODED_BYTES,
  MAX_LONG_EDGE,
} from "@/lib/photo-upload/constants";

describe("calculateDimensions", () => {
  it("limits a landscape image to the maximum edge", () => {
    expect(calculateDimensions(6000, 4000)).toEqual({
      width: 2560,
      height: 1707,
    });
  });

  it("limits a portrait image while preserving its aspect ratio", () => {
    expect(calculateDimensions(2000, 4000)).toEqual({
      width: 1280,
      height: 2560,
    });
  });

  it("does not upscale an image already within the maximum edge", () => {
    expect(calculateDimensions(1200, 900)).toEqual({
      width: 1200,
      height: 900,
    });
  });

  it("targets upload variants at two megabytes", () => {
    expect(MAX_LONG_EDGE).toBe(2560);
    expect(MAX_ENCODED_BYTES).toBe(2_000_000);
  });
});

describe("nextEncodingAttempt", () => {
  it("reduces JPEG quality by 0.05 before changing dimensions", () => {
    expect(
      nextEncodingAttempt({ width: 3000, height: 2000, quality: 0.85 }),
    ).toEqual({ width: 3000, height: 2000, quality: 0.8 });
  });

  it("lands exactly on the quality floor despite floating point precision", () => {
    expect(
      nextEncodingAttempt({ width: 3000, height: 2000, quality: 0.7 }),
    ).toEqual({ width: 3000, height: 2000, quality: 0.66 });
  });

  it("reduces dimensions by ten percent and resets quality at the floor", () => {
    expect(
      nextEncodingAttempt({ width: 3000, height: 2000, quality: 0.66 }),
    ).toEqual({ width: 2700, height: 1800, quality: 0.85 });
  });
});

describe("encodingAttempts", () => {
  it("returns no more than the configured number of attempts", () => {
    const attempts = encodingAttempts(
      { width: 3000, height: 2000, quality: 0.85 },
      20,
    );

    expect(attempts).toHaveLength(20);
    expect(new Set(attempts.map((attempt) => JSON.stringify(attempt))).size).toBe(
      20,
    );
  });
});

describe("watermarkMetrics", () => {
  it("scales metrics from the image short edge", () => {
    expect(watermarkMetrics(3000, 2000)).toEqual({
      fontSize: 60,
      margin: 40,
      horizontalPadding: 36,
      verticalPadding: 24,
    });
  });

  it("keeps watermark text and spacing usable on small images", () => {
    expect(watermarkMetrics(320, 240)).toEqual({
      fontSize: 28,
      margin: 20,
      horizontalPadding: 18,
      verticalPadding: 12,
    });
  });
});

describe("processPhoto", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("reports decoding, optimization, and watermarking in order", async () => {
    const context = {
      beginPath: vi.fn(),
      closePath: vi.fn(),
      drawImage: vi.fn(),
      fill: vi.fn(),
      fillText: vi.fn(),
      lineTo: vi.fn(),
      measureText: vi.fn((text: string) => ({ width: text.length * 20 })),
      moveTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      fillStyle: "",
      font: "",
      textBaseline: "",
    } as unknown as CanvasRenderingContext2D;
    const canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => context),
      toBlob: vi.fn((callback: BlobCallback) =>
        callback(new Blob(["encoded"], { type: "image/jpeg" })),
      ),
    } as unknown as HTMLCanvasElement;
    const bitmap = {
      width: 1200,
      height: 800,
      close: vi.fn(),
    } as unknown as ImageBitmap;
    vi.stubGlobal("createImageBitmap", vi.fn(async () => bitmap));
    vi.spyOn(document, "createElement").mockReturnValue(canvas);
    const stages: PhotoProcessingStage[] = [];

    await processPhoto(
      new File(["photo"], "photo.jpg", { type: "image/jpeg" }),
      "출처: MPZ 봉사단 / 김봉사",
      (stage) => stages.push(stage),
    );

    expect(stages).toEqual(["decoding", "optimizing", "watermarking"]);
    expect(bitmap.close).toHaveBeenCalledOnce();
  });
});

describe("fitWatermarkLabel", () => {
  const measureText = (text: string, fontSize: number) =>
    text.length * fontSize;

  it("reduces font size before truncating a long label", () => {
    expect(
      fitWatermarkLabel("1234567890", 150, 20, 12, measureText),
    ).toEqual({
      text: "1234567890",
      fontSize: 15,
      textWidth: 150,
    });
  });

  it("ellipsizes at the minimum font size when shrinking is not enough", () => {
    expect(
      fitWatermarkLabel("12345678901234567890", 96, 20, 12, measureText),
    ).toEqual({
      text: "12345...",
      fontSize: 12,
      textWidth: 96,
    });
  });

  it("fits a maximum-length label inside both safe margins on a small image", () => {
    const imageWidth = 320;
    const metrics = watermarkMetrics(imageWidth, 240);
    const maxTextWidth =
      imageWidth - metrics.margin * 2 - metrics.horizontalPadding * 2;
    const fitted = fitWatermarkLabel(
      "가".repeat(80) + " / " + "나".repeat(60),
      maxTextWidth,
      metrics.fontSize,
      12,
      measureText,
    );
    const boxWidth = fitted.textWidth + metrics.horizontalPadding * 2;
    const x = imageWidth - metrics.margin - boxWidth;

    expect(x).toBeGreaterThanOrEqual(metrics.margin);
    expect(x + boxWidth).toBe(imageWidth - metrics.margin);
  });
});

describe("blobToBase64", () => {
  it("encodes a small binary blob without changing byte values", async () => {
    const blob = new Blob([new Uint8Array([0, 1, 127, 128, 255])]);

    expect(await blobToBase64(blob)).toBe("AAF/gP8=");
  });
});
