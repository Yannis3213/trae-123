'use client';

import { useState } from 'react';
import { CheckCircle2, XCircle, FileEdit, AlertTriangle } from 'lucide-react';
import { cn, formatDate, roleToText } from '@/lib/utils';
import type { RoleEnum } from '@/lib/types';

export type ProcessNodeKey = 'adjust' | 'dept_confirm' | 'register';

interface ProcessPanelProps {
  nodeKey: ProcessNodeKey;
  title: string;
  requiredRole: RoleEnum;
  canOperate: boolean;
  operatorName?: string;
  operatedAt?: string;
  opinion?: string;
  evidence?: string;
  exception?: string;
  showCorrect?: boolean;
  onCorrect?: () => void;
  onSubmit?: (data: { opinion: string; evidence?: string; approve: boolean; exception?: string }) => Promise<void> | void;
  highlighted?: boolean;
}

const iconMap = {
  adjust: FileEdit,
  dept_confirm: CheckCircle2,
  register: FileEdit,
};

export default function ProcessPanel({
  nodeKey,
  title,
  requiredRole,
  canOperate,
  operatorName,
  operatedAt,
  opinion,
  evidence,
  exception,
  showCorrect,
  onCorrect,
  onSubmit,
  highlighted = false,
}: ProcessPanelProps) {
  const [formOpinion, setFormOpinion] = useState('');
  const [formEvidence, setFormEvidence] = useState('');
  const [formException, setFormException] = useState('');
  const [isReject, setIsReject] = useState(false);
  const [loading, setLoading] = useState(false);

  const Icon = iconMap[nodeKey];
  const done = !!operatorName && !!operatedAt;

  const handleSubmit = async (approve: boolean) => {
    if (!onSubmit) return;
    if (!formOpinion.trim()) {
      alert('请输入处理意见');
      return;
    }
    if (!approve && !formException.trim()) {
      alert('退回请填写异常原因');
      return;
    }
    setLoading(true);
    try {
      await onSubmit({
        opinion: formOpinion.trim(),
        evidence: formEvidence.trim() || undefined,
        approve,
        exception: approve ? undefined : formException.trim(),
      });
      setFormOpinion('');
      setFormEvidence('');
      setFormException('');
      setIsReject(false);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={cn(
        'bg-white rounded-xl border-2 shadow-sm overflow-hidden transition-all',
        highlighted
          ? 'border-primary-300 shadow-primary-100 shadow-md ring-2 ring-primary-100'
          : 'border-gray-100'
      )}
    >
      <div
        className={cn(
          'flex items-center justify-between px-5 py-3 border-b',
          highlighted
            ? 'bg-gradient-to-r from-primary-50 to-white border-primary-200'
            : 'bg-gray-50 border-gray-100'
        )}
      >
        <div className="flex items-center gap-3">
          <div
            className={cn(
              'w-9 h-9 rounded-lg flex items-center justify-center',
              highlighted
                ? 'bg-primary-600 text-white'
                : done
                ? 'bg-green-100 text-green-600'
                : canOperate
                ? 'bg-amber-100 text-amber-600'
                : 'bg-gray-100 text-gray-400'
            )}
          >
            {done ? <CheckCircle2 className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
          </div>
          <div>
            <h3 className="font-semibold text-gray-900">{title}</h3>
            <p className="text-xs text-gray-500">负责角色：{roleToText(requiredRole)}</p>
          </div>
        </div>
        {highlighted && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-primary-600 text-white animate-pulse">
            待处理
          </span>
        )}
        {done && !highlighted && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-green-50 text-green-700 border border-green-200">
            <CheckCircle2 className="h-3 w-3" />
            已处理
          </span>
        )}
      </div>

      <div className="p-5 space-y-4">
        {done && (
          <div className="space-y-3">
            <div className="flex items-center gap-4 text-sm">
              <span className="text-gray-500">处理人：</span>
              <span className="font-medium text-gray-900">{operatorName}</span>
              <span className="text-gray-400">|</span>
              <span className="text-gray-500">处理时间：</span>
              <span className="font-medium text-gray-900">{formatDate(operatedAt)}</span>
            </div>
            {opinion && (
              <div className="bg-green-50/60 border border-green-100 rounded-lg p-3 text-sm">
                <p className="text-xs font-medium text-green-700 mb-1">处理意见</p>
                <p className="text-gray-700 whitespace-pre-wrap">{opinion}</p>
              </div>
            )}
            {evidence && (
              <div className="text-sm text-gray-600 flex items-center gap-2">
                <span className="text-gray-500">证据链接：</span>
                <a href={evidence} target="_blank" rel="noreferrer" className="text-primary-600 hover:underline break-all">
                  {evidence}
                </a>
              </div>
            )}
            {exception && (
              <div className="bg-red-50/60 border border-red-200 rounded-lg p-3 text-sm">
                <p className="text-xs font-medium text-red-700 mb-1 flex items-center gap-1">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  异常原因（退回）
                </p>
                <p className="text-red-700 whitespace-pre-wrap">{exception}</p>
                {showCorrect && onCorrect && (
                  <button
                    onClick={onCorrect}
                    className="mt-3 inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors"
                  >
                    <FileEdit className="h-3.5 w-3.5" />
                    补正处理
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {!done && canOperate && (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                处理意见 <span className="text-red-500">*</span>
              </label>
              <textarea
                value={formOpinion}
                onChange={(e) => setFormOpinion(e.target.value)}
                rows={3}
                placeholder="请输入处理意见..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                证据链接（可选）
              </label>
              <input
                value={formEvidence}
                onChange={(e) => setFormEvidence(e.target.value)}
                placeholder="请输入证明文件URL"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
              />
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={() => setIsReject(!isReject)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border transition-colors',
                  isReject
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                )}
              >
                <AlertTriangle className="h-4 w-4" />
                {isReject ? '已选择退回' : '退回（异常）'}
              </button>
            </div>

            {isReject && (
              <div>
                <label className="block text-sm font-medium text-red-700 mb-1.5">
                  异常原因 <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={formException}
                  onChange={(e) => setFormException(e.target.value)}
                  rows={2}
                  placeholder="请详细说明退回/异常原因..."
                  className="w-full px-3 py-2 border border-red-300 rounded-lg text-sm focus:ring-2 focus:ring-red-500 focus:border-red-500 outline-none bg-red-50/40"
                />
              </div>
            )}

            <div className="flex items-center gap-3 pt-2">
              <button
                disabled={loading}
                onClick={() => handleSubmit(true)}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition-colors disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {loading ? '处理中...' : isReject ? '强制通过（忽略异常）' : '通过'}
              </button>
              {isReject && (
                <button
                  disabled={loading}
                  onClick={() => handleSubmit(false)}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 transition-colors disabled:opacity-50"
                >
                  <XCircle className="h-4 w-4" />
                  {loading ? '处理中...' : '确认退回'}
                </button>
              )}
              {!isReject && (
                <button
                  disabled={loading}
                  onClick={() => handleSubmit(false)}
                  className="px-5 inline-flex items-center justify-center gap-2 py-2.5 border border-gray-300 text-gray-700 rounded-lg font-medium hover:bg-gray-50 transition-colors disabled:opacity-50"
                >
                  <XCircle className="h-4 w-4" />
                  退回
                </button>
              )}
            </div>
          </div>
        )}

        {!done && !canOperate && (
          <div className="py-6 text-center text-gray-400 text-sm">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gray-50 border border-gray-100">
              <span className="w-2 h-2 rounded-full bg-gray-300" />
              等待前序节点处理
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
