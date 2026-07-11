import { PhotoAdminClient } from "./photo-admin-client";

export default function AdminPhotosPage() {
  return (
    <main className="min-h-screen bg-[#eef7ff] px-4 py-6 text-[#18324a] sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 rounded-[1.75rem] bg-white p-5 shadow-[0_18px_50px_rgba(37,99,235,0.1)] sm:p-7">
          <p className="text-sm font-extrabold text-[#2563eb]">
            MPZ 관리자
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-[-0.04em] sm:text-3xl">
            봉사자 사진 확인
          </h1>
          <p className="mt-2 text-sm leading-6 text-[#647b8f]">
            업로드된 원본 사진을 확인하고, 입양 홍보에 사용할 사진을
            선택해 주세요.
          </p>
        </header>

        <PhotoAdminClient />
      </div>
    </main>
  );
}
