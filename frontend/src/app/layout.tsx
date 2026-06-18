import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: '仓储配送中心 - 批量导入后校验退货入库单系统',
  description: '退货入库单责任链审批系统',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen">
        {children}
      </body>
    </html>
  )
}
