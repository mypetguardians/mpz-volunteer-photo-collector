export type SubmissionMetadata = {
  submissionId: string;
  shelterName: string;
  animalName: string;
  animalDescription: string;
  photographerName: string;
  organizationName: string;
  volunteerPhoneLast4: string;
  directPhotoConsent: true;
  promotionConsent: true;
  honeypot: string;
  photoCount: number;
};

export type UploadVariant = "original";

export type StartResponse = {
  ok: true;
  uploadSession: string;
  storagePrefix: string;
  startedAt: string;
};

export type UploadImageRequest = {
  submissionId: string;
  uploadSession: string;
  photoIndex: number;
  variant: UploadVariant;
  fileName: string;
  contentType: string;
  base64: string;
};

export type CompleteRequest = {
  submissionId: string;
  uploadSession: string;
};
