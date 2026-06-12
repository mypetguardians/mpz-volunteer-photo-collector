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
  const phaseLabel =
    phase === "preparing"
      ? "사진을 준비하고 있어요"
      : phase === "completing"
        ? "마지막으로 기록하고 있어요"
        : "사진을 안전하게 보내고 있어요";

  return (
    <div
      className="mt-6 rounded-2xl bg-[#fff2eb] p-4"
      role={error ? "alert" : "status"}
      aria-live="polite"
    >
      <div className="flex items-center justify-between gap-3 text-sm font-bold">
        <span>{error ? "업로드가 잠시 멈췄습니다" : phaseLabel}</span>
        <span>{percent}%</span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#f2d5ca]">
        <div
          className="h-full rounded-full bg-[#e86f51] transition-[width]"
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
              className="mt-2 min-h-11 rounded-xl px-2 font-extrabold text-[#b9472f]"
            >
              다시 시도
            </button>
          )}
        </>
      )}
    </div>
  );
}
