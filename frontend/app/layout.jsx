import './globals.css';

export const metadata = {
  title: '图书馆-历史记录追溯借阅记录系统',
  description: '图书馆借阅记录登记、核验、复核归档与历史追溯',
};

export default function RootLayout({ children }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
