export function ConsentFields({ disabled = false }: { disabled?: boolean }) {
  const rows = [
    ["directPhotoConsent", "본인이 직접 촬영한 사진입니다."],
    [
      "promotionConsent",
      "MPZ의 입양 홍보 및 콘텐츠 활용에 동의합니다.",
    ],
  ] as const;

  return (
    <fieldset className="mt-5 space-y-0">
      <legend className="sr-only">사진 활용 동의</legend>
      {rows.map(([name, label]) => (
        <label
          key={name}
          className="flex min-h-10 cursor-pointer items-start gap-3 rounded-xl px-1 py-0.5 text-sm leading-6 text-[#29465d]"
        >
          <input
            className="mt-0.5 size-5 shrink-0 accent-[#2563eb]"
            type="checkbox"
            name={name}
            required
            disabled={disabled}
          />
          <span>{label}</span>
        </label>
      ))}
    </fieldset>
  );
}
