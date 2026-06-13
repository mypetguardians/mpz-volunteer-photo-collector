import { FormEvent } from "react";

export function PhotoPicker({
  files,
  error,
  notice,
  disabled,
  onChange,
  onRemove,
}: {
  files: File[];
  error?: string;
  notice?: string;
  disabled: boolean;
  onChange: (files: File[]) => void;
  onRemove: (index: number) => void;
}) {
  function handleSelection(event: FormEvent<HTMLInputElement>) {
    const selectedFiles = Array.from(event.currentTarget.files ?? []);
    if (selectedFiles.length === 0) return;

    onChange(selectedFiles);
    event.currentTarget.value = "";
  }

  return (
    <section aria-label="사진 업로드">
      <div className="rounded-2xl border-2 border-dashed border-[#7cc4f5] bg-[#eaf6ff] p-4">
        <p
          className="mb-2 rounded-lg bg-white px-3 py-2 text-center text-sm font-extrabold text-[#1d5f91]"
          aria-live="polite"
        >
          {files.length > 0
            ? `사진 ${files.length}장 선택됨`
            : "사진을 선택해 주세요"}
        </p>
        <input
          aria-label={files.length > 0 ? "사진 더 선택" : "사진 선택"}
          className="block w-full cursor-pointer rounded-xl border border-[#b9d9ef] bg-white p-2 text-left text-[0] text-transparent file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-[#2563eb] file:px-4 file:py-3 file:text-sm file:font-bold file:text-white disabled:cursor-wait disabled:opacity-60"
          type="file"
          accept="image/*"
          multiple
          disabled={disabled || files.length >= 10}
          onInput={handleSelection}
          onChange={handleSelection}
        />
        <p className="mt-2 text-center text-xs text-[#607d94]">
          JPG, PNG, WebP, HEIC · 최대 10장
        </p>
      </div>

      {error && (
        <p
          className="mt-2 rounded-lg bg-[#fff1f0] px-3 py-2 text-sm leading-5 text-[#a33d28]"
          role="alert"
        >
          {error}
        </p>
      )}

      {files.length > 0 && (
        <div className="mt-3">
          <p className="mb-1.5 text-sm font-bold text-[#29465d]">
            선택한 사진 {files.length}장
          </p>
          {notice && (
            <p
              className="mb-2 rounded-lg bg-[#eaf6ff] px-3 py-2 text-sm leading-5 text-[#1d5f91]"
              role="status"
              aria-live="polite"
            >
              안내: {notice}
            </p>
          )}
          <ul className="space-y-1">
            {files.map((file, index) => (
              <li
                key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
                className="flex min-h-9 items-center justify-between rounded-lg border border-[#d6e6f2] bg-white px-3 py-1 text-sm"
              >
                <span className="min-w-0 truncate">{file.name}</span>
                <button
                  type="button"
                  aria-label={`${file.name} 삭제`}
                  disabled={disabled}
                  onClick={() => onRemove(index)}
                  className="ml-2 grid size-7 shrink-0 place-items-center rounded-full text-lg leading-none text-[#58758c] transition hover:bg-[#eaf4fb] hover:text-[#2563eb] disabled:opacity-50"
                >
                  <span aria-hidden="true">×</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
