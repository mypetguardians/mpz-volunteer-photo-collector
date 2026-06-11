import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MPZ 봉사 사진 보내기",
  description: "유기동물 입양 홍보를 위한 봉사 사진 업로드",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
