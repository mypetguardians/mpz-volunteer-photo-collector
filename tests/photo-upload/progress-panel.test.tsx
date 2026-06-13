import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ProgressPanel } from "@/components/photo-upload/progress-panel";

describe("ProgressPanel", () => {
  it("shows byte-level transfer progress and the current photo", () => {
    render(
      <ProgressPanel
        phase="transferring"
        percent={47}
        photoCurrent={2}
        photoTotal={4}
      />,
    );

    expect(screen.getByText("파일 전송 중 · 2/4장")).toBeInTheDocument();
    expect(screen.getByText("47%")).toBeInTheDocument();
    expect(
      screen.getByText(
        "사진을 안전하게 전송하고 있어요. 화면을 닫지 말아 주세요.",
      ),
    ).toBeInTheDocument();
  });

  it.each([
    ["decoding", "사진 불러오는 중 · 1/3장"],
    ["optimizing", "사진 최적화 중 · 1/3장"],
    ["watermarking", "사진에 출처를 새기는 중 · 1/3장"],
  ] as const)("explains the %s processing stage", (stage, label) => {
    render(
      <ProgressPanel
        phase="processing"
        stage={stage}
        percent={12}
        photoCurrent={1}
        photoTotal={3}
      />,
    );

    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it("separates Google Drive saving from browser transfer", () => {
    render(
      <ProgressPanel
        phase="saving"
        percent={91}
        photoCurrent={3}
        photoTotal={3}
      />,
    );

    expect(
      screen.getByText("Google Drive 저장 중 · 3/3장"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "전송이 끝났어요. Google Drive에 저장하고 있어요.",
      ),
    ).toBeInTheDocument();
  });

  it("shows the final upload-record stage", () => {
    render(
      <ProgressPanel
        phase="completing"
        percent={95}
        photoCurrent={3}
        photoTotal={3}
      />,
    );

    expect(
      screen.getByText("업로드 기록 저장 중 · 3/3장"),
    ).toBeInTheDocument();
  });
});
