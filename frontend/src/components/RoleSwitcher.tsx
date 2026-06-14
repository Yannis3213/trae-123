import { useAppStore } from '@/store/useAppStore'
import type { RoleType } from '@/types'
import { User, ChevronDown } from 'lucide-react'
import { useState, useRef, useEffect } from 'react'

const roleConfig: Record<RoleType, { label: string; color: string }> = {
  inspector: { label: '巡检员', color: 'bg-blue-500' },
  engineer: { label: '工程师', color: 'bg-amber-500' },
  manager: { label: '负责人', color: 'bg-emerald-500' },
}

export function RoleSwitcher() {
  const { currentRole, currentUserName, setRole } = useAppStore()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  const cfg = roleConfig[currentRole]

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 transition text-sm"
      >
        <span className={`w-2 h-2 rounded-full ${cfg.color}`} />
        <span className="font-medium text-slate-700">{cfg.label}</span>
        <span className="text-slate-400">|</span>
        <User size={14} className="text-slate-400" />
        <span className="text-slate-600">{currentUserName}</span>
        <ChevronDown size={14} className="text-slate-400" />
      </button>
      {open && (
        <div className="absolute top-full mt-1 right-0 bg-white border border-slate-200 rounded-lg shadow-lg z-50 min-w-[160px]">
          {(Object.keys(roleConfig) as RoleType[]).map((role) => (
            <button
              key={role}
              onClick={() => {
                setRole(role)
                setOpen(false)
              }}
              className={`w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-slate-50 transition ${
                role === currentRole ? 'bg-slate-100 font-medium' : ''
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${roleConfig[role].color}`} />
              <span>{roleConfig[role].label}</span>
              <span className="text-slate-400 ml-auto text-xs">
                {role === 'inspector' ? '张巡检' : role === 'engineer' ? '李工程师' : '王负责人'}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
