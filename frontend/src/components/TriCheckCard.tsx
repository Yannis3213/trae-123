'use client';

import { CheckCircle, XCircle } from 'lucide-react';
import type { CheckField } from '@/lib/types';

interface TriCheckCardProps {
  title: string;
  complete: boolean;
  fields: CheckField[];
  editable?: boolean;
  onEdit?: () => void;
}

export default function TriCheckCard({ title, complete, fields, editable, onEdit }: TriCheckCardProps) {
  return (
    <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold text-gray-800">{title}</h3>
        <span
          className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full ${
            complete
              ? 'bg-green-100 text-green-700'
              : 'bg-red-100 text-red-600'
          }`}
        >
          {complete ? <CheckCircle size={12} /> : <XCircle size={12} />}
          {complete ? '已完成' : '未完成'}
        </span>
      </div>
      <div className="space-y-2">
        {fields.map((field) => (
          <div key={field.name} className="flex items-center justify-between text-sm">
            <span className="text-gray-600">{field.label}</span>
            {field.filled ? (
              <CheckCircle size={16} className="text-green-500" />
            ) : (
              <XCircle size={16} className="text-red-400" />
            )}
          </div>
        ))}
      </div>
      {editable && onEdit && (
        <button
          onClick={onEdit}
          className="mt-3 w-full text-center text-sm text-[#1652f0] hover:underline"
        >
          编辑
        </button>
      )}
    </div>
  );
}
