'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import ProtectedRoute from '@/components/ProtectedRoute';
import ComplaintForm from '@/components/ComplaintForm';
import type { ComplaintFormData } from '@/components/ComplaintForm';
import { api } from '@/lib/api';
import type { Complaint } from '@/lib/types';

export default function NewComplaintPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (data: ComplaintFormData) => {
    setLoading(true);
    try {
      const complaint = await api.post<Complaint>('/api/complaints', {
        title: data.title,
        deadline: data.deadline || null,
        source: data.source || null,
      });
      await api.put(`/api/complaints/${complaint.id}/handling`, data.handling);
      await api.post(`/api/complaints/${complaint.id}/submit`);
      router.push('/complaints');
    } catch (err) {
      alert(err instanceof Error ? err.message : '提交失败');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveDraft = async (data: ComplaintFormData) => {
    setLoading(true);
    try {
      const complaint = await api.post<Complaint>('/api/complaints', {
        title: data.title,
        deadline: data.deadline || null,
        source: data.source || null,
      });
      await api.put(`/api/complaints/${complaint.id}/handling`, data.handling);
      router.push('/complaints');
    } catch (err) {
      alert(err instanceof Error ? err.message : '保存失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ProtectedRoute allowedRoles={['registrar']}>
      <div className="flex min-h-screen">
        <Sidebar />
        <main className="flex-1 ml-60 p-6">
          <h1 className="text-xl font-bold text-gray-800 mb-6">发起客诉</h1>
          <ComplaintForm
            onSubmit={handleSubmit}
            onSaveDraft={handleSaveDraft}
            loading={loading}
            showSections={['basic', 'handling']}
          />
        </main>
      </div>
    </ProtectedRoute>
  );
}
