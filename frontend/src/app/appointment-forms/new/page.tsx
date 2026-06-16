'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { Priority, PRIORITY_LABELS, UserRole } from '@/lib/types';
import AuthLayout from '@/components/AuthLayout';

export default function NewAppointmentFormPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [ticketNumber, setTicketNumber] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [responsiblePerson, setResponsiblePerson] = useState('');
  const [windowNumber, setWindowNumber] = useState('');
  const [deadline, setDeadline] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [hasEvidence, setHasEvidence] = useState(true);
  const [missingReason, setMissingReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!hasEvidence && !missingReason.trim()) {
      setError('未提供超时提醒证据时，必须填写缺超时提醒证据原因说明');
      return;
    }

    setLoading(true);
    try {
      const userStr = localStorage.getItem('user');
      const user = userStr ? JSON.parse(userStr) : null;

      const deadlineISO = deadline ? new Date(deadline).toISOString() : '';

      const attachmentNames = files.map((f) => ({
        name: f.name,
        url: `uploads/${f.name}`,
      }));

      await api.post('/api/appointment-forms', {
        ticket_number: ticketNumber,
        priority,
        responsible_person: responsiblePerson,
        current_handler_role: user?.role || 'window_clerk',
        window_number: windowNumber,
        deadline: deadlineISO,
        attachments: JSON.stringify(attachmentNames),
        missing_evidence_reason: hasEvidence ? '' : missingReason,
        exception_tags: '[]',
      });

      router.push('/appointment-forms');
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建失败');
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setFiles(Array.from(e.target.files));
    }
  };

  const generateTicketNumber = () => {
    const now = new Date();
    const dateStr = now.getFullYear().toString().slice(2) +
      (now.getMonth() + 1).toString().padStart(2, '0') +
      now.getDate().toString().padStart(2, '0');
    const seq = Math.floor(Math.random() * 900 + 100);
    setTicketNumber(`A${dateStr}${seq}`);
  };

  return (
    <AuthLayout>
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <Link
            href="/appointment-forms"
            className="text-sm text-[#2b6cb0] hover:underline"
          >
            ← 返回列表
          </Link>
          <h2 className="text-xl font-semibold text-gray-900">创建预约办理单</h2>
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="bg-white rounded-lg border border-gray-200 p-6 space-y-5">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              预约取号 <span className="text-red-500">*</span>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={ticketNumber}
                onChange={(e) => setTicketNumber(e.target.value)}
                className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2b6cb0]"
                placeholder="如 A240616001"
                required
              />
              <button
                type="button"
                onClick={generateTicketNumber}
                className="px-4 py-2 text-sm bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
              >
                自动生成
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              优先级 <span className="text-red-500">*</span>
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as Priority)}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2b6cb0]"
            >
              {Object.entries(PRIORITY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              责任人 <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={responsiblePerson}
              onChange={(e) => setResponsiblePerson(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2b6cb0]"
              placeholder="请输入责任人"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              窗口号 <span className="text-red-500">*</span>
            </label>
            <select
              value={windowNumber}
              onChange={(e) => setWindowNumber(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2b6cb0]"
              required
            >
              <option value="">请选择窗口</option>
              {Array.from({ length: 8 }, (_, i) => `W${i + 1}`).map((w) => (
                <option key={w} value={w}>{w}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              截止时间 <span className="text-red-500">*</span>
            </label>
            <input
              type="datetime-local"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2b6cb0]"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              附件上传
            </label>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              onChange={handleFileChange}
              className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-[#1a365d] file:text-white hover:file:bg-[#2b6cb0] file:cursor-pointer"
            />
            {files.length > 0 && (
              <div className="mt-2 space-y-1">
                {files.map((f, i) => (
                  <p key={i} className="text-xs text-gray-500">{f.name}</p>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              是否已提供超时提醒证据
            </label>
            <div className="flex gap-4">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="has_evidence"
                  checked={hasEvidence}
                  onChange={() => setHasEvidence(true)}
                  className="text-[#2b6cb0]"
                />
                是
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="has_evidence"
                  checked={!hasEvidence}
                  onChange={() => setHasEvidence(false)}
                  className="text-[#2b6cb0]"
                />
                否
              </label>
            </div>
          </div>

          {!hasEvidence && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                缺超时提醒证据原因说明 <span className="text-red-500">*</span>
              </label>
              <textarea
                value={missingReason}
                onChange={(e) => setMissingReason(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2b6cb0]"
                placeholder="请说明缺少超时提醒证据的原因"
                rows={4}
                required={!hasEvidence}
              />
            </div>
          )}

          <div className="flex gap-3 pt-4 border-t border-gray-100">
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2.5 text-sm bg-[#1a365d] text-white rounded-lg hover:bg-[#2b6cb0] transition-colors disabled:opacity-50"
            >
              {loading ? '提交中...' : '提交'}
            </button>
            <Link
              href="/appointment-forms"
              className="px-6 py-2.5 text-sm text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
            >
              取消
            </Link>
          </div>
        </form>
      </div>
    </AuthLayout>
  );
}
