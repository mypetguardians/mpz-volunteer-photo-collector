export function ProgressPanel({
  current,
  total,
  phase,
  error,
  onRetry,
}: {
  current: number;
  total: number;
  phase?: "preparing" | "uploading" | "completing";
  error?: string;
  onRetry?: () => void;
}) {
  const percent = total > 0 ? Math.round((current / total) * 100) : 0;
  const photoTotal = Math.ceil(total / 2);
  const photoCurrent =
    photoTotal > 0
      ? Math.min(photoTotal, Math.floor(current / 2) + 1)
      : 0;
  const progressLabel =
    phase === "completing"
      ? `사진 마무리 중 · ${photoTotal}/${photoTotal}장`
      : `사진 준비 중 · ${photoCurrent}/${photoTotal}장`;

  return (
    <div
      className="mt-6 rounded-2xl bg-[#eaf6ff] p-4"
      role={error ? "alert" : "status"}
      aria-live="polite"
    >
      <div className="flex items-center justify-between gap-3 text-sm font-bold">
        <span>{error ? "업로드가 잠시 멈췄습니다" : progressLabel}</span>
        <span>{percent}%</span>
      </div>
      {!error && (
        <div className="mt-3">
          <p className="text-sm font-extrabold text-[#18324a]">
            사진에 출처를 새기고 있어요.
          </p>
          <p className="mt-1 text-sm leading-5 text-[#58758c]">
            업로드가 오래 걸려도 조금만 기다려 주세요.
          </p>
        </div>
      )}
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#c9e6fa]">
        <div
          className="h-full rounded-full bg-[#2563eb] transition-[width]"
          style={{ width: `${percent}%` }}
        />
      </div>
      {error && (
        <>
          <p className="mt-3 text-sm leading-6 text-[#a33d28]">{error}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-2 min-h-11 rounded-xl px-2 font-extrabold text-[#1d4ed8]"
            >
              다시 시도
            </button>
          )}
        </>
      )}
    </div>
  );
}
