import { useState } from 'preact/hooks';
import useStore from '../store';

const DEFAULT_DUE_DATE = (() => {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  return d.toISOString().split('T')[0];
})();

const LOAN_PURPOSES = [
  '企业经营周转',
  '房屋装修',
  '购买设备',
  '门店扩张',
  '项目投资',
  '工厂扩建',
  '技术研发',
  '扩大生产规模',
  '房地产开发',
  '汽车购买',
  '教育培训',
  '其他',
];

const MATERIALS = [
  '身份证',
  '户口本',
  '收入证明',
  '银行流水',
  '房产证',
  '营业执照',
  '税务登记证',
  '组织机构代码证',
  '贷款用途证明',
  '还款能力证明',
];

export default function CreateApplicationModal() {
  const { showCreateModal, setShowCreateModal, createApplication } = useStore();
  const [formData, setFormData] = useState({
    applicant_name: '',
    applicant_id_number: '',
    loan_amount: '',
    loan_purpose: '企业经营周转',
    loan_term: 12,
    due_date: DEFAULT_DUE_DATE,
    customer_info: '{}',
    material_checklist: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!showCreateModal) return null;

  const handleChange = (key, value) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!formData.applicant_name.trim()) {
      setError('请输入申请人姓名');
      return;
    }
    if (!formData.applicant_id_number.trim()) {
      setError('请输入身份证号');
      return;
    }
    if (!formData.loan_amount || Number(formData.loan_amount) <= 0) {
      setError('请输入有效的贷款金额');
      return;
    }
    if (!formData.due_date) {
      setError('请选择到期日');
      return;
    }

    setLoading(true);
    try {
      const materials = formData.material_checklist
        ? formData.material_checklist.split(',').map((m) => m.trim()).filter(Boolean)
        : [];
      const customerInfo = formData.customer_info;
      let parsedInfo = {};
      try {
        parsedInfo = JSON.parse(customerInfo);
      } catch (e) {
        parsedInfo = { info: customerInfo };
      }

      await createApplication({
        applicant_name: formData.applicant_name.trim(),
        applicant_id_number: formData.applicant_id_number.trim(),
        loan_amount: Number(formData.loan_amount),
        loan_purpose: formData.loan_purpose,
        loan_term: Number(formData.loan_term),
        due_date: formData.due_date,
        customer_info: parsedInfo,
        material_checklist: materials,
      });

      setFormData({
        applicant_name: '',
        applicant_id_number: '',
        loan_amount: '',
        loan_purpose: '企业经营周转',
        loan_term: 12,
        due_date: DEFAULT_DUE_DATE,
        customer_info: '{}',
        material_checklist: '',
      });
    } catch (err) {
      setError(err.message || '创建失败');
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl mx-4 max-h-[90vh] overflow-auto">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-900">新建贷款进件</h3>
          <button
            onClick={() => setShowCreateModal(false)}
            className="text-gray-400 hover:text-gray-600 text-xl"
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-2.5 text-sm text-[#e53e3e]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                申请人姓名 <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData.applicant_name}
                onInput={(e) => handleChange('applicant_name', e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
                placeholder="请输入申请人姓名"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                身份证号 <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData.applicant_id_number}
                onInput={(e) => handleChange('applicant_id_number', e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
                placeholder="请输入身份证号"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                贷款金额(元) <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                value={formData.loan_amount}
                onInput={(e) => handleChange('loan_amount', e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
                placeholder="500000"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">贷款期限(月)</label>
              <input
                type="number"
                value={formData.loan_term}
                onInput={(e) => handleChange('loan_term', e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                到期日 <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={formData.due_date}
                onInput={(e) => handleChange('due_date', e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">贷款用途</label>
            <select
              value={formData.loan_purpose}
              onChange={(e) => handleChange('loan_purpose', e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
            >
              {LOAN_PURPOSES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">提交材料清单（逗号分隔）</label>
            <div className="text-xs text-gray-400 mb-1">
              可选材料：{MATERIALS.join('、')}
            </div>
            <input
              type="text"
              value={formData.material_checklist}
              onInput={(e) => handleChange('material_checklist', e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
              placeholder="身份证,银行流水,收入证明"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">客户信息(JSON格式)</label>
            <textarea
              value={formData.customer_info}
              onInput={(e) => handleChange('customer_info', e.target.value)}
              rows={3}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d] font-mono"
              placeholder='{"phone": "13800138000", "address": "北京市..."}'
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="px-4 py-2 border border-gray-300 text-gray-700 text-sm rounded-lg hover:bg-gray-50 transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-[#1a365d] text-white text-sm rounded-lg hover:bg-[#2a4a7f] transition-colors disabled:opacity-50"
            >
              {loading ? '提交中...' : '提交申请'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
