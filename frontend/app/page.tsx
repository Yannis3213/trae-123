'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/lib/auth'
import { Loader2 } from 'lucide-react'

export default function Home() {
  const router = useRouter()
  const { loadAuth, isAuthenticated, token } = useAuthStore()

  useEffect(() => {
    loadAuth()
    const target = isAuthenticated() ? '/dashboard' : '/login'
    router.replace(target)
  }, [router, loadAuth, isAuthenticated])

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto mb-2" />
        <p className="text-gray-500">正在跳转...</p>
      </div>
    </div>
  )
}
