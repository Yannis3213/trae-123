'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/lib/auth'

export default function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const { loadAuth, isAuthenticated } = useAuthStore()

  useEffect(() => {
    loadAuth()
    if (!isAuthenticated()) {
      router.replace('/login')
    }
  }, [loadAuth, isAuthenticated, router])

  const { token } = useAuthStore()

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  return <>{children}</>
}
