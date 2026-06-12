export function SuccessPanel() {
  return (
    <section className="rounded-[2rem] bg-[#fffdf9] p-8 text-center shadow-[0_18px_50px_rgba(88,62,45,0.1)] sm:p-12">
      <div
        aria-hidden="true"
        className="mx-auto mb-6 grid size-16 place-items-center rounded-full bg-[#fff0e9] text-3xl font-bold text-[#e86f51]"
      >
        ✓
      </div>
      <h1 className="text-2xl font-extrabold tracking-[-0.035em]">
        사진 업로드가 완료되었습니다.
      </h1>
      <p className="mt-6 leading-8 text-[#756a62]">
        보내주신 사진은
        <br />
        유기동물 입양 홍보에 활용될 수 있습니다.
      </p>
      <p className="mt-6 font-bold">감사합니다.</p>
    </section>
  );
}
