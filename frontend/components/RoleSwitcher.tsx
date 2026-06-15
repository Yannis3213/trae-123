'use client'

import { useState, useRef, useEffect } from 'react'
import { ChevronDown, UserCog } from 'lucide-react'
import { useAuthStore, ROLE_LABELS, getRoleLabel } from '@/lib/auth'
import type { UserRole } from '@/types'

const ALL_ROLES: UserRole[] = ['registrar', 'auditor', 'reviewer', 'cs', 'dispatcher', 'manager']

export default function RoleSwitcher() {
  const [open, setOpen] = useState(false)
  const { role, switchRole } = useAuthStore()
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 px-3 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 transition-colors text-sm"
      >
        <UserCog className="w-4 h-4 text-gray-600" />
        <span className="font-medium text-gray-700">{role ? getRoleLabel(role) : '选择角色'}</span>
        <ChevronDown className={`w-4 h-4 text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-50">
          {ALL_ROLES.map((r) => (
            <button
              key={r}
              onClick={() => {
                switchRole(r)
                setOpen(false)
              }}
              className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-50 transition-colors ${
                role === r ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-700'
              }`}
            >
              {ROLE_LABELS[r]}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
