import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "餐饮客诉系统",
  description: "餐饮客诉单管理系统",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
