import type { ReactNode } from 'react'
import type { Role } from '@/types'
import { useAuthStore } from '@/store/auth'

interface RoleGuardProps {
  allowedRoles: Role[]
  children: ReactNode
}

export default function RoleGuard({ allowedRoles, children }: RoleGuardProps) {
  const hasRole = useAuthStore((s) => s.hasRole)
  if (!hasRole(allowedRoles)) return null
  return <>{children}</>
}
