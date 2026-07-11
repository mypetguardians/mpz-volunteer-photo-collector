import { z } from "zod";

import {
  ACCEPTED_MIME_TYPES,
  MAX_PHOTOS,
  MAX_SOURCE_BYTES,
} from "./constants";
import type { SubmissionMetadata } from "./contracts";

const requiredText = (
  requiredMessage: string,
  maxLength: number,
  maxMessage: string,
) =>
  z
    .string({ error: requiredMessage })
    .trim()
    .min(1, { error: requiredMessage })
    .max(maxLength, { error: maxMessage });

const metadataSchema: z.ZodType<SubmissionMetadata> = z.object({
  submissionId: z.uuid({ error: "제출 식별자가 올바르지 않습니다." }),
  shelterName: requiredText(
    "보호센터명을 입력해 주세요.",
    80,
    "보호센터명은 80자 이하로 입력해 주세요.",
  ),
  animalName: requiredText(
    "동물 이름을 입력해 주세요.",
    80,
    "동물 이름은 80자 이하로 입력해 주세요.",
  ),
  animalDescription: z
    .string({ error: "동물 소개를 확인해 주세요." })
    .trim()
    .max(500, { error: "동물 소개는 500자 이하로 입력해 주세요." }),
  photographerName: requiredText(
    "촬영자명을 입력해 주세요.",
    60,
    "촬영자명은 60자 이하로 입력해 주세요.",
  ),
  organizationName: z
    .string({ error: "봉사단체명을 확인해 주세요." })
    .trim()
    .max(80, { error: "봉사단체명은 80자 이하로 입력해 주세요." }),
  volunteerPhoneLast4: z
    .string({ error: "휴대폰 번호 뒷자리를 확인해 주세요." })
    .trim()
    .regex(/^$|^\d{4}$/, {
      error: "휴대폰 번호 뒷자리는 숫자 4자리로 입력해 주세요.",
    }),
  directPhotoConsent: z.literal(true, {
    error: "사진 촬영 및 제출에 동의해 주세요.",
  }),
  promotionConsent: z.literal(true, {
    error: "홍보 활용에 동의해 주세요.",
  }),
  honeypot: z.literal("", {
    error: "자동 제출이 감지되었습니다. 페이지를 새로고침해 주세요.",
  }),
  photoCount: z
    .number({ error: "사진 수를 확인해 주세요." })
    .int({ error: "사진 수를 확인해 주세요." })
    .min(1, { error: "사진을 1장 이상 선택해 주세요." })
    .max(MAX_PHOTOS, { error: "사진은 최대 10장까지 선택할 수 있습니다." }),
});

export function validateMetadata(input: unknown): SubmissionMetadata {
  return metadataSchema.parse(input);
}

export function validateFiles(files: File[]): File[] {
  if (files.length < 1) {
    throw new Error("사진을 1장 이상 선택해 주세요.");
  }
  if (files.length > MAX_PHOTOS) {
    throw new Error("사진은 최대 10장까지 선택할 수 있습니다.");
  }

  for (const file of files) {
    if (file.size > MAX_SOURCE_BYTES) {
      throw new Error("사진은 장당 15MB 이하인 파일을 선택해 주세요.");
    }

    const extension = file.name.toLowerCase().match(/\.([^.]+)$/)?.[1];
    const isBlankMimeHeic = file.type === "" && (
      extension === "heic" || extension === "heif"
    );

    if (!ACCEPTED_MIME_TYPES.has(file.type) && !isBlankMimeHeic) {
      throw new Error("JPEG, PNG, WebP, HEIC 또는 HEIF 사진을 선택해 주세요.");
    }
  }

  return files;
}

export function watermarkLabel(
  organizationName: string,
  photographerName: string,
): string {
  const organization = organizationName.trim();
  const photographer = photographerName.trim();
  const attribution = organization
    ? `${organization} / ${photographer}`
    : photographer;

  return `출처: ${attribution}`;
}
