'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import MainLayout from '@/components/MainLayout';
import api from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { OrderCreateRequest, ErrorResponse } from '@/types';

export default function CreateOrderPage() {
  const router = useRouter();
  const { user } = useAuth();

  const [formData, setFormData] = useState<OrderCreateRequest>({
    line_name: '',
    inspection_date: new Date().toISOString().split('T')[0],
    inspector: user?.real_name || '',
    due_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await api.post('/orders', formData);
      router.push(`/orders/${res.data.id}`);
    } catch (err: any) {
      const errData: ErrorResponse = err.response?.data;
      if (errData) {
        setError(`${errData.message}${errData.details ? ` - ${errData.details}` : ''}`);
      } else {
        setError('创建失败');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  return (
    <MainLayout>
      <div className="max-w-2xl mx-auto">
        <div className="card">
          <div className="card-header flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">新建线路巡检单</h2>
            <Link href="/" className="text-primary-600 hover:text-primary-900 text-sm">
              ← 返回列表
            </Link>
          </div>

          <div className="card-body">
            {error && (
              <div className="alert alert-error mb-6" onClick={() => setError('')}>
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label className="label">线路名称 *</label>
                <input
                  type="text"
                  name="line_name"
                  className="input"
                  value={formData.line_name}
                  onChange={handleChange}
                  placeholder="例如：1路公交线"
                  required
                />
              </div>

              <div>
                <label className="label">巡检日期 *</label>
                <input
                  type="date"
                  name="inspection_date"
                  className="input"
                  value={formData.inspection_date}
                  onChange={handleChange}
                  required
                />
              </div>

              <div>
                <label className="label">巡检员 *</label>
                <input
                  type="text"
                  name="inspector"
                  className="input"
                  value={formData.inspector}
                  onChange={handleChange}
                  placeholder="请输入巡检员姓名"
                  required
                />
              </div>

              <div>
                <label className="label">到期日期 *</label>
                <input
                  type="date"
                  name="due_date"
                  className="input"
                  value={formData.due_date}
                  onChange={handleChange}
                  required
                />
                <p className="text-xs text-gray-500 mt-1">
                  单据需要在该日期前完成处理
                </p>
              </div>

              <div className="flex justify-end space-x-3 pt-4">
                <Link href="/" className="btn btn-secondary">
                  取消
                </Link>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={loading}
                >
                  {loading ? '创建中...' : '创建巡检单'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
