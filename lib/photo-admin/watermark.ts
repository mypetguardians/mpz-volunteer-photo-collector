import { readFileSync } from "node:fs";
import { join } from "node:path";

import sharp from "sharp";

import { watermarkLabel } from "@/lib/photo-upload/validation";

type WatermarkInput = {
  source: Buffer;
  organizationName: string;
  photographerName: string;
};

let fontFaceCss: string | undefined;

function fontFaceSource(fontPath: string): string {
  return `url(data:font/woff2;base64,${readFileSync(fontPath).toString("base64")}) format('woff2')`;
}

function embeddedFontFaceCss(): string {
  if (!fontFaceCss) {
    const latinFontPath = join(
      process.cwd(),
      "public",
      "fonts",
      "noto-sans-kr-latin-700-normal.woff2",
    );
    const koreanFontPath = join(
      process.cwd(),
      "public",
      "fonts",
      "noto-sans-kr-korean-700-normal.woff2",
    );

    fontFaceCss = `
        @font-face {
          font-family: 'Noto Sans KR';
          font-style: normal;
          font-weight: 700;
          src: ${fontFaceSource(latinFontPath)};
        }
        @font-face {
          font-family: 'Noto Sans KR';
          font-style: normal;
          font-weight: 700;
          src: ${fontFaceSource(koreanFontPath)};
        }
      `;
  }

  return fontFaceCss;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function estimateTextWidth(text: string, fontSize: number): number {
  return Array.from(text).reduce((total, character) => {
    const isAscii = character.charCodeAt(0) < 128;
    return total + fontSize * (isAscii ? 0.56 : 0.92);
  }, 0);
}

function fittedLabel(
  label: string,
  fontSize: number,
  maxTextWidth: number,
): { text: string; width: number } {
  if (estimateTextWidth(label, fontSize) <= maxTextWidth) {
    return { text: label, width: estimateTextWidth(label, fontSize) };
  }

  const characters = Array.from(label);
  const ellipsis = "...";

  while (characters.length > 0) {
    const text = `${characters.join("")}${ellipsis}`;
    const width = estimateTextWidth(text, fontSize);
    if (width <= maxTextWidth) {
      return { text, width };
    }
    characters.pop();
  }

  return { text: ellipsis, width: estimateTextWidth(ellipsis, fontSize) };
}

export function buildWatermarkSvg({
  width,
  height,
  label,
}: {
  width: number;
  height: number;
  label: string;
}): Buffer {
  const shortEdge = Math.min(width, height);
  const fontSize = Math.max(34, Math.round(shortEdge * 0.038));
  const margin = Math.max(24, Math.round(shortEdge * 0.024));
  const horizontalPadding = Math.max(22, Math.round(shortEdge * 0.022));
  const verticalPadding = Math.max(14, Math.round(shortEdge * 0.014));
  const radius = verticalPadding;
  const maxTextWidth = Math.max(
    0,
    width - margin * 2 - horizontalPadding * 2,
  );
  const fitted = fittedLabel(label, fontSize, maxTextWidth);
  const boxWidth = Math.ceil(fitted.width + horizontalPadding * 2);
  const boxHeight = Math.ceil(fontSize + verticalPadding * 2);
  const x = Math.max(margin, width - margin - boxWidth);
  const y = Math.max(margin, height - margin - boxHeight);
  const textX = x + horizontalPadding;
  const textY = y + boxHeight / 2;

  return Buffer.from(
    `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <style>
          ${embeddedFontFaceCss()}
        </style>
      </defs>
      <rect x="${x}" y="${y}" width="${boxWidth}" height="${boxHeight}" rx="${radius}" fill="rgba(0,0,0,0.62)"/>
      <text x="${textX}" y="${textY}" fill="#fff" font-family="'Noto Sans KR', Arial, Helvetica, sans-serif" font-size="${fontSize}" font-weight="700" dominant-baseline="middle">${escapeXml(fitted.text)}</text>
    </svg>`,
  );
}

export async function createWatermarkedJpeg({
  source,
  organizationName,
  photographerName,
}: WatermarkInput): Promise<Buffer> {
  const image = sharp(source).rotate();
  const metadata = await image.metadata();
  const width = metadata.width;
  const height = metadata.height;

  if (!width || !height) {
    throw new Error("watermark source image dimensions are missing");
  }

  return sharp(source)
    .rotate()
    .composite([
      {
        input: buildWatermarkSvg({
          width,
          height,
          label: watermarkLabel(organizationName, photographerName),
        }),
        left: 0,
        top: 0,
      },
    ])
    .jpeg({ quality: 92, mozjpeg: true })
    .toBuffer();
}
