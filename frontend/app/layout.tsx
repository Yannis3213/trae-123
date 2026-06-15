import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: '维修服务平台-批量导入后校验维修报价单系统',
  description: '维修服务平台 - 批量导入后校验维修报价单管理系统',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="zh-CN">
      <body className="antialiased bg-gray-50">{children}</body>
    </html>
  )
}
