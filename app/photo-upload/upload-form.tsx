"use client";

import Image from "next/image";
import { FormEvent, useEffect, useRef, useState } from "react";
import { z } from "zod";

import { ConsentFields } from "@/components/photo-upload/consent-fields";
import { PhotoPicker } from "@/components/photo-upload/photo-picker";
import { ProgressPanel } from "@/components/photo-upload/progress-panel";
import { SuccessPanel } from "@/components/photo-upload/success-panel";
import {
  blobToBase64,
  processPhoto,
} from "@/lib/photo-upload/client-image";
import { MAX_PHOTOS } from "@/lib/photo-upload/constants";
import type {
  StartResponse,
  SubmissionMetadata,
} from "@/lib/photo-upload/contracts";
import {
  uploadSubmission,
  type UploadProgress,
} from "@/lib/photo-upload/orchestrator";
import {
  loadUploadPreferences,
  saveUploadPreference,
  type UploadPreferences,
} from "@/lib/photo-upload/preferences";
import {
  validateFiles,
  validateMetadata,
} from "@/lib/photo-upload/validation";
import { postJsonWithUploadProgress } from "@/lib/photo-upload/xhr-upload";

type Status = "idle" | "uploading" | "error" | "success";

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = (await response.json()) as T & {
    ok?: boolean;
    error?: string;
  };

  if (!response.ok || result.ok === false) {
    throw new Error(result.error || "업로드 요청에 실패했습니다.");
  }

  return result;
}

function errorMessage(error: unknown): string {
  if (error instanceof z.ZodError) {
    return error.issues[0]?.message || "입력 내용을 확인해 주세요.";
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "업로드에 실패했습니다. 잠시 후 다시 시도해 주세요.";
}

export function UploadForm({
  initialStatus = "idle",
}: {
  initialStatus?: "idle" | "success";
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<Status>(initialStatus);
  const [progress, setProgress] = useState<UploadProgress>({
    phase: "processing",
    percent: 0,
    photoCurrent: 0,
    photoTotal: 0,
  });
  const [error, setError] = useState("");
  const [pickerError, setPickerError] = useState("");
  const [pickerNotice, setPickerNotice] = useState("");
  const [canRetry, setCanRetry] = useState(false);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [preferences, setPreferences] = useState<UploadPreferences>({
    shelterName: "",
    photographerName: "",
    organizationName: "",
    volunteerPhoneLast4: "",
  });
  const filesRef = useRef<File[]>([]);
  const retryRef = useRef<null | (() => Promise<void>)>(null);
  const completedOperations = useRef(new Set<string>());

  useEffect(() => {
    setPreferences(loadUploadPreferences());
  }, []);

  function updatePreference(
    key: keyof UploadPreferences,
    value: string,
  ) {
    setPreferences((current) => ({ ...current, [key]: value }));
  }

  if (status === "success") {
    return <SuccessPanel />;
  }

  async function run(
    metadata: SubmissionMetadata,
    selectedFiles: File[],
  ): Promise<void> {
    const execute = async () => {
      setStatus("uploading");
      setError("");
      try {
        await uploadSubmission({
          files: selectedFiles,
          metadata,
          process: processPhoto,
          completedOperations: completedOperations.current,
          start: (value) =>
            postJson<StartResponse>("/api/photo-upload/start", value),
          upload: async ({ blob, onByteProgress, ...value }) => {
            await postJsonWithUploadProgress(
              "/api/photo-upload/upload",
              {
                ...value,
                base64: await blobToBase64(blob),
              },
              onByteProgress,
            );
          },
          complete: async (value) => {
            await postJson("/api/photo-upload/complete", value);
          },
          onProgress: setProgress,
        });
        setCanRetry(false);
        setStatus("success");
      } catch (caught) {
        setError(errorMessage(caught));
        setStatus("error");
      }
    };

    retryRef.current = execute;
    setCanRetry(true);
    await execute();
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    retryRef.current = null;
    setCanRetry(false);

    try {
      validateFiles(files);
      setPickerError("");
    } catch (caught) {
      setPickerError(errorMessage(caught));
      return;
    }

    try {
      const data = new FormData(event.currentTarget);
      const metadata = validateMetadata({
        submissionId: crypto.randomUUID(),
        shelterName: data.get("shelterName"),
        animalName: data.get("animalName"),
        animalDescription: data.get("animalDescription") ?? "",
        photographerName: data.get("photographerName"),
        organizationName: data.get("organizationName") ?? "",
        volunteerPhoneLast4: data.get("volunteerPhoneLast4") ?? "",
        directPhotoConsent: data.get("directPhotoConsent") === "on",
        promotionConsent: data.get("promotionConsent") === "on",
        honeypot: data.get("website") ?? "",
        photoCount: files.length,
      });

      completedOperations.current = new Set<string>();
      setProgress({
        phase: "processing",
        percent: 0,
        photoCurrent: 1,
        photoTotal: files.length,
      });
      await run(metadata, [...files]);
    } catch (caught) {
      setError(errorMessage(caught));
      setStatus("error");
    }
  }

  const busy = status === "uploading";
  const inputClass =
    "mt-2 h-12 w-full rounded-xl border border-[#cbddeb] bg-white px-4 text-base outline-none transition placeholder:text-[#8ba2b5] focus:border-[#2563eb] focus:ring-2 focus:ring-[#2563eb]/15 disabled:bg-[#eef5fa]";

  return (
    <section className="rounded-[2rem] bg-white p-5 shadow-[0_18px_50px_rgba(37,99,235,0.1)] sm:p-8">
      <header className="mb-7">
        <div className="flex items-center gap-3">
          <Image
            src="/mpz-app-logo.png"
            alt="MPZ 마이펫가디언즈 로고"
            width={48}
            height={48}
            priority
            className="size-12 shrink-0 object-contain"
          />
          <div>
            <p className="text-sm font-extrabold tracking-[-0.02em] text-[#18324a]">
              MPZ 마이펫가디언즈
            </p>
            <p className="mt-0.5 text-xs text-[#647b8f]">
              유기동물 입양 중개 서비스
            </p>
          </div>
        </div>
        <h1 className="mt-5 text-3xl font-extrabold tracking-[-0.045em]">
          내가 찍은 사진으로 입양 홍보하기
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#647b8f]">
          <span className="block">내가 찍은 사진이</span>
          <span className="block">
            아이에게 새로운 가족을 찾아줄지도 몰라요!
          </span>
        </p>
      </header>

      <form onSubmit={onSubmit}>
        <PhotoPicker
          files={files}
          error={pickerError}
          notice={pickerNotice}
          disabled={busy}
          onChange={(selected) => {
            const currentFiles = filesRef.current;
            const remainingSlots = Math.max(
              MAX_PHOTOS - currentFiles.length,
              0,
            );
            const acceptedFiles = selected.slice(0, remainingSlots);
            const excludedCount = selected.length - acceptedFiles.length;
            const nextFiles = [...currentFiles, ...acceptedFiles];

            try {
              validateFiles(nextFiles);
              filesRef.current = nextFiles;
              setFiles(nextFiles);
              setPickerError("");
              setPickerNotice(
                excludedCount > 0
                  ? `최대 10장까지 추가되어, 초과한 ${excludedCount}장은 제외되었습니다.`
                  : "",
              );
              setError("");
              retryRef.current = null;
              setCanRetry(false);
              if (status === "error") setStatus("idle");
            } catch (caught) {
              setPickerError(errorMessage(caught));
              setPickerNotice("");
            }
          }}
          onRemove={(index) => {
            const nextFiles = filesRef.current.filter(
              (_, itemIndex) => itemIndex !== index,
            );
            filesRef.current = nextFiles;
            setFiles(nextFiles);
            retryRef.current = null;
            setCanRetry(false);
            setPickerError("");
            setPickerNotice("");
          }}
        />

        <div
          data-testid="metadata-fields"
          className={`${files.length > 0 ? "mt-4" : "mt-6"} space-y-4`}
        >
          <label className="block text-sm font-bold">
            보호센터명 <span className="text-[#2563eb]">*</span>
            <input
              className={inputClass}
              name="shelterName"
              aria-label="보호센터명"
              placeholder="보호센터명을 입력해 주세요"
              value={preferences.shelterName}
              onChange={(event) =>
                updatePreference("shelterName", event.target.value)
              }
              onBlur={(event) =>
                saveUploadPreference("shelterName", event.target.value)
              }
              maxLength={80}
              required
              disabled={busy}
            />
          </label>
          <label className="block text-sm font-bold">
            동물 이름 <span className="text-[#2563eb]">*</span>
            <input
              className={inputClass}
              name="animalName"
              aria-label="동물 이름"
              placeholder="동물 이름을 입력해 주세요"
              maxLength={80}
              required
              disabled={busy}
            />
          </label>
          <div
            className="grid grid-cols-2 gap-3 sm:grid-cols-3"
            role="group"
            aria-label="촬영자 정보"
          >
            <label className="block min-w-0 text-sm font-bold">
              촬영자 이름 <span className="text-[#2563eb]">*</span>
              <input
                className={`${inputClass} px-3`}
                name="photographerName"
                aria-label="촬영자 이름"
                placeholder="이름"
                value={preferences.photographerName}
                onChange={(event) =>
                  updatePreference(
                    "photographerName",
                    event.target.value,
                  )
                }
                onBlur={(event) =>
                  saveUploadPreference(
                    "photographerName",
                    event.target.value,
                  )
                }
                maxLength={60}
                required
                disabled={busy}
              />
            </label>
            <label className="block min-w-0 text-sm font-bold">
              봉사단체명{" "}
              <span className="font-normal text-[#8298aa]">(선택)</span>
              <input
                className={`${inputClass} px-3`}
                name="organizationName"
                aria-label="봉사단체명"
                placeholder="단체명"
                value={preferences.organizationName}
                onChange={(event) =>
                  updatePreference(
                    "organizationName",
                    event.target.value,
                  )
                }
                onBlur={(event) =>
                  saveUploadPreference(
                    "organizationName",
                    event.target.value,
                  )
                }
                maxLength={80}
                disabled={busy}
              />
            </label>
            <label className="col-span-2 block min-w-0 text-sm font-bold sm:col-span-1">
              휴대폰 뒷자리{" "}
              <span className="text-[#2563eb]">*</span>
              <input
                className={`${inputClass} px-3`}
                name="volunteerPhoneLast4"
                aria-label="휴대폰 뒷자리 4자리"
                placeholder="1234"
                value={preferences.volunteerPhoneLast4}
                onChange={(event) =>
                  updatePreference(
                    "volunteerPhoneLast4",
                    event.target.value.replace(/\D/g, "").slice(0, 4),
                  )
                }
                onBlur={(event) =>
                  saveUploadPreference(
                    "volunteerPhoneLast4",
                    event.target.value,
                  )
                }
                inputMode="numeric"
                pattern="[0-9]{4}"
                maxLength={4}
                required
                disabled={busy}
              />
            </label>
          </div>
          <p className="-mt-2 text-xs leading-5 text-[#6f8799]">
            이름과 단체명은 사진에 출처로 사용되고, 휴대폰 뒷자리는 로그인 기능 추가할 때 사용되요.
          </p>
          <div>
            <button
              type="button"
              aria-expanded={descriptionExpanded}
              aria-controls="animal-description-field"
              disabled={busy}
              onClick={() => setDescriptionExpanded((expanded) => !expanded)}
              className="flex min-h-11 w-full items-center justify-between rounded-xl border border-[#cfe1ef] bg-[#f2f8fd] px-4 text-left text-sm font-bold text-[#39566d] transition hover:bg-[#e8f4fd] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 disabled:opacity-60"
            >
              <span>
                {descriptionExpanded
                  ? "동물 소개 접기"
                  : "동물 소개 (선택)"}
              </span>
              <span aria-hidden="true" className="text-lg font-normal">
                {descriptionExpanded ? "−" : "+"}
              </span>
            </button>
            <div
              id="animal-description-field"
              className="mt-3"
              hidden={!descriptionExpanded}
            >
              <label className="block text-sm font-bold">
                동물 소개
                <textarea
                  className={`${inputClass} min-h-28 resize-y py-3`}
                  name="animalDescription"
                  aria-label="동물 소개"
                  placeholder="성격, 좋아하는 것, 사람이나 다른 동물과의 관계 등을 자유롭게 적어주세요."
                  maxLength={500}
                  disabled={busy}
                />
              </label>
            </div>
          </div>
          <input
            name="website"
            tabIndex={-1}
            autoComplete="off"
            className="hidden"
            aria-hidden="true"
          />
        </div>

        <ConsentFields disabled={busy} />

        {(busy || (status === "error" && canRetry)) && (
          <ProgressPanel
            percent={progress.percent}
            photoCurrent={progress.photoCurrent}
            photoTotal={progress.photoTotal}
            phase={progress.phase}
            stage={progress.stage}
            error={status === "error" ? error : undefined}
            onRetry={
              status === "error"
                ? () => {
                    void retryRef.current?.();
                  }
                : undefined
            }
          />
        )}
        {status === "error" && !canRetry && (
          <p className="mt-5 text-sm leading-6 text-[#a33d28]" role="alert">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="mt-[5px] min-h-14 w-full rounded-2xl bg-[#2563eb] px-5 font-extrabold text-white shadow-lg shadow-[#2563eb]/20 transition hover:bg-[#1d4ed8] focus:outline-none focus:ring-2 focus:ring-[#1d4ed8] focus:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
        >
          {busy ? "업로드 중..." : "업로드하기"}
        </button>
      </form>
    </section>
  );
}
