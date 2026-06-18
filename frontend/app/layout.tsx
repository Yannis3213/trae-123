import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: '消防救援站-批量导入后校验单位检查单系统',
  description: '消防救援站单位检查单批量导入与校验系统',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-gray-50 antialiased">{children}</body>
    </html>
  )
}
