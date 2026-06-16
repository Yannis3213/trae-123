import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { apiGet, apiPost } from '../hooks/useApi';

interface Engineer {
  id: number;
  name: string;
}

interface CreateFormModalProps {
  onClose: () => void;
  onCreated: () => void;
}

export function CreateFormModal({ onClose, onCreated }: CreateFormModalProps) {
  const [equipmentName, setEquipmentName] = useState('');
  const [equipmentModel, setEquipmentModel] = useState('');
  const [calibrationDate, setCalibrationDate] = useState('');
  const [calibrationResult, setCalibrationResult] = useState('');
  const [deadline, setDeadline] = useState('');
  const [responsiblePersonId, setResponsiblePersonId] = useState('');
  const [engineers, setEngineers] = useState<Engineer[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiGet<Engineer[]>('/api/users?role=engineer')
      .then(setEngineers)
      .catch(() => setEngineers([]));
  }, []);

  async function handleSubmit(e: Event) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const selectedEngineer = engineers.find(eng => eng.id === Number(responsiblePersonId));
      await apiPost('/api/calibrations', {
        equipmentName,
        equipmentModel,
        calibrationDate,
        calibrationResult,
        deadline,
        responsiblePersonId: Number(responsiblePersonId),
        responsiblePersonName: selectedEngineer?.name || '',
      });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建失败');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={onClose}>
      <div class="bg-white rounded-lg shadow-xl w-full max-w-lg mx-4" onClick={(e) => e.stopPropagation()}>
        <div class="px-6 py-4 border-b border-slate-200">
          <h3 class="text-lg font-bold text-slate-800">新建校准单</h3>
        </div>

        <form onSubmit={handleSubmit} class="p-6 space-y-4">
          {error && (
            <div class="p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-600">{error}</div>
          )}

          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">设备名称</label>
            <input type="text" value={equipmentName} onInput={(e) => setEquipmentName((e.target as HTMLInputElement).value)} class="input-base" required />
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">设备型号</label>
            <input type="text" value={equipmentModel} onInput={(e) => setEquipmentModel((e.target as HTMLInputElement).value)} class="input-base" required />
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-medium text-slate-700 mb-1">校准日期</label>
              <input type="date" value={calibrationDate} onInput={(e) => setCalibrationDate((e.target as HTMLInputElement).value)} class="input-base" required />
            </div>
            <div>
              <label class="block text-sm font-medium text-slate-700 mb-1">截止日期</label>
              <input type="date" value={deadline} onInput={(e) => setDeadline((e.target as HTMLInputElement).value)} class="input-base" required />
            </div>
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">校准结果</label>
            <select value={calibrationResult} onChange={(e) => setCalibrationResult((e.target as HTMLSelectElement).value)} class="select-base w-full" required>
              <option value="">请选择</option>
              <option value="合格">合格</option>
              <option value="偏差">偏差</option>
              <option value="不合格">不合格</option>
              <option value="待校准">待校准</option>
            </select>
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">负责工程师</label>
            <select value={responsiblePersonId} onChange={(e) => setResponsiblePersonId((e.target as HTMLSelectElement).value)} class="select-base w-full" required>
              <option value="">请选择</option>
              {engineers.map((eng) => (
                <option key={eng.id} value={eng.id}>{eng.name}</option>
              ))}
            </select>
          </div>

          <div class="flex justify-end gap-2 pt-2">
            <button type="button" class="btn-secondary" onClick={onClose}>取消</button>
            <button type="submit" class="btn-primary" disabled={submitting}>
              {submitting ? '提交中...' : '提交'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
