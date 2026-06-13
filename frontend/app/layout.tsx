import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '职业技能学校 - 设备借用单处理工作台',
  description:
    '实训设备驱动的月底集中处理设备借用单系统 - 招生顾问发起、教务主管处理、校务负责人确认',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
