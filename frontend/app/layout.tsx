import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '../lib/auth';
import { OrderRefreshProvider } from '../lib/orderRefresh';

export const metadata: Metadata = {
  title: '酒店集团-历史记录追溯住客订单系统',
  description: '酒店集团住客订单历史追溯管理系统',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <AuthProvider>
          <OrderRefreshProvider>{children}</OrderRefreshProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
