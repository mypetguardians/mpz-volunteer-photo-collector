import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { UploadForm } from "@/app/photo-upload/upload-form";

describe("UploadForm", () => {
  it("shows the approved photo-first flow and required consents", () => {
    render(<UploadForm />);

    const picker = screen.getByText("사진 추가하기");
    const shelter = screen.getByLabelText("보호센터명");

    expect(picker.compareDocumentPosition(shelter)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(shelter).toBeRequired();
    expect(screen.getByLabelText("아이 이름")).toBeRequired();
    expect(screen.getByLabelText("촬영자 이름")).toBeRequired();
    expect(
      screen.getByLabelText("본인이 직접 촬영한 사진입니다."),
    ).toBeRequired();
    expect(
      screen.getByLabelText(
        "MPZ의 입양 홍보 및 콘텐츠 활용에 동의합니다.",
      ),
    ).toBeRequired();
  });

  it("does not show the removed pre-submit sentence", () => {
    render(<UploadForm />);

    expect(
      screen.queryByText("선택한 사진은 제출 전까지 전송되지 않습니다."),
    ).not.toBeInTheDocument();
  });

  it("rejects a selection of more than ten photos", () => {
    render(<UploadForm />);
    const input = screen.getByLabelText("사진 선택");
    const files = Array.from(
      { length: 11 },
      (_, index) =>
        new File(["photo"], `${index}.jpg`, { type: "image/jpeg" }),
    );

    fireEvent.change(input, { target: { files } });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "사진은 최대 10장까지 선택할 수 있습니다.",
    );
  });

  it("shows removable selected photo names", () => {
    render(<UploadForm />);
    const input = screen.getByLabelText("사진 선택");

    fireEvent.change(input, {
      target: {
        files: [
          new File(["photo"], "bomi.jpg", { type: "image/jpeg" }),
        ],
      },
    });

    expect(screen.getByText(/bomi.jpg/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "bomi.jpg 삭제" }));
    expect(screen.queryByText(/bomi.jpg/)).not.toBeInTheDocument();
  });

  it("shows the exact completion copy", () => {
    render(<UploadForm initialStatus="success" />);

    expect(
      screen.getByText("사진 업로드가 완료되었습니다."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /보내주신 사진은\s*유기동물 입양 홍보에 활용될 수 있습니다./,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("감사합니다.")).toBeInTheDocument();
  });
});
