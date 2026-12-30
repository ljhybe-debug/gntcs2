import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "가족력 가계도 문진",
  description: "질문에 답하면 가족력 가계도가 자동으로 그려집니다."
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <body className="antialiased">{children}</body>
    </html>
  );
}
