import type { Metadata } from 'next';
import './globals.css';
import './components.css';
import { AuthProvider } from '@/context/AuthContext';

export const metadata: Metadata = {
  title: '街道办事处-批量导入后校验商户备案单系统',
  description: '商户备案单批量校验与审批系统',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
