"use client"

import clsx from 'clsx'
import type { DataCategory } from '@/types'
import { categoryLabel } from '@/types'

interface CategoryBadgeProps {
  category: DataCategory
}

export default function CategoryBadge({ category }: CategoryBadgeProps) {
  const baseClasses = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium'
  
  const colorClasses: Record<DataCategory, string> = {
    smooth: 'bg-green-100 text-green-800',
    missing_material: 'bg-yellow-100 text-yellow-800',
    timeout: 'bg-orange-100 text-orange-800',
    return_correction: 'bg-purple-100 text-purple-800',
    status_conflict: 'bg-red-100 text-red-800',
  }

  return (
    <span className={clsx(baseClasses, colorClasses[category])}>
      {categoryLabel(category)}
    </span>
  )
}
