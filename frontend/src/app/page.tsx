'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { getAuthToken } from '@/lib/api'

export default function HomePage() {
  const router = useRouter()

  useEffect(() => {
    if (getAuthToken()) {
      router.push('/complaints')
    } else {
      router.push('/login')
    }
  }, [router])

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-gray-500">加载中...</div>
    </div>
  )
}
