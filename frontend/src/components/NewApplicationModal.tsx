import { useState } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import { useApplicationStore } from '../store/applicationStore';
import { useAuthStore } from '../store/authStore';
import { EvidenceType, EVIDENCE_TYPE_LABELS } from '../types';

interface NewApplicationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function NewApplicationModal({ isOpen, onClose }: NewApplicationModalProps) {
  const { createApplication } = useApplicationStore();
  const { user } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    customerName: '',
    phone: '',
    idCard: '',
    carModel: '',
    testDriveDate: '',
    testDriveTime: '',
  });
  const [evidences, setEvidences] = useState<Array<{ type: EvidenceType; name: string; url: string }>>([]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setLoading(true);
    try {
      await createApplication({
        ...formData,
        evidences: evidences.length > 0 ? evidences : undefined,
      });
      onClose();
      setFormData({
        customerName: '',
        phone: '',
        idCard: '',
        carModel: '',
        testDriveDate: '',
        testDriveTime: '',
      });
      setEvidences([]);
    } catch (e: any) {
      alert(e.message);
    } finally {
      setLoading(false);
    }
  };

  const addEvidence = () => {
    setEvidences([...evidences, { type: 'id_card', name: '', url: '/static/evidence/new.jpg' }]);
  };

  const removeEvidence = (index: number) => {
    setEvidences(evidences.filter((_, i) => i !== index));
  };

  const updateEvidence = (index: number, field: string, value: string) => {
    const newEvidences = [...evidences];
    (newEvidences[index] as any)[field] = value;
    setEvidences(newEvidences);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 animate-fade-in">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden animate-slide-in">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-primary-900 text-white">
          <h2 className="font-display text-xl font-bold">新增试驾申请</h2>
          <button
            onClick={onClose}
            className="p-1 hover:bg-primary-800 rounded transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto max-h-[calc(90vh-130px)]">
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">客户姓名</label>
              <input
                type="text"
                value={formData.customerName}
                onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">联系电话</label>
              <input
                type="tel"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">身份证号</label>
              <input
                type="text"
                value={formData.idCard}
                onChange={(e) => setFormData({ ...formData, idCard: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">意向车型</label>
              <input
                type="text"
                value={formData.carModel}
                onChange={(e) => setFormData({ ...formData, carModel: e.target.value })}
                placeholder="如：宝马 325Li"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">试驾日期</label>
              <input
                type="date"
                value={formData.testDriveDate}
                onChange={(e) => setFormData({ ...formData, testDriveDate: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">试驾时间</label>
              <input
                type="time"
                value={formData.testDriveTime}
                onChange={(e) => setFormData({ ...formData, testDriveTime: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                required
              />
            </div>
          </div>

          <div className="mb-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-medium text-gray-900">证据附件</h3>
              <button
                type="button"
                onClick={addEvidence}
                className="flex items-center gap-1 text-sm text-primary-600 hover:text-primary-700"
              >
                <Plus className="w-4 h-4" />
                添加附件
              </button>
            </div>
            {evidences.length === 0 ? (
              <p className="text-sm text-gray-500 italic">暂无附件，可后续补充</p>
            ) : (
              <div className="space-y-2">
                {evidences.map((ev, index) => (
                  <div key={index} className="flex items-center gap-2 p-2 bg-gray-50 rounded-lg">
                    <select
                      value={ev.type}
                      onChange={(e) => updateEvidence(index, 'type', e.target.value)}
                      className="px-2 py-1 border border-gray-300 rounded text-sm"
                    >
                      {(Object.keys(EVIDENCE_TYPE_LABELS) as EvidenceType[]).map((type) => (
                        <option key={type} value={type}>
                          {EVIDENCE_TYPE_LABELS[type]}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={ev.name}
                      onChange={(e) => updateEvidence(index, 'name', e.target.value)}
                      placeholder="文件名称"
                      className="flex-1 px-2 py-1 border border-gray-300 rounded text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => removeEvidence(index)}
                      className="p-1 text-red-500 hover:bg-red-50 rounded"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2 bg-primary-700 text-white rounded-lg hover:bg-primary-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? '提交中...' : '创建申请'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
