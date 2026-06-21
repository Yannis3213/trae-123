'use client';

import { useState } from 'react';
import { Search, X, ChevronDown, SlidersHorizontal } from 'lucide-react';
import type { WarningStatus, StatusEnum } from '@/lib/types';
import { statusToText, warningToText, cn } from '@/lib/utils';

export interface FilterState {
  statuses: StatusEnum[];
  department: string;
  keyword: string;
  warning?: WarningStatus;
}

interface FilterBarProps {
  departments?: string[];
  value: FilterState;
  onChange: (v: FilterState) => void;
  onSearch?: () => void;
}

const allStatuses: StatusEnum[] = [
  'draft',
  'submitted_pending_adjust',
  'adjusted_pending_dept',
  'dept_confirmed_pending_register',
  'registered',
  'approved',
  'rejected',
  'overdue',
];

const warnings: WarningStatus[] = ['normal', 'expiring_soon', 'overdue'];

const defaultDepts = [
  '科研处',
  '实验中心',
  '教务处',
  '图书馆',
  '信息中心',
  '学工部',
  '校医院',
  '体育部',
  '人事处',
  '国际处',
  '后勤处',
];

export default function FilterBar({
  departments = defaultDepts,
  value,
  onChange,
  onSearch,
}: FilterBarProps) {
  const [statusOpen, setStatusOpen] = useState(false);
  const [deptOpen, setDeptOpen] = useState(false);
  const [warnOpen, setWarnOpen] = useState(false);

  const toggleStatus = (s: StatusEnum) => {
    const next = value.statuses.includes(s)
      ? value.statuses.filter((x) => x !== s)
      : [...value.statuses, s];
    onChange({ ...value, statuses: next });
  };

  const hasActiveFilter =
    value.statuses.length > 0 ||
    value.department ||
    value.warning ||
    value.keyword;

  const clearAll = () => {
    onChange({ statuses: [], department: '', keyword: '', warning: undefined });
  };

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-sm text-gray-500 font-medium">
          <SlidersHorizontal className="h-4 w-4" />
          筛选条件
        </div>

        <div className="relative">
          <button
            onClick={() => {
              setStatusOpen(!statusOpen);
              setDeptOpen(false);
              setWarnOpen(false);
            }}
            className={cn(
              'flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium border transition-colors',
              value.statuses.length > 0
                ? 'bg-primary-50 text-primary-700 border-primary-200'
                : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
            )}
          >
            状态
            {value.statuses.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-primary-600 text-white text-xs">
                {value.statuses.length}
              </span>
            )}
            <ChevronDown className="h-4 w-4" />
          </button>
          {statusOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setStatusOpen(false)} />
              <div className="absolute left-0 top-full mt-2 w-56 bg-white rounded-lg shadow-lg border border-gray-100 py-2 z-20 max-h-72 overflow-auto">
                {allStatuses.map((s) => (
                  <label
                    key={s}
                    className="flex items-center gap-2 px-4 py-2 hover:bg-gray-50 cursor-pointer text-sm"
                  >
                    <input
                      type="checkbox"
                      className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      checked={value.statuses.includes(s)}
                      onChange={() => toggleStatus(s)}
                    />
                    <span className="text-gray-700">{statusToText(s)}</span>
                  </label>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="relative">
          <button
            onClick={() => {
              setDeptOpen(!deptOpen);
              setStatusOpen(false);
              setWarnOpen(false);
            }}
            className={cn(
              'flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium border transition-colors',
              value.department
                ? 'bg-primary-50 text-primary-700 border-primary-200'
                : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
            )}
          >
            部门
            {value.department && (
              <span className="text-xs text-primary-700/80">{value.department}</span>
            )}
            <ChevronDown className="h-4 w-4" />
          </button>
          {deptOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setDeptOpen(false)} />
              <div className="absolute left-0 top-full mt-2 w-48 bg-white rounded-lg shadow-lg border border-gray-100 py-1 z-20 max-h-72 overflow-auto">
                <button
                  onClick={() => {
                    onChange({ ...value, department: '' });
                    setDeptOpen(false);
                  }}
                  className={cn(
                    'w-full text-left px-4 py-2 text-sm hover:bg-gray-50',
                    !value.department && 'bg-primary-50 text-primary-700 font-medium'
                  )}
                >
                  全部
                </button>
                {departments.map((d) => (
                  <button
                    key={d}
                    onClick={() => {
                      onChange({ ...value, department: d });
                      setDeptOpen(false);
                    }}
                    className={cn(
                      'w-full text-left px-4 py-2 text-sm hover:bg-gray-50',
                      value.department === d && 'bg-primary-50 text-primary-700 font-medium'
                    )}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="relative">
          <button
            onClick={() => {
              setWarnOpen(!warnOpen);
              setStatusOpen(false);
              setDeptOpen(false);
            }}
            className={cn(
              'flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium border transition-colors',
              value.warning
                ? 'bg-orange-50 text-orange-700 border-orange-200'
                : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
            )}
          >
            到期预警
            {value.warning && (
              <span className="text-xs text-orange-700/80">{warningToText(value.warning)}</span>
            )}
            <ChevronDown className="h-4 w-4" />
          </button>
          {warnOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setWarnOpen(false)} />
              <div className="absolute left-0 top-full mt-2 w-40 bg-white rounded-lg shadow-lg border border-gray-100 py-1 z-20">
                <button
                  onClick={() => {
                    onChange({ ...value, warning: undefined });
                    setWarnOpen(false);
                  }}
                  className={cn(
                    'w-full text-left px-4 py-2 text-sm hover:bg-gray-50',
                    !value.warning && 'bg-primary-50 text-primary-700 font-medium'
                  )}
                >
                  全部
                </button>
                {warnings.map((w) => (
                  <button
                    key={w}
                    onClick={() => {
                      onChange({ ...value, warning: w });
                      setWarnOpen(false);
                    }}
                    className={cn(
                      'w-full text-left px-4 py-2 text-sm hover:bg-gray-50',
                      value.warning === w && 'bg-primary-50 text-primary-700 font-medium'
                    )}
                  >
                    {warningToText(w)}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="flex-1 min-w-[200px] max-w-sm">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              value={value.keyword}
              onChange={(e) => onChange({ ...value, keyword: e.target.value })}
              onKeyDown={(e) => e.key === 'Enter' && onSearch && onSearch()}
              placeholder="搜索单据号/标题..."
              className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
            />
          </div>
        </div>

        <button
          onClick={() => onSearch && onSearch()}
          className="px-5 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 transition-colors"
        >
          查询
        </button>

        {hasActiveFilter && (
          <button
            onClick={clearAll}
            className="inline-flex items-center gap-1 px-3 py-2 text-sm text-gray-500 hover:text-gray-700 hover:bg-gray-50 rounded-lg transition-colors"
          >
            <X className="h-4 w-4" />
            清除
          </button>
        )}
      </div>

      {hasActiveFilter && (
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-50">
          <span className="text-xs text-gray-400">已选：</span>
          {value.statuses.map((s) => (
            <span
              key={s}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-xs bg-primary-50 text-primary-700 rounded-full border border-primary-100"
            >
              {statusToText(s)}
              <button onClick={() => toggleStatus(s)} className="hover:text-primary-900">
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          {value.department && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs bg-primary-50 text-primary-700 rounded-full border border-primary-100">
              {value.department}
              <button
                onClick={() => onChange({ ...value, department: '' })}
                className="hover:text-primary-900"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          {value.warning && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs bg-orange-50 text-orange-700 rounded-full border border-orange-100">
              {warningToText(value.warning)}
              <button
                onClick={() => onChange({ ...value, warning: undefined })}
                className="hover:text-orange-900"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
