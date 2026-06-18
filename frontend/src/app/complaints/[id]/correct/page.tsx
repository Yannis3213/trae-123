'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import ProtectedRoute from '@/components/ProtectedRoute';
import ComplaintForm from '@/components/ComplaintForm';
import type { ComplaintFormData } from '@/components/ComplaintForm';
import { api } from '@/lib/api';
import { useFetch } from '@/lib/useFetch';
import type { ComplaintDetail, AuditTrailEntry } from '@/lib/types';

interface CorrectData {
  complaint: ComplaintDetail['complaint'];
  handling: ComplaintDetail['handling'];
  rejectionReason: string;
}

export default function CorrectPage() {
  const params = useParams();
  const router = useRouter();
  const id = Number(params.id);
  const [submitting, setSubmitting] = useState(false);

  const { data, loading } = useFetch<CorrectData>(async () => {
    const [detail, at] = await Promise.all([
      api.get<ComplaintDetail>(`/api/complaints/${id}`),
      api.get<AuditTrailEntry[]>(`/api/complaints/${id}/audit-trail`).catch(() => []),
    ]);
    const rejectEntry = at.find((e) => e.action === 'reject');
    return {
      complaint: detail.complaint,
      handling: detail.handling,
      rejectionReason: rejectEntry?.opinion || rejectEntry?.audit_note || '',
    };
  }, [id]);

  const complaint = data?.complaint ?? null;
  const handling = data?.handling ?? null;
  const rejectionReason = data?.rejectionReason ?? '';

  const handleSubmit = async (data: ComplaintFormData) => {
    setSubmitting(true);
    try {
      await api.put(`/api/complaints/${id}/handling`, data.handling);
      await api.post(`/api/complaints/${id}/submit`);
      router.push(`/complaints/${id}`);
    } catch (err) {
      alert(err instanceof Error ? err.message : '提交失败');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <ProtectedRoute allowedRoles={['registrar']}>
        <div className="flex min-h-screen">
          <Sidebar />
          <main className="flex-1 ml-60 p-6 flex items-center justify-center">
            <div className="text-gray-500">加载中...</div>
          </main>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute allowedRoles={['registrar']}>
      <div className="flex min-h-screen">
        <Sidebar />
        <main className="flex-1 ml-60 p-6">
          <div className="mb-6">
            <h1 className="text-xl font-bold text-gray-800">纠正客诉单</h1>
            {complaint && (
              <p className="text-sm text-gray-500 mt-0.5">编号: {complaint.complaint_no}</p>
            )}
          </div>

          {rejectionReason && (
            <div className="bg-orange-50 border border-orange-200 rounded-lg p-4 mb-6">
              <h3 className="text-sm font-medium text-orange-800 mb-1">退回原因</h3>
              <p className="text-sm text-orange-700">{rejectionReason}</p>
            </div>
          )}

          <ComplaintForm
            initialData={{
              title: complaint?.title,
              deadline: complaint?.deadline || undefined,
              source: complaint?.source || undefined,
              handling: handling || undefined,
            }}
            onSubmit={handleSubmit}
            loading={submitting}
            showSections={['handling']}
          />
        </main>
      </div>
    </ProtectedRoute>
  );
}
