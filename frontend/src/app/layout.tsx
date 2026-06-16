import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "政务服务大厅 - 月底集中处理预约办理单系统",
  description: "政务服务大厅月底集中处理预约办理单系统",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
