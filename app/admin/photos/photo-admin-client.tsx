"use client";

import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

type AdminPhotoFile = {
  id: string;
  photoIndex: number;
  signedUrl: string;
  originalFileName: string;
  byteSize: number;
  selectedForPromotion: boolean;
  watermarkStatus: string;
};

type AdminSubmission = {
  id: string;
  createdAt: string;
  completedAt: string | null;
  shelterName: string;
  animalName: string;
  animalDescription: string;
  photographerName: string;
  organizationName: string;
  volunteerPhoneLast4: string;
  photoCount: number;
  photos: AdminPhotoFile[];
};

type ListResponse = {
  ok: boolean;
  error?: string;
  submissions?: AdminSubmission[];
};

const TOKEN_KEY = "mpz-admin-token";

function formatDate(value: string | null): string {
  if (!value) return "-";
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatBytes(value: number): string {
  if (value < 1024 * 1024) return `${Math.round(value / 1024)}KB`;
  return `${(value / 1024 / 1024).toFixed(1)}MB`;
}

async function readJson<T>(
  url: string,
  token: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      "content-type": "application/json",
      "x-admin-token": token,
      ...init?.headers,
    },
  });
  const result = (await response.json()) as T & {
    ok?: boolean;
    error?: string;
  };

  if (!response.ok || result.ok === false) {
    throw new Error(result.error || "요청에 실패했습니다.");
  }

  return result;
}

export function PhotoAdminClient() {
  const [token, setToken] = useState("");
  const [tokenInput, setTokenInput] = useState("");
  const [submissions, setSubmissions] = useState<AdminSubmission[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingPhotoId, setSavingPhotoId] = useState("");
  const [error, setError] = useState("");

  const selectedCount = useMemo(
    () =>
      submissions.reduce(
        (count, submission) =>
          count +
          submission.photos.filter((photo) => photo.selectedForPromotion)
            .length,
        0,
      ),
    [submissions],
  );

  useEffect(() => {
    const savedToken = sessionStorage.getItem(TOKEN_KEY) || "";
    if (!savedToken) return;
    setToken(savedToken);
    setTokenInput(savedToken);
  }, []);

  const loadSubmissions = useCallback(async (nextToken = token) => {
    setLoading(true);
    setError("");
    try {
      const result = await readJson<ListResponse>(
        "/api/admin/photo-submissions",
        nextToken,
      );
      setSubmissions(result.submissions || []);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "사진 목록을 불러오지 못했습니다.",
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    void loadSubmissions(token);
  }, [loadSubmissions, token]);

  function saveToken(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextToken = tokenInput.trim();
    sessionStorage.setItem(TOKEN_KEY, nextToken);
    setToken(nextToken);
  }

  async function togglePhoto(photoFileId: string, selected: boolean) {
    setSavingPhotoId(photoFileId);
    setError("");
    try {
      await readJson("/api/admin/photo-files/selection", token, {
        method: "POST",
        body: JSON.stringify({ photoFileId, selected }),
      });
      setSubmissions((current) =>
        current.map((submission) => ({
          ...submission,
          photos: submission.photos.map((photo) =>
            photo.id === photoFileId
              ? {
                  ...photo,
                  selectedForPromotion: selected,
                  watermarkStatus: selected
                    ? "requested"
                    : photo.watermarkStatus === "completed"
                      ? "completed"
                      : "pending",
                }
              : photo,
          ),
        })),
      );
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "사진 선택 상태를 저장하지 못했습니다.",
      );
    } finally {
      setSavingPhotoId("");
    }
  }

  if (!token) {
    return (
      <section className="rounded-[1.75rem] bg-white p-5 shadow-[0_18px_50px_rgba(37,99,235,0.1)] sm:p-7">
        <form onSubmit={saveToken} className="space-y-4">
          <label className="block text-sm font-bold">
            관리자 비밀키
            <input
              type="password"
              value={tokenInput}
              onChange={(event) => setTokenInput(event.target.value)}
              className="mt-2 h-12 w-full rounded-xl border border-[#cbddeb] px-4 outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-[#2563eb]/15"
              placeholder="관리자 비밀키를 입력해 주세요"
              required
            />
          </label>
          <button
            type="submit"
            className="min-h-12 w-full rounded-2xl bg-[#2563eb] px-5 font-extrabold text-white shadow-lg shadow-[#2563eb]/20"
          >
            사진 목록 보기
          </button>
        </form>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-[0_12px_36px_rgba(37,99,235,0.08)]">
        <div>
          <p className="text-sm font-bold text-[#647b8f]">
            제출 {submissions.length}건 · 채택 사진 {selectedCount}장
          </p>
          <p className="mt-1 text-xs text-[#8298aa]">
            채택한 사진은 이후 워터마크 생성 대상이 됩니다.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void loadSubmissions()}
            disabled={loading}
            className="rounded-xl border border-[#cbddeb] px-4 py-2 text-sm font-bold text-[#2563eb] disabled:opacity-60"
          >
            {loading ? "불러오는 중" : "새로고침"}
          </button>
          <button
            type="button"
            onClick={() => {
              sessionStorage.removeItem(TOKEN_KEY);
              setToken("");
              setTokenInput("");
              setSubmissions([]);
            }}
            className="rounded-xl bg-[#eaf3fb] px-4 py-2 text-sm font-bold text-[#39566d]"
          >
            키 변경
          </button>
        </div>
      </div>

      {error && (
        <p className="rounded-2xl bg-[#fff4ef] p-4 text-sm font-bold text-[#a33d28]">
          {error}
        </p>
      )}

      {!loading && submissions.length === 0 && !error && (
        <p className="rounded-2xl bg-white p-5 text-sm text-[#647b8f]">
          아직 완료된 업로드가 없습니다.
        </p>
      )}

      {submissions.map((submission) => (
        <article
          key={submission.id}
          className="rounded-[1.75rem] bg-white p-4 shadow-[0_18px_50px_rgba(37,99,235,0.1)] sm:p-6"
        >
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs font-bold text-[#2563eb]">
                {formatDate(submission.completedAt || submission.createdAt)}
              </p>
              <h2 className="mt-1 text-xl font-extrabold tracking-[-0.03em]">
                {submission.animalName}
              </h2>
              <p className="mt-1 text-sm text-[#647b8f]">
                {submission.shelterName} · {submission.photographerName}
                {submission.organizationName
                  ? ` / ${submission.organizationName}`
                  : ""}
                {submission.volunteerPhoneLast4
                  ? ` · 휴대폰 ${submission.volunteerPhoneLast4}`
                  : ""}
              </p>
            </div>
            <span className="w-fit rounded-full bg-[#eaf3fb] px-3 py-1 text-xs font-extrabold text-[#2563eb]">
              사진 {submission.photos.length}장
            </span>
          </div>

          {submission.animalDescription && (
            <p className="mb-4 rounded-2xl bg-[#f5faff] p-3 text-sm leading-6 text-[#39566d]">
              {submission.animalDescription}
            </p>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {submission.photos.map((photo) => (
              <div
                key={photo.id}
                className="overflow-hidden rounded-2xl border border-[#d8e8f4] bg-[#f8fbff]"
              >
                {/* Signed Supabase URLs are short-lived external URLs, so a plain image keeps this preview path configuration-free. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.signedUrl}
                  alt={`${submission.animalName} ${photo.photoIndex + 1}번째 사진`}
                  className="aspect-square w-full object-cover"
                />
                <div className="space-y-2 p-3">
                  <p className="truncate text-xs font-bold text-[#39566d]">
                    {photo.originalFileName}
                  </p>
                  <p className="text-[11px] text-[#8298aa]">
                    {formatBytes(photo.byteSize)} · {photo.watermarkStatus}
                  </p>
                  <button
                    type="button"
                    disabled={savingPhotoId === photo.id}
                    onClick={() =>
                      void togglePhoto(
                        photo.id,
                        !photo.selectedForPromotion,
                      )
                    }
                    className={`min-h-10 w-full rounded-xl px-3 text-sm font-extrabold transition disabled:opacity-60 ${
                      photo.selectedForPromotion
                        ? "bg-[#2563eb] text-white"
                        : "bg-white text-[#2563eb] ring-1 ring-[#cbddeb]"
                    }`}
                  >
                    {photo.selectedForPromotion ? "채택됨" : "채택하기"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </article>
      ))}
    </section>
  );
}
