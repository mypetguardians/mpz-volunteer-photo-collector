import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { UploadForm } from "@/app/photo-upload/upload-form";
import {
  loadUploadPreferences,
  UPLOAD_PREFERENCES_KEY,
} from "@/lib/photo-upload/preferences";

describe("UploadForm", () => {
  it("shows the approved photo-first flow and required consents", () => {
    render(<UploadForm />);

    expect(screen.getByAltText("MPZ 마이펫가디언즈 로고")).toHaveAttribute(
      "src",
      expect.stringContaining("mpz-app-logo"),
    );
    expect(screen.getByText("MPZ 마이펫가디언즈")).toBeInTheDocument();
    expect(
      screen.getByText("유기동물 입양 중개 서비스"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "내가 찍은 사진으로 입양 홍보하기",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("내가 찍은 사진이"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("아이에게 새로운 가족을 찾아줄지도 몰라요!"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("metadata-fields")).toHaveClass(
      "mt-6",
      "space-y-4",
    );
    const picker = screen.getByLabelText("사진 선택");
    const shelter = screen.getByLabelText("보호센터명");

    expect(picker.compareDocumentPosition(shelter)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(shelter).toBeRequired();
    expect(screen.getByLabelText("동물 이름")).toBeRequired();
    expect(screen.getByLabelText("촬영자 이름")).toBeRequired();
    expect(screen.getByLabelText("봉사단체명")).not.toBeRequired();
    expect(screen.getByLabelText("휴대폰 뒷자리 4자리")).toBeRequired();
    expect(screen.getByRole("group", { name: "촬영자 정보" })).toContainElement(
      screen.getByLabelText("촬영자 이름"),
    );
    expect(screen.getByRole("group", { name: "촬영자 정보" })).toContainElement(
      screen.getByLabelText("봉사단체명"),
    );
    expect(screen.getByRole("group", { name: "촬영자 정보" })).toContainElement(
      screen.getByLabelText("휴대폰 뒷자리 4자리"),
    );
    expect(
      screen.getByText(
        "이름과 단체명은 사진에 출처로 사용되고, 휴대폰 뒷자리는 로그인 기능 추가할 때 사용되요.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("동물 소개")).not.toBeVisible();
    expect(
      screen.getByRole("button", { name: "동물 소개 (선택)" }),
    ).toHaveAttribute("aria-expanded", "false");
    const consentGroup = screen.getByRole("group", {
      name: "사진 활용 동의",
    });
    expect(consentGroup).toHaveClass("mt-5", "space-y-0");
    expect(
      screen
        .getByLabelText("본인이 직접 촬영한 사진입니다.")
        .closest("label"),
    ).toHaveClass("py-0.5");
    expect(screen.getByRole("button", { name: "업로드하기" })).toHaveClass(
      "mt-[5px]",
      "bg-[#2563eb]",
    );
    expect(
      screen.getByLabelText("본인이 직접 촬영한 사진입니다."),
    ).toBeRequired();
    expect(
      screen.getByLabelText(
        "MPZ의 입양 홍보 및 콘텐츠 활용에 동의합니다.",
      ),
    ).toBeRequired();
  });

  it("restores the remembered shelter and photographer information", async () => {
    window.localStorage.setItem(
      UPLOAD_PREFERENCES_KEY,
      JSON.stringify({
        shelterName: "행복보호소",
        photographerName: "김보미",
        organizationName: "함께봉사단",
        volunteerPhoneLast4: "1234",
      }),
    );

    render(<UploadForm />);

    await waitFor(() => {
      expect(screen.getByLabelText("보호센터명")).toHaveValue(
        "행복보호소",
      );
    });
    expect(screen.getByLabelText("촬영자 이름")).toHaveValue("김보미");
    expect(screen.getByLabelText("봉사단체명")).toHaveValue("함께봉사단");
    expect(screen.getByLabelText("휴대폰 뒷자리 4자리")).toHaveValue("1234");
    expect(screen.getByLabelText("동물 이름")).toHaveValue("");
    expect(screen.getByLabelText("동물 소개")).toHaveValue("");
  });

  it("remembers the latest values after leaving the fields", () => {
    render(<UploadForm />);

    const shelter = screen.getByLabelText("보호센터명");
    const photographer = screen.getByLabelText("촬영자 이름");
    const organization = screen.getByLabelText("봉사단체명");
    const phoneLast4 = screen.getByLabelText("휴대폰 뒷자리 4자리");

    fireEvent.change(shelter, { target: { value: "새보호소" } });
    fireEvent.blur(shelter);
    fireEvent.change(photographer, { target: { value: "이여름" } });
    fireEvent.blur(photographer);
    fireEvent.change(organization, { target: { value: "새봉사단" } });
    fireEvent.blur(organization);
    fireEvent.change(phoneLast4, { target: { value: "6789" } });
    fireEvent.blur(phoneLast4);

    expect(loadUploadPreferences()).toEqual({
      shelterName: "새보호소",
      photographerName: "이여름",
      organizationName: "새봉사단",
      volunteerPhoneLast4: "6789",
    });
  });

  it("clears a remembered organization name when the field is emptied", async () => {
    window.localStorage.setItem(
      UPLOAD_PREFERENCES_KEY,
      JSON.stringify({
        shelterName: "",
        photographerName: "",
        organizationName: "함께봉사단",
        volunteerPhoneLast4: "",
      }),
    );
    render(<UploadForm />);
    const organization = screen.getByLabelText("봉사단체명");

    await waitFor(() => {
      expect(organization).toHaveValue("함께봉사단");
    });
    fireEvent.change(organization, { target: { value: "" } });
    fireEvent.blur(organization);

    expect(loadUploadPreferences().organizationName).toBe("");
  });

  it("reveals the optional animal description on demand", () => {
    render(<UploadForm />);

    fireEvent.click(
      screen.getByRole("button", { name: "동물 소개 (선택)" }),
    );

    expect(screen.getByLabelText("동물 소개")).toBeVisible();
    expect(screen.getByLabelText("동물 소개")).toHaveAttribute(
      "placeholder",
      "성격, 좋아하는 것, 사람이나 다른 동물과의 관계 등을 자유롭게 적어주세요.",
    );
    expect(
      screen.getByRole("button", { name: "동물 소개 접기" }),
    ).toHaveAttribute("aria-expanded", "true");
  });

  it("does not show the removed pre-submit sentence", () => {
    render(<UploadForm />);

    expect(
      screen.queryByText("선택한 사진은 제출 전까지 전송되지 않습니다."),
    ).not.toBeInTheDocument();
  });

  it("keeps the proven native file input fully visible on mobile", () => {
    render(<UploadForm />);

    const input = screen.getByLabelText("사진 선택");
    expect(input).toHaveAttribute("accept", "image/*");
    expect(input).toHaveClass("block", "w-full", "cursor-pointer");
    expect(input).toHaveClass("file:px-4", "file:py-3");
    expect(input).not.toHaveClass(
      "sr-only",
      "absolute",
      "opacity-0",
      "opacity-[0.01]",
    );
    expect(input.closest("label")).toBeNull();
    expect(screen.queryByText("사진 추가하기")).not.toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "사진 업로드" }).querySelector("span"),
    ).toBeNull();
    expect(
      screen.getByText("JPG, PNG, WebP, HEIC · 최대 10장"),
    ).toBeInTheDocument();
  });

  it("keeps the first ten photos when more than ten are selected", () => {
    render(<UploadForm />);
    const input = screen.getByLabelText("사진 선택");
    const files = Array.from(
      { length: 11 },
      (_, index) =>
        new File(["photo"], `${index}.jpg`, { type: "image/jpeg" }),
    );

    fireEvent.change(input, { target: { files } });

    const notice = screen.getByRole("status");
    expect(notice).toHaveTextContent(
      "안내: 최대 10장까지 추가되어, 초과한 1장은 제외되었습니다.",
    );
    expect(screen.getByText("선택한 사진 10장")).toBeInTheDocument();
    expect(screen.getByText("0.jpg")).toBeInTheDocument();
    expect(screen.getByText("9.jpg")).toBeInTheDocument();
    expect(screen.queryByText("10.jpg")).not.toBeInTheDocument();
    expect(
      screen.getByLabelText("사진 더 선택").compareDocumentPosition(notice),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(
      notice.compareDocumentPosition(screen.getByLabelText("보호센터명")),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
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

    const fileName = screen.getByText("bomi.jpg");
    expect(fileName).toBeInTheDocument();
    expect(screen.getByText("사진 1장 선택됨")).toBeInTheDocument();
    expect(screen.queryByText(/0\.0MB/)).not.toBeInTheDocument();
    expect(fileName.closest("li")).toHaveClass("min-h-9");
    expect(
      screen.getByRole("button", { name: "bomi.jpg 삭제" }),
    ).toHaveTextContent("×");
    expect(screen.getByTestId("metadata-fields")).toHaveClass("mt-4");
    fireEvent.click(screen.getByRole("button", { name: "bomi.jpg 삭제" }));
    expect(screen.queryByText(/bomi.jpg/)).not.toBeInTheDocument();
    expect(screen.getByText("사진을 선택해 주세요")).toBeInTheDocument();
    expect(screen.getByTestId("metadata-fields")).toHaveClass("mt-6");
  });

  it("appends photos selected repeatedly through the same mobile file input", () => {
    render(<UploadForm />);
    const input = screen.getByLabelText("사진 선택");

    fireEvent.change(input, {
      target: {
        files: [
          new File(["first"], "bomi.jpg", { type: "image/jpeg" }),
        ],
      },
    });

    expect(screen.getByLabelText("사진 더 선택")).toBe(input);
    fireEvent.change(input, {
      target: {
        files: [
          new File(["second"], "dori.jpg", { type: "image/jpeg" }),
        ],
      },
    });

    expect(screen.getByText("bomi.jpg")).toBeInTheDocument();
    expect(screen.getByText("dori.jpg")).toBeInTheDocument();
    expect(screen.getByText("선택한 사진 2장")).toBeInTheDocument();
    expect(screen.getByText("사진 2장 선택됨")).toBeInTheDocument();
  });

  it("accepts iOS file selections delivered through input events", () => {
    render(<UploadForm />);
    const input = screen.getByLabelText("사진 선택");

    fireEvent.input(input, {
      target: {
        files: [
          new File(["first"], "iphone-first.jpg", {
            type: "image/jpeg",
          }),
        ],
      },
    });
    fireEvent.input(input, {
      target: {
        files: [
          new File(["second"], "iphone-second.jpg", {
            type: "image/jpeg",
          }),
        ],
      },
    });

    expect(screen.getByText("iphone-first.jpg")).toBeInTheDocument();
    expect(screen.getByText("iphone-second.jpg")).toBeInTheDocument();
    expect(screen.getByText("선택한 사진 2장")).toBeInTheDocument();
  });

  it("clears the native filename after copying the selected photo", () => {
    render(<UploadForm />);
    const input = screen.getByLabelText("사진 선택");
    const files = [
      new File(["photo"], "bomi.jpg", { type: "image/jpeg" }),
    ];

    fireEvent.change(input, { target: { files } });

    expect(input).toBeInTheDocument();
    expect(screen.getByLabelText("사진 더 선택")).toBe(input);
    expect(input).toHaveValue("");
    expect(screen.getByText("사진 1장 선택됨")).toBeInTheDocument();
  });

  it("fills the remaining slots when later selections exceed the limit", () => {
    render(<UploadForm />);
    const firstBatch = Array.from(
      { length: 6 },
      (_, index) =>
        new File(["photo"], `first-${index + 1}.jpg`, {
          type: "image/jpeg",
        }),
    );
    const secondBatch = Array.from(
      { length: 5 },
      (_, index) =>
        new File(["photo"], `second-${index + 1}.jpg`, {
          type: "image/jpeg",
        }),
    );

    const input = screen.getByLabelText("사진 선택");
    fireEvent.change(input, {
      target: { files: firstBatch },
    });
    fireEvent.change(input, {
      target: { files: secondBatch },
    });

    expect(screen.getByRole("status")).toHaveTextContent(
      "안내: 최대 10장까지 추가되어, 초과한 1장은 제외되었습니다.",
    );
    expect(screen.getByText("선택한 사진 10장")).toBeInTheDocument();
    expect(screen.getByText("first-1.jpg")).toBeInTheDocument();
    expect(screen.getByText("second-1.jpg")).toBeInTheDocument();
    expect(screen.getByText("second-4.jpg")).toBeInTheDocument();
    expect(screen.queryByText("second-5.jpg")).not.toBeInTheDocument();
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
