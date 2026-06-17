import { useState } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import { useApplicationStore } from '../store/applicationStore';
import { useAuthStore } from '../store/authStore';
import { TestDriveApplication, EvidenceType, EVIDENCE_TYPE_LABELS } from '../types';

interface RectifyModalProps {
  isOpen: boolean;
  onClose: () => void;
  application: TestDriveApplication | null;
}

export function RectifyModal({ isOpen, onClose, application }: RectifyModalProps) {
  const { rectifyApplication } = useApplicationStore();
  const { user } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [rectificationNote, setRectificationNote] = useState('');
  const [evidences, setEvidences] = useState<Array<{ type: EvidenceType; name: string; url: string }>>([]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !application) return;

    setLoading(true);
    try {
      await rectifyApplication(application.id, {
        rectificationNote,
        evidences: evidences.length > 0 ? evidences : undefined,
      });
      onClose();
      setRectificationNote('');
      setEvidences([]);
    } catch (e: any) {
      alert(e.message);
    } finally {
      setLoading(false);
    }
  };

  const addEvidence = () => {
    let defaultType: EvidenceType = 'driving_license';
    if (application?.exceptionReason?.includes('风险告知') || application?.exceptionReason?.includes('签字')) {
      defaultType = 'signature';
    } else if (application?.exceptionReason?.includes('驾驶证')) {
      defaultType = 'driving_license';
    } else if (application?.exceptionReason?.includes('身份证')) {
      defaultType = 'id_card';
    }
    setEvidences([...evidences, { type: defaultType, name: '', url: '/static/evidence/rectify.jpg' }]);
  };

  const removeEvidence = (index: number) => {
    setEvidences(evidences.filter((_, i) => i !== index));
  };

  const updateEvidence = (index: number, field: string, value: string) => {
    const newEvidences = [...evidences];
    (newEvidences[index] as any)[field] = value;
    setEvidences(newEvidences);
  };

  if (!isOpen || !application) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 animate-fade-in">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-hidden animate-slide-in">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-accent-500 text-white">
          <h2 className="font-display text-xl font-bold">补正资料</h2>
          <button
            onClick={onClose}
            className="p-1 hover:bg-accent-600 rounded transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto max-h-[calc(90vh-130px)]">
          <div className="mb-4 p-3 bg-gray-50 rounded-lg">
            <p className="text-sm text-gray-600">
              <span className="font-medium">客户:</span> {application.customerName}
            </p>
            <p className="text-sm text-gray-600">
              <span className="font-medium">车型:</span> {application.carModel}
            </p>
            {application.exceptionReason && (
              <p className="text-sm text-red-600 mt-1">
                <span className="font-medium">异常原因:</span> {application.exceptionReason}
              </p>
            )}
          </div>

          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-1">补正说明</label>
            <textarea
              value={rectificationNote}
              onChange={(e) => setRectificationNote(e.target.value)}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-accent-500 focus:border-transparent"
              placeholder="请说明补正的内容..."
              required
            />
          </div>

          <div className="mb-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-medium text-gray-900">补充证据附件</h3>
              <button
                type="button"
                onClick={addEvidence}
                className="flex items-center gap-1 text-sm text-accent-600 hover:text-accent-700"
              >
                <Plus className="w-4 h-4" />
                添加附件
              </button>
            </div>
            {evidences.length === 0 ? (
              <p className="text-sm text-gray-500 italic">点击上方按钮添加补充的证据附件</p>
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
              className="px-6 py-2 bg-accent-500 text-white rounded-lg hover:bg-accent-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? '提交中...' : '提交补正'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
