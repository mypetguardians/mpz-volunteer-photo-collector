"use client";

import { FormEvent, useRef, useState } from "react";
import { z } from "zod";

import { ConsentFields } from "@/components/photo-upload/consent-fields";
import { PhotoPicker } from "@/components/photo-upload/photo-picker";
import { ProgressPanel } from "@/components/photo-upload/progress-panel";
import { SuccessPanel } from "@/components/photo-upload/success-panel";
import {
  blobToBase64,
  processPhoto,
} from "@/lib/photo-upload/client-image";
import type {
  StartResponse,
  SubmissionMetadata,
} from "@/lib/photo-upload/contracts";
import {
  uploadSubmission,
  type UploadProgress,
} from "@/lib/photo-upload/orchestrator";
import {
  validateFiles,
  validateMetadata,
  watermarkLabel,
} from "@/lib/photo-upload/validation";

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
    phase: "preparing",
    current: 0,
    total: 0,
  });
  const [error, setError] = useState("");
  const [canRetry, setCanRetry] = useState(false);
  const retryRef = useRef<null | (() => Promise<void>)>(null);
  const completedOperations = useRef(new Set<string>());

  if (status === "success") {
    return <SuccessPanel />;
  }

  async function run(
    metadata: SubmissionMetadata,
    selectedFiles: File[],
  ): Promise<void> {
    const label = watermarkLabel(
      metadata.organizationName,
      metadata.photographerName,
    );

    const execute = async () => {
      setStatus("uploading");
      setError("");
      try {
        await uploadSubmission({
          files: selectedFiles,
          label,
          metadata,
          process: processPhoto,
          completedOperations: completedOperations.current,
          start: (value) =>
            postJson<StartResponse>("/api/photo-upload/start", value),
          upload: async ({ blob, ...value }) => {
            await postJson("/api/photo-upload/upload", {
              ...value,
              base64: await blobToBase64(blob),
            });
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
      const data = new FormData(event.currentTarget);
      const metadata = validateMetadata({
        submissionId: crypto.randomUUID(),
        shelterName: data.get("shelterName"),
        animalName: data.get("animalName"),
        photographerName: data.get("photographerName"),
        organizationName: data.get("organizationName") ?? "",
        directPhotoConsent: data.get("directPhotoConsent") === "on",
        promotionConsent: data.get("promotionConsent") === "on",
        honeypot: data.get("website") ?? "",
        photoCount: files.length,
      });

      completedOperations.current = new Set<string>();
      setProgress({
        phase: "preparing",
        current: 0,
        total: files.length * 2,
      });
      await run(metadata, [...files]);
    } catch (caught) {
      setError(errorMessage(caught));
      setStatus("error");
    }
  }

  const busy = status === "uploading";
  const inputClass =
    "mt-2 h-12 w-full rounded-xl border border-[#e5dcd4] bg-white px-4 text-base outline-none transition placeholder:text-[#b0a39a] focus:border-[#e86f51] focus:ring-2 focus:ring-[#e86f51]/15 disabled:bg-[#f7f2ee]";

  return (
    <section className="rounded-[2rem] bg-[#fffdf9] p-5 shadow-[0_18px_50px_rgba(88,62,45,0.1)] sm:p-8">
      <header className="mb-7">
        <p className="text-xs font-black tracking-[0.22em] text-[#d75e42]">
          MPZ
        </p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-[-0.045em]">
          봉사 사진 보내기
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#7b6f67]">
          사진을 먼저 고르고, 간단한 정보만 적어주세요.
        </p>
      </header>

      <form onSubmit={onSubmit}>
        <PhotoPicker
          files={files}
          disabled={busy}
          onChange={(selected) => {
            try {
              validateFiles(selected);
              setFiles(selected);
              setError("");
              retryRef.current = null;
              setCanRetry(false);
              if (status === "error") setStatus("idle");
            } catch (caught) {
              setError(errorMessage(caught));
              setStatus("error");
            }
          }}
          onRemove={(index) => {
            setFiles((current) =>
              current.filter((_, itemIndex) => itemIndex !== index),
            );
            retryRef.current = null;
            setCanRetry(false);
          }}
        />

        <div className="mt-8 space-y-5">
          <label className="block text-sm font-bold">
            보호센터명 <span className="text-[#e86f51]">*</span>
            <input
              className={inputClass}
              name="shelterName"
              aria-label="보호센터명"
              placeholder="보호센터명을 입력해 주세요"
              maxLength={80}
              required
              disabled={busy}
            />
          </label>
          <label className="block text-sm font-bold">
            아이 이름 <span className="text-[#e86f51]">*</span>
            <input
              className={inputClass}
              name="animalName"
              aria-label="아이 이름"
              placeholder="아이 이름을 입력해 주세요"
              maxLength={80}
              required
              disabled={busy}
            />
          </label>
          <label className="block text-sm font-bold">
            촬영자 이름 <span className="text-[#e86f51]">*</span>
            <input
              className={inputClass}
              name="photographerName"
              aria-label="촬영자 이름"
              placeholder="이름을 입력해 주세요"
              maxLength={60}
              required
              disabled={busy}
            />
          </label>
          <label className="block text-sm font-bold">
            단체명{" "}
            <span className="font-normal text-[#a3968d]">(선택)</span>
            <input
              className={inputClass}
              name="organizationName"
              aria-label="단체명"
              placeholder="소속 단체가 있다면 입력해 주세요"
              maxLength={80}
              disabled={busy}
            />
          </label>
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
            current={progress.current}
            total={progress.total}
            phase={progress.phase}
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
          className="mt-7 min-h-14 w-full rounded-2xl bg-[#e86f51] px-5 font-extrabold text-white shadow-lg shadow-[#e86f51]/20 transition hover:bg-[#dc6347] focus:outline-none focus:ring-2 focus:ring-[#c94f34] focus:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
        >
          {busy ? "업로드 중..." : "업로드하기"}
        </button>
      </form>
    </section>
  );
}
