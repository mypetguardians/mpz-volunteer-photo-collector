import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ProgressPanel } from "@/components/photo-upload/progress-panel";

describe("ProgressPanel", () => {
  it("explains the watermark delay and shows progress by photo count", () => {
    render(
      <ProgressPanel
        current={2}
        total={8}
        phase="uploading"
      />,
    );

    expect(
      screen.getByText("사진에 출처를 새기고 있어요."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "업로드가 오래 걸려도 조금만 기다려 주세요.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("사진 준비 중 · 2/4장")).toBeInTheDocument();
  });
});
