import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MPZ | 내가 찍은 사진으로 입양 홍보하기",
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
