'use client';

import { useState } from 'react';
import type { ComplaintHandling, CompensationRegistration, ReturnVisitClosure } from '@/lib/types';

interface ComplaintFormProps {
  initialData?: {
    title?: string;
    deadline?: string;
    source?: string;
    handling?: Partial<ComplaintHandling>;
    compensation?: Partial<CompensationRegistration>;
    visit?: Partial<ReturnVisitClosure>;
  };
  onSubmit: (data: ComplaintFormData) => void;
  onSaveDraft?: (data: ComplaintFormData) => void;
  loading?: boolean;
  showSections?: ('basic' | 'handling' | 'compensation' | 'visit')[];
}

export interface ComplaintFormData {
  title: string;
  deadline: string;
  source: string;
  handling: ComplaintHandling;
  compensation: CompensationRegistration;
  visit: ReturnVisitClosure;
}

const emptyHandling: ComplaintHandling = {
  complaint_type: '',
  complaint_content: '',
  occurrence_date: '',
  store_name: '',
  product_name: '',
  customer_name: '',
  customer_contact: '',
  handling_opinion: '',
};

const emptyCompensation: CompensationRegistration = {
  compensation_type: '',
  compensation_amount: null,
  compensation_reason: '',
  approval_status: '',
  verifier: '',
  verified_at: '',
};

const emptyVisit: ReturnVisitClosure = {
  visit_method: '',
  visit_result: '',
  customer_satisfaction: '',
  closure_evidence: '',
  visited_by: '',
  visited_at: '',
};

function InputField({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">
        {label}
        {required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      {children}
    </div>
  );
}

const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#1652f0] focus:border-transparent';

export default function ComplaintForm({
  initialData,
  onSubmit,
  onSaveDraft,
  loading,
  showSections = ['basic', 'handling'],
}: ComplaintFormProps) {
  const [title, setTitle] = useState(initialData?.title || '');
  const [deadline, setDeadline] = useState(initialData?.deadline?.split('T')[0] || '');
  const [source, setSource] = useState(initialData?.source || '');
  const [handling, setHandling] = useState<ComplaintHandling>({
    ...emptyHandling,
    ...initialData?.handling,
  });
  const [compensation, setCompensation] = useState<CompensationRegistration>({
    ...emptyCompensation,
    ...initialData?.compensation,
  });
  const [visit, setVisit] = useState<ReturnVisitClosure>({
    ...emptyVisit,
    ...initialData?.visit,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({ title, deadline, source, handling, compensation, visit });
  };

  const handleSaveDraft = () => {
    onSaveDraft?.({ title, deadline, source, handling, compensation, visit });
  };

  const updateHandling = (key: keyof ComplaintHandling, value: string | number | null) => {
    setHandling((prev) => ({ ...prev, [key]: value }));
  };

  const updateCompensation = (key: keyof CompensationRegistration, value: string | number | null) => {
    setCompensation((prev) => ({ ...prev, [key]: value }));
  };

  const updateVisit = (key: keyof ReturnVisitClosure, value: string) => {
    setVisit((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {showSections.includes('basic') && (
        <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-5">
          <h3 className="text-base font-semibold text-gray-800 mb-4">基本信息</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <InputField label="客诉标题" required>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={inputClass}
                required
              />
            </InputField>
            <InputField label="截止日期" required>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className={inputClass}
                required
              />
            </InputField>
            <InputField label="来源">
              <select value={source} onChange={(e) => setSource(e.target.value)} className={inputClass}>
                <option value="">请选择</option>
                <option value="电话">电话</option>
                <option value="门店">门店</option>
                <option value="线上">线上</option>
                <option value="其他">其他</option>
              </select>
            </InputField>
          </div>
        </div>
      )}

      {showSections.includes('handling') && (
        <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-5">
          <h3 className="text-base font-semibold text-gray-800 mb-4">客诉处理</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <InputField label="客诉类型" required>
              <select
                value={handling.complaint_type}
                onChange={(e) => updateHandling('complaint_type', e.target.value)}
                className={inputClass}
                required
              >
                <option value="">请选择</option>
                <option value="产品质量">产品质量</option>
                <option value="服务态度">服务态度</option>
                <option value="环境卫生">环境卫生</option>
                <option value="食品安全">食品安全</option>
                <option value="其他">其他</option>
              </select>
            </InputField>
            <InputField label="发生日期" required>
              <input
                type="date"
                value={handling.occurrence_date?.split('T')[0] || ''}
                onChange={(e) => updateHandling('occurrence_date', e.target.value)}
                className={inputClass}
                required
              />
            </InputField>
            <InputField label="门店名称" required>
              <input
                type="text"
                value={handling.store_name}
                onChange={(e) => updateHandling('store_name', e.target.value)}
                className={inputClass}
                required
              />
            </InputField>
            <InputField label="产品名称">
              <input
                type="text"
                value={handling.product_name}
                onChange={(e) => updateHandling('product_name', e.target.value)}
                className={inputClass}
              />
            </InputField>
            <InputField label="顾客姓名" required>
              <input
                type="text"
                value={handling.customer_name}
                onChange={(e) => updateHandling('customer_name', e.target.value)}
                className={inputClass}
                required
              />
            </InputField>
            <InputField label="联系方式" required>
              <input
                type="text"
                value={handling.customer_contact}
                onChange={(e) => updateHandling('customer_contact', e.target.value)}
                className={inputClass}
                required
              />
            </InputField>
            <div className="md:col-span-2">
              <InputField label="客诉内容" required>
                <textarea
                  value={handling.complaint_content}
                  onChange={(e) => updateHandling('complaint_content', e.target.value)}
                  className={`${inputClass} min-h-[80px]`}
                  required
                />
              </InputField>
            </div>
            <div className="md:col-span-2">
              <InputField label="处理意见" required>
                <textarea
                  value={handling.handling_opinion}
                  onChange={(e) => updateHandling('handling_opinion', e.target.value)}
                  className={`${inputClass} min-h-[80px]`}
                  required
                />
              </InputField>
            </div>
          </div>
        </div>
      )}

      {showSections.includes('compensation') && (
        <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-5">
          <h3 className="text-base font-semibold text-gray-800 mb-4">补偿登记</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <InputField label="补偿类型" required>
              <select
                value={compensation.compensation_type}
                onChange={(e) => updateCompensation('compensation_type', e.target.value)}
                className={inputClass}
              >
                <option value="">请选择</option>
                <option value="退款">退款</option>
                <option value="换货">换货</option>
                <option value="赔偿">赔偿</option>
                <option value="优惠券">优惠券</option>
                <option value="其他">其他</option>
              </select>
            </InputField>
            <InputField label="补偿金额" required>
              <input
                type="number"
                value={compensation.compensation_amount ?? ''}
                onChange={(e) => updateCompensation('compensation_amount', e.target.value ? Number(e.target.value) : null)}
                className={inputClass}
                min="0"
                step="0.01"
              />
            </InputField>
            <div className="md:col-span-2">
              <InputField label="补偿原因" required>
                <textarea
                  value={compensation.compensation_reason}
                  onChange={(e) => updateCompensation('compensation_reason', e.target.value)}
                  className={`${inputClass} min-h-[80px]`}
                />
              </InputField>
            </div>
            <InputField label="审批状态">
              <select
                value={compensation.approval_status}
                onChange={(e) => updateCompensation('approval_status', e.target.value)}
                className={inputClass}
              >
                <option value="">请选择</option>
                <option value="pending">待审批</option>
                <option value="approved">已审批</option>
                <option value="rejected">已拒绝</option>
              </select>
            </InputField>
            <InputField label="核验人">
              <input
                type="text"
                value={compensation.verifier}
                onChange={(e) => updateCompensation('verifier', e.target.value)}
                className={inputClass}
              />
            </InputField>
          </div>
        </div>
      )}

      {showSections.includes('visit') && (
        <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-5">
          <h3 className="text-base font-semibold text-gray-800 mb-4">回访关闭</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <InputField label="回访方式" required>
              <select
                value={visit.visit_method}
                onChange={(e) => updateVisit('visit_method', e.target.value)}
                className={inputClass}
              >
                <option value="">请选择</option>
                <option value="电话">电话</option>
                <option value="短信">短信</option>
                <option value="邮件">邮件</option>
                <option value="上门">上门</option>
              </select>
            </InputField>
            <InputField label="回访结果" required>
              <select
                value={visit.visit_result}
                onChange={(e) => updateVisit('visit_result', e.target.value)}
                className={inputClass}
              >
                <option value="">请选择</option>
                <option value="满意">满意</option>
                <option value="一般">一般</option>
                <option value="不满意">不满意</option>
              </select>
            </InputField>
            <InputField label="顾客满意度" required>
              <select
                value={visit.customer_satisfaction}
                onChange={(e) => updateVisit('customer_satisfaction', e.target.value)}
                className={inputClass}
              >
                <option value="">请选择</option>
                <option value="非常满意">非常满意</option>
                <option value="满意">满意</option>
                <option value="一般">一般</option>
                <option value="不满意">不满意</option>
                <option value="非常不满意">非常不满意</option>
              </select>
            </InputField>
            <InputField label="回访人">
              <input
                type="text"
                value={visit.visited_by}
                onChange={(e) => updateVisit('visited_by', e.target.value)}
                className={inputClass}
              />
            </InputField>
            <div className="md:col-span-2">
              <InputField label="关闭证据" required>
                <textarea
                  value={visit.closure_evidence}
                  onChange={(e) => updateVisit('closure_evidence', e.target.value)}
                  className={`${inputClass} min-h-[80px]`}
                />
              </InputField>
            </div>
          </div>
        </div>
      )}

      <div className="flex gap-3 justify-end">
        {onSaveDraft && (
          <button
            type="button"
            onClick={handleSaveDraft}
            disabled={loading}
            className="px-4 py-2 border border-gray-300 rounded-md text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            保存草稿
          </button>
        )}
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-2 bg-[#1652f0] text-white rounded-md text-sm hover:bg-[#1244cc] disabled:opacity-50"
        >
          {loading ? '提交中...' : '提交'}
        </button>
      </div>
    </form>
  );
}
