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
  thumbnailUrl: string;
  watermarkedUrl: string;
  originalFileName: string;
  byteSize: number;
  selectedForPromotion: boolean;
  watermarkStatus: string;
};

type AdminSubmission = {
  id: string;
  createdAt: string;
  completedAt: string | null;
  reviewStatus: ReviewStatusFilter;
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

type ReviewStatusResponse = {
  ok: boolean;
  error?: string;
  watermarkedPhotos?: Array<{
    id: string;
    watermarkedUrl: string;
  }>;
};

type PhotoViewerState = {
  submissionId: string;
  photoId: string;
};

type ShelterGroup = {
  shelterName: string;
  submissions: AdminSubmission[];
};

type DateGroup = {
  dateLabel: string;
  shelters: ShelterGroup[];
};

type AdminFilters = {
  shelterName: string;
  animalName: string;
  photographerName: string;
};

type ReviewStatusFilter = "all" | "completed" | "pending";

const TOKEN_KEY = "mpz-admin-token";
const reviewStatusOptions: Array<{
  value: ReviewStatusFilter;
  label: string;
}> = [
  { value: "all", label: "전체보기" },
  { value: "completed", label: "처리완료" },
  { value: "pending", label: "미처리" },
];

function formatDate(value: string | null): string {
  if (!value) return "-";
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatDateHeading(value: string | null): string {
  if (!value) return "날짜 없음";
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "long",
  }).format(new Date(value));
}

function formatBytes(value: number): string {
  if (value < 1024 * 1024) return `${Math.round(value / 1024)}KB`;
  return `${(value / 1024 / 1024).toFixed(1)}MB`;
}

function groupSubmissions(submissions: AdminSubmission[]): DateGroup[] {
  const dateGroups: DateGroup[] = [];

  for (const submission of submissions) {
    const dateLabel = formatDateHeading(
      submission.completedAt || submission.createdAt,
    );
    let dateGroup = dateGroups.find((group) => group.dateLabel === dateLabel);
    if (!dateGroup) {
      dateGroup = { dateLabel, shelters: [] };
      dateGroups.push(dateGroup);
    }

    let shelterGroup = dateGroup.shelters.find(
      (group) => group.shelterName === submission.shelterName,
    );
    if (!shelterGroup) {
      shelterGroup = {
        shelterName: submission.shelterName,
        submissions: [],
      };
      dateGroup.shelters.push(shelterGroup);
    }

    shelterGroup.submissions.push(submission);
  }

  return dateGroups;
}

function uniqueValues(
  submissions: AdminSubmission[],
  selectValue: (submission: AdminSubmission) => string,
): string[] {
  return Array.from(
    new Set(
      submissions
        .map((submission) => selectValue(submission).trim())
        .filter(Boolean),
    ),
  ).sort((a, b) => a.localeCompare(b, "ko"));
}

function isSubmissionProcessed(submission: AdminSubmission): boolean {
  return submission.reviewStatus === "completed";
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
  const [savingSubmissionId, setSavingSubmissionId] = useState("");
  const [error, setError] = useState("");
  const [filters, setFilters] = useState<AdminFilters>({
    shelterName: "",
    animalName: "",
    photographerName: "",
  });
  const [reviewStatusFilter, setReviewStatusFilter] =
    useState<ReviewStatusFilter>("pending");
  const [viewer, setViewer] = useState<PhotoViewerState | null>(null);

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
  const processedSubmissionCount = useMemo(
    () => submissions.filter(isSubmissionProcessed).length,
    [submissions],
  );
  const shelterOptions = useMemo(
    () => uniqueValues(submissions, (submission) => submission.shelterName),
    [submissions],
  );
  const animalOptionSubmissions = useMemo(
    () =>
      submissions.filter((submission) =>
        filters.shelterName
          ? submission.shelterName === filters.shelterName
          : true,
      ),
    [filters.shelterName, submissions],
  );
  const animalOptions = useMemo(
    () =>
      uniqueValues(
        animalOptionSubmissions,
        (submission) => submission.animalName,
      ),
    [animalOptionSubmissions],
  );
  const photographerOptionSubmissions = useMemo(
    () =>
      animalOptionSubmissions.filter((submission) =>
        filters.animalName
          ? submission.animalName === filters.animalName
          : true,
      ),
    [animalOptionSubmissions, filters.animalName],
  );
  const photographerOptions = useMemo(
    () =>
      uniqueValues(
        photographerOptionSubmissions,
        (submission) => submission.photographerName,
      ),
    [photographerOptionSubmissions],
  );
  const visibleSubmissions = useMemo(
    () =>
      submissions.filter(
        (submission) => {
          const processed = isSubmissionProcessed(submission);
          const matchesReviewStatus =
            reviewStatusFilter === "all" ||
            (reviewStatusFilter === "completed" && processed) ||
            (reviewStatusFilter === "pending" && !processed);

          return (
            matchesReviewStatus &&
            (!filters.shelterName ||
              submission.shelterName === filters.shelterName) &&
            (!filters.animalName ||
              submission.animalName === filters.animalName) &&
            (!filters.photographerName ||
              submission.photographerName === filters.photographerName)
          );
        },
      ),
    [filters, reviewStatusFilter, submissions],
  );
  const groupedSubmissions = useMemo(
    () => groupSubmissions(visibleSubmissions),
    [visibleSubmissions],
  );
  const activeSubmission = useMemo(() => {
    if (!viewer) return null;
    return (
      submissions.find(
        (submission) => submission.id === viewer.submissionId,
      ) || null
    );
  }, [submissions, viewer]);
  const activePhotoIndex = useMemo(() => {
    if (!activeSubmission || !viewer) return -1;
    return activeSubmission.photos.findIndex(
      (photo) => photo.id === viewer.photoId,
    );
  }, [activeSubmission, viewer]);
  const activePhoto =
    activeSubmission && activePhotoIndex >= 0
      ? {
          submission: activeSubmission,
          photo: activeSubmission.photos[activePhotoIndex],
        }
      : null;

  useEffect(() => {
    const savedToken = sessionStorage.getItem(TOKEN_KEY) || "";
    if (!savedToken) return;
    setToken(savedToken);
    setTokenInput(savedToken);
  }, []);

  useEffect(() => {
    setFilters((current) => {
      const next = {
        shelterName:
          current.shelterName && !shelterOptions.includes(current.shelterName)
            ? ""
            : current.shelterName,
        animalName:
          current.animalName && !animalOptions.includes(current.animalName)
            ? ""
            : current.animalName,
        photographerName:
          current.photographerName &&
          !photographerOptions.includes(current.photographerName)
            ? ""
            : current.photographerName,
      };

      return next.shelterName === current.shelterName &&
        next.animalName === current.animalName &&
        next.photographerName === current.photographerName
        ? current
        : next;
    });
  }, [animalOptions, photographerOptions, shelterOptions]);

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

  async function setSubmissionReviewStatus(
    submissionId: string,
    reviewStatus: ReviewStatusFilter,
  ) {
    if (reviewStatus === "all") return;
    setSavingSubmissionId(submissionId);
    setError("");
    try {
      const result = await readJson<ReviewStatusResponse>(
        "/api/admin/photo-submissions/review-status",
        token,
        {
          method: "POST",
          body: JSON.stringify({ submissionId, reviewStatus }),
        },
      );
      const watermarkedUrls = new Map(
        (result.watermarkedPhotos || []).map((photo) => [
          photo.id,
          photo.watermarkedUrl,
        ]),
      );
      setSubmissions((current) =>
        current.map((submission) =>
          submission.id === submissionId
            ? {
                ...submission,
                reviewStatus,
                photos: submission.photos.map((photo) =>
                  watermarkedUrls.has(photo.id)
                    ? {
                        ...photo,
                        watermarkStatus: "completed",
                        watermarkedUrl: watermarkedUrls.get(photo.id) || "",
                      }
                    : photo,
                ),
              }
            : submission,
        ),
      );
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "처리 상태를 저장하지 못했습니다.",
      );
    } finally {
      setSavingSubmissionId("");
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
            제출 {submissions.length}건 · 표시 {visibleSubmissions.length}건 · 채택 사진 {selectedCount}장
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
              setFilters({
                shelterName: "",
                animalName: "",
                photographerName: "",
              });
              setReviewStatusFilter("pending");
              setViewer(null);
            }}
            className="rounded-xl bg-[#eaf3fb] px-4 py-2 text-sm font-bold text-[#39566d]"
          >
            키 변경
          </button>
        </div>
      </div>

      {submissions.length > 0 && (
        <div className="space-y-3 rounded-2xl bg-white p-4 shadow-[0_12px_36px_rgba(37,99,235,0.08)]">
          <div>
            <p className="mb-2 text-sm font-bold text-[#39566d]">
              처리 상태
              <span className="ml-2 text-xs font-semibold text-[#8298aa]">
                처리완료 {processedSubmissionCount}건 · 미처리{" "}
                {submissions.length - processedSubmissionCount}건
              </span>
            </p>
            <div
              role="group"
              aria-label="처리 상태 필터"
              className="grid grid-cols-3 gap-2"
            >
              {reviewStatusOptions.map((option) => {
                const active = reviewStatusFilter === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setReviewStatusFilter(option.value)}
                    className={`min-h-11 rounded-xl px-3 text-sm font-extrabold transition ${
                      active
                        ? "bg-[#2563eb] text-white shadow-lg shadow-[#2563eb]/15"
                        : "bg-[#eaf3fb] text-[#39566d]"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-sm font-bold text-[#39566d]">
              보호센터
              <select
                aria-label="보호센터 필터"
                value={filters.shelterName}
                onChange={(event) =>
                  setFilters({
                    shelterName: event.target.value,
                    animalName: "",
                    photographerName: "",
                  })
                }
                className="mt-2 h-11 w-full rounded-xl border border-[#cbddeb] bg-white px-3 text-sm outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-[#2563eb]/15"
              >
                <option value="">전체 보호센터</option>
                {shelterOptions.map((shelterName) => (
                  <option key={shelterName} value={shelterName}>
                    {shelterName}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-bold text-[#39566d]">
              동물
              <select
                aria-label="동물 필터"
                value={filters.animalName}
                onChange={(event) =>
                  setFilters((current) => ({
                    ...current,
                    animalName: event.target.value,
                    photographerName: "",
                  }))
                }
                className="mt-2 h-11 w-full rounded-xl border border-[#cbddeb] bg-white px-3 text-sm outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-[#2563eb]/15"
              >
                <option value="">전체 동물</option>
                {animalOptions.map((animalName) => (
                  <option key={animalName} value={animalName}>
                    {animalName}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-bold text-[#39566d]">
              촬영자
              <select
                aria-label="촬영자 필터"
                value={filters.photographerName}
                onChange={(event) =>
                  setFilters((current) => ({
                    ...current,
                    photographerName: event.target.value,
                  }))
                }
                className="mt-2 h-11 w-full rounded-xl border border-[#cbddeb] bg-white px-3 text-sm outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-[#2563eb]/15"
              >
                <option value="">전체 촬영자</option>
                {photographerOptions.map((photographerName) => (
                  <option key={photographerName} value={photographerName}>
                    {photographerName}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      )}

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

      {!loading &&
        submissions.length > 0 &&
        visibleSubmissions.length === 0 &&
        !error && (
          <p className="rounded-2xl bg-white p-5 text-sm text-[#647b8f]">
            조건에 맞는 사진이 없습니다.
          </p>
        )}

      {groupedSubmissions.map((dateGroup) => (
        <section key={dateGroup.dateLabel} className="space-y-3">
          <h2 className="px-1 text-lg font-extrabold tracking-[-0.03em] text-[#18324a]">
            {dateGroup.dateLabel}
          </h2>
          {dateGroup.shelters.map((shelterGroup) => (
            <section
              key={`${dateGroup.dateLabel}-${shelterGroup.shelterName}`}
              className="space-y-3 rounded-[1.75rem] bg-white p-4 shadow-[0_18px_50px_rgba(37,99,235,0.1)] sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e3eef7] pb-3">
                <h3 className="text-base font-extrabold text-[#2563eb]">
                  {shelterGroup.shelterName}
                </h3>
                <span className="rounded-full bg-[#eaf3fb] px-3 py-1 text-xs font-extrabold text-[#2563eb]">
                  {shelterGroup.submissions.length}건
                </span>
              </div>

              {shelterGroup.submissions.map((submission) => (
                <article
                  key={submission.id}
                  className="rounded-2xl border border-[#d8e8f4] bg-[#f8fbff] p-3 sm:p-4"
                >
                  <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-xs font-bold text-[#2563eb]">
                        {formatDate(
                          submission.completedAt || submission.createdAt,
                        )}
                      </p>
                      <h4 className="mt-1 text-xl font-extrabold tracking-[-0.03em]">
                        {submission.animalName}
                      </h4>
                      <p className="mt-1 text-sm text-[#647b8f]">
                        {submission.photographerName}
                        {submission.organizationName
                          ? ` / ${submission.organizationName}`
                          : ""}
                        {submission.volunteerPhoneLast4
                          ? ` · 휴대폰 ${submission.volunteerPhoneLast4}`
                          : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="w-fit rounded-full bg-white px-3 py-1 text-xs font-extrabold text-[#2563eb] ring-1 ring-[#cbddeb]">
                        사진 {submission.photos.length}장
                      </span>
                      <button
                        type="button"
                        aria-label={`${submission.animalName} 업로드 처리완료`}
                        disabled={
                          savingSubmissionId === submission.id ||
                          submission.reviewStatus === "completed"
                        }
                        onClick={() =>
                          void setSubmissionReviewStatus(
                            submission.id,
                            "completed",
                          )
                        }
                        className={`min-h-9 rounded-xl px-3 text-xs font-extrabold transition disabled:opacity-60 ${
                          submission.reviewStatus === "completed"
                            ? "bg-[#dbeafe] text-[#2563eb]"
                            : "bg-[#2563eb] text-white"
                        }`}
                      >
                        {submission.reviewStatus === "completed"
                          ? "처리완료"
                          : "이 업로드 처리완료"}
                      </button>
                    </div>
                  </div>

                  {submission.animalDescription && (
                    <p className="mb-4 rounded-2xl bg-white p-3 text-sm leading-6 text-[#39566d]">
                      {submission.animalDescription}
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                    {submission.photos.map((photo) => (
                      <div
                        key={photo.id}
                        className="overflow-hidden rounded-2xl border border-[#d8e8f4] bg-white"
                      >
                        <button
                          type="button"
                          aria-label={`${photo.originalFileName} 크게 보기`}
                          onClick={() =>
                            setViewer({
                              submissionId: submission.id,
                              photoId: photo.id,
                            })
                          }
                          className="block w-full overflow-hidden text-left"
                        >
                          {/* Signed Supabase URLs are short-lived external URLs, so a plain image keeps this preview path configuration-free. */}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={photo.thumbnailUrl || photo.signedUrl}
                            alt={`${submission.animalName} ${photo.photoIndex + 1}번째 사진`}
                            className="aspect-square w-full object-cover transition hover:scale-[1.02]"
                            loading="lazy"
                            decoding="async"
                          />
                        </button>
                        <div className="space-y-2 p-3">
                          <p className="truncate text-xs font-bold text-[#39566d]">
                            {photo.originalFileName}
                          </p>
                          <p className="text-[11px] text-[#8298aa]">
                            {formatBytes(photo.byteSize)} ·{" "}
                            {photo.watermarkStatus}
                          </p>
                          {photo.watermarkedUrl && (
                            <a
                              href={photo.watermarkedUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="flex min-h-9 items-center justify-center rounded-xl bg-[#eaf3fb] px-3 text-xs font-extrabold text-[#2563eb]"
                            >
                              워터마크본 보기
                            </a>
                          )}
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
                            {photo.selectedForPromotion
                              ? "채택됨"
                              : "채택하기"}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </section>
          ))}
        </section>
      ))}

      {activePhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="사진 크게 보기"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#061421]/85 p-3"
        >
          <div className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-[1.5rem] bg-white shadow-2xl">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#d8e8f4] p-4">
              <div>
                <p className="text-xs font-bold text-[#2563eb]">
                  {activePhoto.submission.shelterName}
                </p>
                <h2 className="mt-1 text-xl font-extrabold tracking-[-0.03em] text-[#18324a]">
                  {activePhoto.submission.animalName} ·{" "}
                  {activePhoto.photo.originalFileName}
                </h2>
                <p className="mt-1 text-xs text-[#647b8f]">
                  {activePhoto.submission.photographerName}
                  {activePhoto.submission.organizationName
                    ? ` / ${activePhoto.submission.organizationName}`
                    : ""}{" "}
                  · {activePhotoIndex + 1} /{" "}
                  {activePhoto.submission.photos.length}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewer(null)}
                className="rounded-full bg-[#eaf3fb] px-4 py-2 text-sm font-extrabold text-[#39566d]"
              >
                닫기
              </button>
            </div>

            <div className="min-h-0 flex-1 bg-[#061421] p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activePhoto.photo.signedUrl}
                alt={`${activePhoto.submission.animalName} ${activePhoto.photo.photoIndex + 1}번째 사진 크게 보기`}
                className="mx-auto max-h-[68vh] w-full object-contain"
              />
            </div>

            <div className="grid gap-2 border-t border-[#d8e8f4] p-3 sm:grid-cols-[1fr_auto_auto_auto_auto] sm:items-center">
              <a
                href={activePhoto.photo.signedUrl}
                download={activePhoto.photo.originalFileName}
                className="flex min-h-11 items-center justify-center rounded-xl border border-[#cbddeb] px-4 text-sm font-extrabold text-[#39566d]"
              >
                원본 다운로드
              </a>
              {activePhoto.photo.watermarkedUrl && (
                <a
                  href={activePhoto.photo.watermarkedUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-11 items-center justify-center rounded-xl bg-[#eaf3fb] px-4 text-sm font-extrabold text-[#2563eb]"
                >
                  워터마크본 보기
                </a>
              )}
              <button
                type="button"
                aria-label="이전 사진"
                disabled={activePhotoIndex <= 0}
                onClick={() => {
                  const previous =
                    activePhoto.submission.photos[activePhotoIndex - 1];
                  if (!previous) return;
                  setViewer({
                    submissionId: activePhoto.submission.id,
                    photoId: previous.id,
                  });
                }}
                className="min-h-11 rounded-xl bg-[#eaf3fb] px-4 text-sm font-extrabold text-[#2563eb] disabled:opacity-40"
              >
                이전
              </button>
              <button
                type="button"
                aria-label="다음 사진"
                disabled={
                  activePhotoIndex >= activePhoto.submission.photos.length - 1
                }
                onClick={() => {
                  const next =
                    activePhoto.submission.photos[activePhotoIndex + 1];
                  if (!next) return;
                  setViewer({
                    submissionId: activePhoto.submission.id,
                    photoId: next.id,
                  });
                }}
                className="min-h-11 rounded-xl bg-[#eaf3fb] px-4 text-sm font-extrabold text-[#2563eb] disabled:opacity-40"
              >
                다음
              </button>
              <button
                type="button"
                disabled={savingPhotoId === activePhoto.photo.id}
                onClick={() =>
                  void togglePhoto(
                    activePhoto.photo.id,
                    !activePhoto.photo.selectedForPromotion,
                  )
                }
                className={`min-h-11 rounded-xl px-4 text-sm font-extrabold transition disabled:opacity-60 ${
                  activePhoto.photo.selectedForPromotion
                    ? "bg-[#eaf3fb] text-[#2563eb]"
                    : "bg-[#2563eb] text-white"
                }`}
              >
                {activePhoto.photo.selectedForPromotion
                  ? "채택 해제"
                  : "채택하기"}
              </button>
              <button
                type="button"
                disabled={
                  savingSubmissionId === activePhoto.submission.id ||
                  activePhoto.submission.reviewStatus === "completed"
                }
                onClick={() =>
                  void setSubmissionReviewStatus(
                    activePhoto.submission.id,
                    "completed",
                  )
                }
                className={`min-h-11 rounded-xl px-4 text-sm font-extrabold transition disabled:opacity-60 ${
                  activePhoto.submission.reviewStatus === "completed"
                    ? "bg-[#dbeafe] text-[#2563eb]"
                    : "bg-[#18324a] text-white"
                }`}
              >
                {activePhoto.submission.reviewStatus === "completed"
                  ? "업로드 처리완료"
                  : "이 업로드 처리완료"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
