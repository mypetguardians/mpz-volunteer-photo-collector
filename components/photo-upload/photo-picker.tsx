const ACCEPT =
  "image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif";

export function PhotoPicker({
  files,
  disabled,
  onChange,
  onRemove,
}: {
  files: File[];
  disabled: boolean;
  onChange: (files: File[]) => void;
  onRemove: (index: number) => void;
}) {
  return (
    <section aria-labelledby="photo-picker-title">
      <label className="grid min-h-44 cursor-pointer place-items-center rounded-3xl border-2 border-dashed border-[#efa993] bg-[#fff3ed] p-6 text-center transition hover:bg-[#ffede5] focus-within:ring-2 focus-within:ring-[#e86f51] focus-within:ring-offset-2">
        <input
          aria-label="사진 선택"
          className="sr-only"
          type="file"
          accept={ACCEPT}
          multiple
          disabled={disabled}
          onChange={(event) => {
            const selected = Array.from(event.currentTarget.files ?? []);
            if (selected.length > 0) onChange(selected);
            event.currentTarget.value = "";
          }}
        />
        <span>
          <span
            aria-hidden="true"
            className="mx-auto grid size-12 place-items-center rounded-full bg-white text-3xl font-light text-[#d65c40] shadow-sm"
          >
            +
          </span>
          <strong
            id="photo-picker-title"
            className="mt-3 block text-base font-extrabold"
          >
            사진 추가하기
          </strong>
          <small className="mt-1 block text-xs text-[#8e776d]">
            JPG, PNG, WebP, HEIC · 최대 10장
          </small>
        </span>
      </label>

      {files.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-sm font-bold text-[#5e5048]">
            선택한 사진 {files.length}장
          </p>
          <ul className="space-y-2">
            {files.map((file, index) => (
              <li
                key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
                className="flex min-h-12 items-center justify-between rounded-xl border border-[#eee4dc] bg-white px-4 py-2.5 text-sm"
              >
                <span className="min-w-0 truncate">
                  {file.name}{" "}
                  <span className="text-[#998b82]">
                    · {(file.size / 1024 / 1024).toFixed(1)}MB
                  </span>
                </span>
                <button
                  type="button"
                  aria-label={`${file.name} 삭제`}
                  disabled={disabled}
                  onClick={() => onRemove(index)}
                  className="ml-3 min-h-11 shrink-0 px-2 font-bold text-[#c45238] disabled:opacity-50"
                >
                  삭제
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
