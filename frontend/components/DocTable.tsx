'use client';

import Link from 'next/link';
import { Eye } from 'lucide-react';
import type { BudgetAdjustment, WarningStatus } from '@/lib/types';
import StatusBadge from './StatusBadge';
import WarningBadge from './WarningBadge';
import {
  formatMoney,
  formatDateShort,
  currentNodeText,
} from '@/lib/utils';
import { cn } from '@/lib/utils';

interface DocTableProps {
  items: BudgetAdjustment[];
  selectable?: boolean;
  selectedIds?: string[];
  onSelectChange?: (ids: string[]) => void;
  loading?: boolean;
}

export default function DocTable({
  items,
  selectable = false,
  selectedIds = [],
  onSelectChange,
  loading = false,
}: DocTableProps) {
  const toggleAll = (checked: boolean) => {
    if (!onSelectChange) return;
    onSelectChange(checked ? items.map((i) => i.id) : []);
  };

  const toggleOne = (id: string, checked: boolean) => {
    if (!onSelectChange) return;
    if (checked) onSelectChange([...selectedIds, id]);
    else onSelectChange(selectedIds.filter((x) => x !== id));
  };

  const allChecked = items.length > 0 && selectedIds.length === items.length;
  const someChecked = selectedIds.length > 0 && selectedIds.length < items.length;

  return (
    <div className="overflow-x-auto bg-white rounded-xl border border-gray-100 shadow-sm">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-gray-50 border-b border-gray-100 text-gray-600">
            {selectable && (
              <th className="w-12 px-4 py-3 text-left">
                <input
                  type="checkbox"
                  className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                  checked={allChecked}
                  ref={(el) => {
                    if (el) el.indeterminate = someChecked;
                  }}
                  onChange={(e) => toggleAll(e.target.checked)}
                />
              </th>
            )}
            <th className="px-4 py-3 text-left font-medium">单据号</th>
            <th className="px-4 py-3 text-left font-medium">标题</th>
            <th className="px-4 py-3 text-left font-medium">部门</th>
            <th className="px-4 py-3 text-right font-medium">原预算</th>
            <th className="px-4 py-3 text-right font-medium">调整额</th>
            <th className="px-4 py-3 text-center font-medium">状态</th>
            <th className="px-4 py-3 text-center font-medium">到期预警</th>
            <th className="px-4 py-3 text-center font-medium">当前节点</th>
            <th className="px-4 py-3 text-left font-medium">创建时间</th>
            <th className="px-4 py-3 text-center font-medium w-24">操作</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {loading && items.length === 0 && (
            <tr>
              <td
                colSpan={selectable ? 11 : 10}
                className="px-4 py-12 text-center text-gray-400"
              >
                加载中...
              </td>
            </tr>
          )}
          {!loading && items.length === 0 && (
            <tr>
              <td
                colSpan={selectable ? 11 : 10}
                className="px-4 py-12 text-center text-gray-400"
              >
                暂无数据
              </td>
            </tr>
          )}
          {items.map((item) => {
            const warning: WarningStatus = item.warning_status || 'normal';
            return (
              <tr
                key={item.id}
                className={cn(
                  'hover:bg-gray-50 transition-colors',
                  selectedIds.includes(item.id) && 'bg-primary-50/40'
                )}
              >
                {selectable && (
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      checked={selectedIds.includes(item.id)}
                      onChange={(e) => toggleOne(item.id, e.target.checked)}
                    />
                  </td>
                )}
                <td className="px-4 py-3 font-mono text-xs text-primary-600">
                  {item.doc_no}
                </td>
                <td className="px-4 py-3 font-medium text-gray-900 max-w-[220px] truncate">
                  {item.title}
                </td>
                <td className="px-4 py-3 text-gray-600">{item.department}</td>
                <td className="px-4 py-3 text-right text-gray-600 tabular-nums">
                  {formatMoney(item.original_budget)}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  <span
                    className={cn(
                      'font-medium',
                      item.adjusted_amount >= 0 ? 'text-green-600' : 'text-red-600'
                    )}
                  >
                    {item.adjusted_amount >= 0 ? '+' : ''}
                    {formatMoney(item.adjusted_amount).replace('¥ ', '¥ ')}
                  </span>
                </td>
                <td className="px-4 py-3 text-center">
                  <StatusBadge status={item.status} size="sm" />
                </td>
                <td className="px-4 py-3 text-center">
                  <WarningBadge warning={warning} size="sm" />
                </td>
                <td className="px-4 py-3 text-center text-gray-600">
                  {currentNodeText(item.status)}
                </td>
                <td className="px-4 py-3 text-gray-500">
                  {formatDateShort(item.created_at)}
                </td>
                <td className="px-4 py-3 text-center">
                  <Link
                    href={`/dashboard/docs/${item.id}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-primary-600 hover:bg-primary-50 rounded-md transition-colors"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    详情
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
