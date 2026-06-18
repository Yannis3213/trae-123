'use client'

import { useEffect, ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { getAuthToken, getCurrentUser } from '../lib/api'

interface ProtectedRouteProps {
  children: ReactNode
  allowedRoles?: string[]
}

export default function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const router = useRouter()

  useEffect(() => {
    const token = getAuthToken()
    const user = getCurrentUser()

    if (!token || !user) {
      router.replace('/login')
      return
    }

    if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
      router.replace('/complaints')
    }
  }, [router, allowedRoles])

  return <>{children}</>
}
