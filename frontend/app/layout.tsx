import './globals.css';
import type { Metadata } from 'next';
import { UserProvider } from './UserContext';
import NavBar from './NavBar';

export const metadata: Metadata = {
  title: '便利店连锁-月底集中处理排班记录系统',
  description: '班次排班、考勤确认、排班记录登记管理系统',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body>
        <UserProvider>
          <NavBar />
          <main className="container">
            {children}
          </main>
        </UserProvider>
      </body>
    </html>
  );
}
