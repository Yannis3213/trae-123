'use client';

import { useState } from 'react';
import { ChevronDown, Shield } from 'lucide-react';
import { useRole } from '@/lib/role-context';
import { roleToText } from '@/lib/utils';
import type { RoleEnum } from '@/lib/types';

const roles: RoleEnum[] = ['budget_adjuster', 'dept_confirmer', 'registrar', 'admin'];

export default function RoleSwitcher() {
  const { currentRole, setCurrentRole } = useRole();
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 px-4 py-2 bg-primary-50 border border-primary-200 rounded-lg hover:bg-primary-100 transition-colors"
      >
        <Shield className="h-4 w-4 text-primary-600" />
        <span className="text-sm font-medium text-primary-700">{roleToText(currentRole)}</span>
        <ChevronDown className="h-4 w-4 text-primary-600" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full mt-2 w-44 bg-white rounded-lg shadow-lg border border-gray-100 py-1 z-20">
            {roles.map((r) => (
              <button
                key={r}
                onClick={() => {
                  setCurrentRole(r);
                  setOpen(false);
                }}
                className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                  currentRole === r
                    ? 'bg-primary-50 text-primary-700 font-medium'
                    : 'text-gray-700 hover:bg-gray-50'
                }`}
              >
                {roleToText(r)}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
