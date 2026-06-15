'use client'

import { useState, useRef, useEffect } from 'react'
import { ChevronDown, UserCog, Loader2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useAuthStore, DEMO_ACCOUNTS, ROLE_LABELS, getRoleLabel } from '@/lib/auth'

export default function RoleSwitcher() {
  const [open, setOpen] = useState(false)
  const [switching, setSwitching] = useState<string | null>(null)
  const { user, switchAccount } = useAuthStore()
  const router = useRouter()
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

  const handleSwitch = async (username: string, password: string, role: string) => {
    setSwitching(role)
    try {
      await switchAccount(username, password)
      setOpen(false)
      router.refresh()
    } catch (e: any) {
      alert(e?.response?.data?.message || '切换账号失败')
    } finally {
      setSwitching(null)
    }
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 px-3 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 transition-colors text-sm"
      >
        <UserCog className="w-4 h-4 text-gray-600" />
        <span className="font-medium text-gray-700">{user ? getRoleLabel(user.role) : '选择角色'}</span>
        <ChevronDown className={`w-4 h-4 text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-50">
          <div className="px-4 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wider border-b border-gray-100">
            切换账号
          </div>
          {DEMO_ACCOUNTS.map((account) => {
            const isCurrent = user?.username === account.username
            return (
              <button
                key={account.username}
                onClick={() => {
                  if (!isCurrent && !switching) {
                    handleSwitch(account.username, account.password, account.role)
                  }
                }}
                disabled={!!switching}
                className={`w-full text-left px-4 py-2 text-sm transition-colors flex items-center justify-between ${
                  isCurrent
                    ? 'bg-blue-50 text-blue-700 font-medium'
                    : 'text-gray-700 hover:bg-gray-50'
                }`}
              >
                <div>
                  <div>{ROLE_LABELS[account.role]}</div>
                  <div className="text-xs text-gray-400">{account.username}</div>
                </div>
                {switching === account.role && <Loader2 className="w-4 h-4 animate-spin text-blue-600" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
