import type { Metadata } from "next";
import "katex/dist/katex.min.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "STEM Mistake Notebook · 個人理科錯題與學習平臺",
  description:
    "極簡黑白灰風格的個人物理、化學、數學錯題本，支援四層語義分離、圖表筆跡擦除與本地 MPS 教材檢索。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant">
      <body className="min-h-screen bg-white text-zinc-900">{children}</body>
    </html>
  );
}
