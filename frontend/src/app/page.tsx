'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { AppointmentForm, ListResponse, ExpiryWarning, computeExpiryStatus } from '@/lib/types';
import AuthLayout from '@/components/AuthLayout';
import ExpiryBadge from '@/components/ExpiryBadge';

export default function HomePage() {
  const [stats, setStats] = useState({
    pending: 0,
    overdue: 0,
    approaching: 0,
  });
  const [overdueForms, setOverdueForms] = useState<AppointmentForm[]>([]);
  const [approachingForms, setApproachingForms] = useState<AppointmentForm[]>([]);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    try {
      const res = await api.get<ListResponse>('/api/appointment-forms');
      const forms = res.data || [];
      const pending = forms.filter((f) => f.status === 'pending_sign').length;
      const withExpiry = forms.map((f) => ({
        ...f,
        expiry_status: computeExpiryStatus(f.deadline),
      }));
      const overdue = withExpiry.filter((f) => f.expiry_status === 'overdue');
      const approaching = withExpiry.filter((f) => f.expiry_status === 'approaching');
      setStats({ pending, overdue: overdue.length, approaching: approaching.length });
      setOverdueForms(overdue.slice(0, 5));
      setApproachingForms(approaching.slice(0, 5));
    } catch {
      // silently handle
    }
  }

  return (
    <AuthLayout>
      <div className="space-y-6">
        <h2 className="text-xl font-semibold text-gray-900">工作台</h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Link
            href="/appointment-forms/new"
            className="bg-white rounded-lg border border-gray-200 p-6 hover:shadow-md transition-shadow"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-blue-50 rounded-lg flex items-center justify-center">
                <svg className="w-6 h-6 text-[#2b6cb0]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
              </div>
              <div>
                <h3 className="text-base font-semibold text-gray-900">预约取号</h3>
                <p className="text-sm text-gray-500 mt-1">快速创建预约办理单</p>
              </div>
            </div>
          </Link>

          <Link
            href="/appointment-forms?status=pending_sign"
            className="bg-white rounded-lg border border-gray-200 p-6 hover:shadow-md transition-shadow"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-yellow-50 rounded-lg flex items-center justify-center">
                <svg className="w-6 h-6 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                </svg>
              </div>
              <div>
                <h3 className="text-base font-semibold text-gray-900">窗口分派</h3>
                <p className="text-sm text-gray-500 mt-1">
                  当前待签收 <span className="text-yellow-600 font-medium">{stats.pending}</span> 件
                </p>
              </div>
            </div>
          </Link>

          <Link
            href="/appointment-forms?expiry_status=overdue"
            className="bg-white rounded-lg border border-gray-200 p-6 hover:shadow-md transition-shadow"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-red-50 rounded-lg flex items-center justify-center">
                <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div>
                <h3 className="text-base font-semibold text-gray-900">超时提醒</h3>
                <p className="text-sm text-gray-500 mt-1">
                  逾期 <span className="text-red-600 font-medium">{stats.overdue}</span> 件 / 临期 <span className="text-yellow-600 font-medium">{stats.approaching}</span> 件
                </p>
              </div>
            </div>
          </Link>
        </div>

        {overdueForms.length > 0 && (
          <div className="bg-white rounded-lg border border-red-200 p-6">
            <h3 className="text-base font-semibold text-red-700 mb-4">
              逾期预警
            </h3>
            <div className="space-y-3">
              {overdueForms.map((form) => (
                <Link
                  key={form.id}
                  href={`/appointment-forms/${form.id}`}
                  className="flex items-center justify-between p-3 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <span className="text-sm font-mono text-gray-700">{form.ticket_number}</span>
                    <span className="text-sm text-gray-600">{form.responsible_person}</span>
                  </div>
                  <ExpiryBadge status="overdue" />
                </Link>
              ))}
            </div>
          </div>
        )}

        {approachingForms.length > 0 && (
          <div className="bg-white rounded-lg border border-yellow-200 p-6">
            <h3 className="text-base font-semibold text-yellow-700 mb-4">
              临期提醒
            </h3>
            <div className="space-y-3">
              {approachingForms.map((form) => (
                <Link
                  key={form.id}
                  href={`/appointment-forms/${form.id}`}
                  className="flex items-center justify-between p-3 bg-yellow-50 rounded-lg hover:bg-yellow-100 transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <span className="text-sm font-mono text-gray-700">{form.ticket_number}</span>
                    <span className="text-sm text-gray-600">{form.responsible_person}</span>
                  </div>
                  <ExpiryBadge status="approaching" />
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </AuthLayout>
  );
}
