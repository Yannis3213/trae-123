'use client';

import type { ComplaintStatus } from '@/lib/types';
import { Check } from 'lucide-react';

const steps: { key: ComplaintStatus; label: string }[] = [
  { key: 'draft', label: '草稿' },
  { key: 'submitted', label: '已提交' },
  { key: 'under_review', label: '审核中' },
  { key: 'reviewed', label: '已审核' },
  { key: 'under_archive', label: '归档中' },
  { key: 'archived', label: '已归档' },
];

const statusOrder: ComplaintStatus[] = ['draft', 'submitted', 'under_review', 'reviewed', 'under_archive', 'archived'];

interface StepBarProps {
  status: ComplaintStatus;
}

export default function StepBar({ status }: StepBarProps) {
  const currentIndex = status === 'returned'
    ? 1
    : statusOrder.indexOf(status);

  return (
    <div className="flex items-center w-full">
      {steps.map((step, index) => {
        const isCompleted = index < currentIndex;
        const isCurrent = index === currentIndex;
        const isReturned = status === 'returned' && step.key === 'submitted';

        return (
          <div key={step.key} className="flex items-center flex-1 last:flex-none">
            <div className="flex flex-col items-center">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium border-2 ${
                  isCompleted
                    ? 'bg-[#1652f0] border-[#1652f0] text-white'
                    : isCurrent
                    ? isReturned
                      ? 'bg-red-500 border-red-500 text-white'
                      : 'bg-white border-[#1652f0] text-[#1652f0]'
                    : 'bg-white border-gray-300 text-gray-400'
                }`}
              >
                {isCompleted ? <Check size={16} /> : index + 1}
              </div>
              <span
                className={`mt-1 text-xs ${
                  isCompleted || isCurrent ? 'text-gray-700 font-medium' : 'text-gray-400'
                }`}
              >
                {step.label}
              </span>
              {isReturned && isCurrent && (
                <span className="text-xs text-red-500 font-medium">已退回</span>
              )}
            </div>
            {index < steps.length - 1 && (
              <div
                className={`flex-1 h-0.5 mx-2 ${
                  index < currentIndex ? 'bg-[#1652f0]' : 'bg-gray-300'
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
