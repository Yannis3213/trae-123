import { useState } from 'react';
import { useNavigate, Link } from '@remix-run/react';
import Layout from '~/components/Layout';
import { useAuth } from '~/context/auth';
import { api } from '~/utils/api';

export default function NewAnalysis() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [formData, setFormData] = useState({
    station_name: '',
    month: new Date().toISOString().slice(0, 7),
    power_generation: '',
    theoretical_power: '',
    abnormal_loss: '',
    comment: '',
    deadline_days: '5',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || currentUser.role !== 'inspector') {
      setError('只有站点巡检员可以登记录入发电分析单');
      return;
    }
    if (!formData.station_name || !formData.month || !formData.power_generation || !formData.theoretical_power) {
      setError('请填写所有必填项');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await api.createAnalysis({
        station_name: formData.station_name,
        month: formData.month,
        power_generation: parseFloat(formData.power_generation),
        theoretical_power: parseFloat(formData.theoretical_power),
        abnormal_loss: formData.abnormal_loss ? parseFloat(formData.abnormal_loss) : undefined,
        comment: formData.comment || undefined,
        deadline_days: parseInt(formData.deadline_days) || undefined,
      });
      navigate(`/analyses/${(result as any).analysis.id}`);
    } catch (err: any) {
      setError(err.message || '创建失败');
    } finally {
      setLoading(false);
    }
  };

  const calcEfficiency = () => {
    const actual = parseFloat(formData.power_generation) || 0;
    const theoretical = parseFloat(formData.theoretical_power) || 0;
    if (theoretical === 0) return '0.00';
    return ((actual / theoretical) * 100).toFixed(2);
  };

  if (!currentUser) {
    return null;
  }

  return (
    <Layout>
      <div className="breadcrumb">
        <Link to="/analyses" className="text-gray-500 hover:text-green-600">
          发电分析单列表
        </Link>
        <span>/</span>
        <span className="font-medium text-gray-900">发电分析单登记</span>
      </div>

      {error && (
        <div className="alert alert-error">
          {error}
          <button onClick={() => setError('')} className="float-right text-red-600 hover:text-red-800">
            ×
          </button>
        </div>
      )}

      {currentUser.role !== 'inspector' ? (
        <div className="card p-8 text-center">
          <div className="text-red-600 font-medium mb-2">权限不足</div>
          <div className="text-gray-500">只有站点巡检员可以登记录入发电分析单</div>
        </div>
      ) : (
        <div className="card p-6">
          <h1 className="text-xl font-bold text-gray-900 mb-6">发电分析单登记</h1>
          <form onSubmit={handleSubmit} className="max-w-2xl">
            <div className="grid grid-cols-2 gap-4 mb-4">
              <div>
                <label className="label">
                  站点名称 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  className="input"
                  placeholder="请输入站点名称"
                  value={formData.station_name}
                  onChange={(e) => setFormData({ ...formData, station_name: e.target.value })}
                />
              </div>
              <div>
                <label className="label">
                  统计月份 <span className="text-red-500">*</span>
                </label>
                <input
                  type="month"
                  className="input"
                  value={formData.month}
                  onChange={(e) => setFormData({ ...formData, month: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-4">
              <div>
                <label className="label">
                  实际发电量 (kWh) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  placeholder="请输入实际发电量"
                  value={formData.power_generation}
                  onChange={(e) => setFormData({ ...formData, power_generation: e.target.value })}
                />
              </div>
              <div>
                <label className="label">
                  理论发电量 (kWh) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  placeholder="请输入理论发电量"
                  value={formData.theoretical_power}
                  onChange={(e) => setFormData({ ...formData, theoretical_power: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-4">
              <div>
                <label className="label">发电效率 (%)</label>
                <div className="input bg-gray-50 text-gray-500">{calcEfficiency()}%</div>
              </div>
              <div>
                <label className="label">异常损失 (kWh)</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  placeholder="请输入异常损失"
                  value={formData.abnormal_loss}
                  onChange={(e) => setFormData({ ...formData, abnormal_loss: e.target.value })}
                />
              </div>
            </div>

            <div className="mb-4">
              <label className="label">办理期限（天）</label>
              <input
                type="number"
                min="1"
                className="input"
                value={formData.deadline_days}
                onChange={(e) => setFormData({ ...formData, deadline_days: e.target.value })}
              />
              <div className="text-xs text-gray-500 mt-1">
                设置该单据的办理截止日期，从今日起计算
              </div>
            </div>

            <div className="mb-6">
              <label className="label">登记备注</label>
              <textarea
                className="input"
                rows={3}
                placeholder="请输入登记备注（可选）"
                value={formData.comment}
                onChange={(e) => setFormData({ ...formData, comment: e.target.value })}
              />
            </div>

            <div className="flex space-x-3">
              <button
                type="button"
                onClick={() => navigate('/analyses')}
                className="btn btn-secondary"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary"
              >
                {loading ? '提交中...' : '保存并提交登记'}
              </button>
            </div>
          </form>
        </div>
      )}
    </Layout>
  );
}
