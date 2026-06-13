import type { PhotoProcessingStage } from "@/lib/photo-upload/client-image";
import type { UploadProgress } from "@/lib/photo-upload/orchestrator";

function processingLabel(stage?: PhotoProcessingStage): string {
  switch (stage) {
    case "decoding":
      return "사진 불러오는 중";
    case "optimizing":
      return "사진 최적화 중";
    case "watermarking":
      return "사진에 출처를 새기는 중";
    default:
      return "사진 준비 중";
  }
}

function phaseCopy(phase: UploadProgress["phase"]): string {
  switch (phase) {
    case "processing":
      return "사진을 앱과 PC에서 보기 좋은 크기로 준비하고 있어요.";
    case "transferring":
      return "사진을 안전하게 전송하고 있어요. 화면을 닫지 말아 주세요.";
    case "saving":
      return "전송이 끝났어요. Google Drive에 저장하고 있어요.";
    case "completing":
      return "사진 확인과 업로드 기록을 마무리하고 있어요.";
  }
}

function phaseLabel(
  phase: UploadProgress["phase"],
  stage?: PhotoProcessingStage,
): string {
  switch (phase) {
    case "processing":
      return processingLabel(stage);
    case "transferring":
      return "파일 전송 중";
    case "saving":
      return "Google Drive 저장 중";
    case "completing":
      return "업로드 기록 저장 중";
  }
}

export function ProgressPanel({
  percent,
  photoCurrent,
  photoTotal,
  phase,
  stage,
  error,
  onRetry,
}: {
  percent: number;
  photoCurrent: number;
  photoTotal: number;
  phase: UploadProgress["phase"];
  stage?: PhotoProcessingStage;
  error?: string;
  onRetry?: () => void;
}) {
  const boundedPercent = Math.max(0, Math.min(100, percent));
  const progressLabel = `${phaseLabel(phase, stage)} · ${photoCurrent}/${photoTotal}장`;

  return (
    <div
      className="mt-6 rounded-2xl bg-[#eaf6ff] p-4"
      role={error ? "alert" : "status"}
      aria-live="polite"
    >
      <div className="flex items-center justify-between gap-3 text-sm font-bold">
        <span>{error ? "업로드가 잠시 멈췄습니다" : progressLabel}</span>
        <span>{boundedPercent}%</span>
      </div>
      {!error && (
        <p className="mt-2 text-sm leading-5 text-[#58758c]">
          {phaseCopy(phase)}
        </p>
      )}
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#c9e6fa]">
        <div
          className="h-full rounded-full bg-[#2563eb] transition-[width] duration-300"
          style={{ width: `${boundedPercent}%` }}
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
