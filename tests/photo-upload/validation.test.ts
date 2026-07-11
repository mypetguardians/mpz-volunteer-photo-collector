import { describe, expect, it } from "vitest";

import {
  validateFiles,
  validateMetadata,
  watermarkLabel,
} from "@/lib/photo-upload/validation";

const validMetadata = {
  submissionId: "123e4567-e89b-42d3-a456-426614174000",
  shelterName: "행복센터",
  animalName: "봄이",
  animalDescription: "",
  photographerName: "김봉사",
  organizationName: "",
  volunteerPhoneLast4: "",
  directPhotoConsent: true,
  promotionConsent: true,
  honeypot: "",
  photoCount: 2,
};

describe("validateMetadata", () => {
  it("trims valid metadata and accepts both required consents", () => {
    expect(
      validateMetadata({
        ...validMetadata,
        shelterName: " 행복센터 ",
        animalName: " 봄이 ",
        animalDescription: " 사람을 좋아해요. ",
        photographerName: " 김봉사 ",
        organizationName: " MPZ 봉사단 ",
        volunteerPhoneLast4: " 1234 ",
      }),
    ).toEqual({
      ...validMetadata,
      shelterName: "행복센터",
      animalName: "봄이",
      animalDescription: "사람을 좋아해요.",
      photographerName: "김봉사",
      organizationName: "MPZ 봉사단",
      volunteerPhoneLast4: "1234",
    });
  });

  it("accepts an empty optional phone suffix and rejects non-four-digit values", () => {
    expect(
      validateMetadata({
        ...validMetadata,
        volunteerPhoneLast4: "",
      }).volunteerPhoneLast4,
    ).toBe("");

    expect(() =>
      validateMetadata({
        ...validMetadata,
        volunteerPhoneLast4: "12ab",
      }),
    ).toThrow("휴대폰 번호 뒷자리는 숫자 4자리로 입력해 주세요.");
  });

  it("rejects an animal description longer than 500 characters", () => {
    expect(() =>
      validateMetadata({
        ...validMetadata,
        animalDescription: "가".repeat(501),
      }),
    ).toThrow("동물 소개는 500자 이하로 입력해 주세요.");
  });

  it.each([
    ["directPhotoConsent", false],
    ["promotionConsent", false],
  ] as const)("rejects when %s is not accepted", (field, value) => {
    expect(() =>
      validateMetadata({ ...validMetadata, [field]: value }),
    ).toThrow("동의");
  });

  it("returns an actionable Korean error for invalid metadata", () => {
    expect(() =>
      validateMetadata({ ...validMetadata, shelterName: "   " }),
    ).toThrow("보호센터명을 입력해 주세요.");
  });

  it("rejects a non-empty honeypot", () => {
    expect(() =>
      validateMetadata({ ...validMetadata, honeypot: "spam" }),
    ).toThrow("자동 제출이 감지되었습니다.");
  });
});

describe("validateFiles", () => {
  it("accepts an ordinary JPEG file", () => {
    const file = new File(["x"], "photo.jpg", { type: "image/jpeg" });

    expect(validateFiles([file])).toEqual([file]);
  });

  it("rejects more than ten photos", () => {
    const files = Array.from(
      { length: 11 },
      (_, index) => new File(["x"], `${index}.jpg`, { type: "image/jpeg" }),
    );

    expect(() => validateFiles(files)).toThrow("사진은 최대 10장");
  });

  it("rejects a source file over 15 MB", () => {
    const file = new File(
      [new Uint8Array(15 * 1024 * 1024 + 1)],
      "large.jpg",
      { type: "image/jpeg" },
    );

    expect(() => validateFiles([file])).toThrow("15MB 이하");
  });

  it("rejects an unsupported MIME type", () => {
    const file = new File(["x"], "photo.gif", { type: "image/gif" });

    expect(() => validateFiles([file])).toThrow(
      "JPEG, PNG, WebP, HEIC 또는 HEIF",
    );
  });

  it.each(["vacation.HEIC", "vacation.heif"])(
    "accepts a blank-MIME mobile HEIC file named %s",
    (name) => {
      const file = new File(["x"], name, { type: "" });

      expect(validateFiles([file])).toEqual([file]);
    },
  );

  it("rejects an unrelated blank-MIME file", () => {
    const file = new File(["x"], "notes.txt", { type: "" });

    expect(() => validateFiles([file])).toThrow(
      "JPEG, PNG, WebP, HEIC 또는 HEIF",
    );
  });
});

describe("watermarkLabel", () => {
  it("formats the label with an organization", () => {
    expect(watermarkLabel(" MPZ 봉사단 ", " 김봉사 ")).toBe(
      "출처: MPZ 봉사단 / 김봉사",
    );
  });

  it("formats the label with the photographer only", () => {
    expect(watermarkLabel("   ", " 김봉사 ")).toBe("출처: 김봉사");
  });
});
