import { describe, expect, it } from "vitest";

import { buildWatermarkSvg } from "@/lib/photo-admin/watermark";

describe("admin watermark rendering", () => {
  it("embeds Korean attribution text and font data in the SVG overlay", () => {
    const svg = buildWatermarkSvg({
      width: 1200,
      height: 900,
      label: "출처: 단체 / 유가희",
    }).toString("utf8");

    expect(svg).toContain("출처: 단체 / 유가희");
    expect(svg).toContain("@font-face");
    expect(svg).toContain("Noto Sans KR");
    expect(svg).toContain("data:font/woff2;base64,");
  });
});
