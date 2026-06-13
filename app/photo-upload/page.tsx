import { UploadForm } from "./upload-form";

export default function PhotoUploadPage() {
  return (
    <main className="min-h-screen overflow-hidden px-4 py-7 sm:py-12">
      <div className="pointer-events-none fixed -left-20 -top-24 size-64 rounded-full bg-[#cfeaff]/70 blur-3xl" />
      <div className="pointer-events-none fixed -bottom-28 -right-20 size-72 rounded-full bg-[#bfdbfe]/55 blur-3xl" />
      <div className="relative mx-auto max-w-xl">
        <UploadForm />
      </div>
    </main>
  );
}
