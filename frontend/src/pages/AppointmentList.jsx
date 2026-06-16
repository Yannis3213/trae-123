import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { appointmentAPI, authAPI } from '../api';
import { showToast } from '../components/Toast';
import Modal from '../components/Modal';
import {
  STATUS_OPTIONS, STAGE_OPTIONS, WARNING_OPTIONS, QUEUE_ROLE_OPTIONS,
  canAssignAppointment, canAdvanceStage, canBatchAdvance,
  QUEUE_ROLE_NAMES, getUserRoleName
} from '../utils/constants';
import dayjs from 'dayjs';

export default function AppointmentList({ queueMode = false }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState([]);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [selectedAppointment, setSelectedAppointment] = useState(null);
  const [users, setUsers] = useState([]);
  const [batchTargetStage, setBatchTargetStage] = useState('');
  const [batchRemark, setBatchRemark] = useState('');
  const [batchLoading, setBatchLoading] = useState(false);

  const [filters, setFilters] = useState({
    status: searchParams.get('status') || '',
    stage: searchParams.get('stage') || '',
    queue_owner_role: '',
    warning_level: '',
    keyword: ''
  });

  useEffect(() => {
    loadData();
    if (canBatchAdvance(user)) {
      authAPI.getUsers().then(res => setUsers(res.data.users)).catch(console.error);
    }
  }, [queueMode]);

  const loadData = async () => {
    setLoading(true);
    try {
      const params = queueMode ? {} : filters;
      const res = queueMode
        ? await appointmentAPI.getMyQueue()
        : await appointmentAPI.getList(params);
      setAppointments(res.data.appointments);
    } catch (e) {
      showToast('加载失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleFilterChange = (key, value) => {
    const newFilters = { ...filters, [key]: value };
    setFilters(newFilters);
    if (value) {
      searchParams.set(key, value);
    } else {
      searchParams.delete(key);
    }
    setSearchParams(searchParams);
  };

  const handleSearch = () => {
    loadData();
  };

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(appointments.filter(a => a.status === '处理中').map(a => a.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelect = (id, checked) => {
    if (checked) {
      setSelectedIds([...selectedIds, id]);
    } else {
      setSelectedIds(selectedIds.filter(i => i !== id));
    }
  };

  const handleBatchAdvance = async () => {
    if (!batchTargetStage) {
      showToast('请选择目标阶段', 'warning');
      return;
    }
    setBatchLoading(true);
    try {
      const res = await appointmentAPI.batchAdvance({
        ids: selectedIds,
        target_stage: batchTargetStage,
        remark: batchRemark
      });
      const { success, failed } = res.data.results;
      showToast(`批量推进完成：成功 ${success.length} 条，失败 ${failed.length} 条`, success.length > 0 ? 'success' : 'error');
      if (failed.length > 0) {
        console.log('失败详情:', failed);
      }
      setShowBatchModal(false);
      setSelectedIds([]);
      loadData();
    } catch (e) {
      showToast(e.response?.data?.error || '批量推进失败', 'error');
    } finally {
      setBatchLoading(false);
    }
  };

  const handleAssign = async () => {
    const { queue_role, handler_id, remark } = selectedAppointment;
    try {
      await appointmentAPI.assign(selectedAppointment.id, { queue_role, handler_id, remark });
      showToast('派发成功', 'success');
      setShowAssignModal(false);
      setSelectedAppointment(null);
      loadData();
    } catch (e) {
      showToast(e.response?.data?.error || '派发失败', 'error');
    }
  };

  const openAssignModal = (apt) => {
    setSelectedAppointment({ ...apt, queue_role: 'car_consultant', handler_id: '', remark: '' });
    setShowAssignModal(true);
  };

  const availableBatchStages = useMemo(() => {
    const selected = appointments.filter(a => selectedIds.includes(a.id));
    if (selected.length === 0) return [];
    const stages = ['看车预约', '客户确认', '成交跟进'];
    const maxStage = Math.max(...selected.map(a => stages.indexOf(a.stage)));
    return stages.slice(maxStage + 1).map(s => ({ value: s, label: s }));
  }, [selectedIds, appointments]);

  const pageTitle = queueMode ? `我的队列 - ${getUserRoleName(user)}` : '预约单列表';

  return (
    <div>
      <div className="page-header">
        <h2 className="page-title">{pageTitle}</h2>
        {!queueMode && user?.role === 'registrar' && (
          <button className="primary" onClick={() => navigate('/appointments/new')}>
            ➕ 新建预约单
          </button>
        )}
      </div>

      {!queueMode && (
        <div className="card">
          <div className="filters">
            <div className="filter-group">
              <label>状态：</label>
              <select value={filters.status} onChange={e => handleFilterChange('status', e.target.value)}>
                <option value="">全部</option>
                {STATUS_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </select>
            </div>
            <div className="filter-group">
              <label>阶段：</label>
              <select value={filters.stage} onChange={e => handleFilterChange('stage', e.target.value)}>
                <option value="">全部</option>
                {STAGE_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </select>
            </div>
            {user?.role === 'auditor' && !user?.queue_role && (
              <div className="filter-group">
                <label>队列：</label>
                <select value={filters.queue_owner_role} onChange={e => handleFilterChange('queue_owner_role', e.target.value)}>
                  <option value="">全部</option>
                  {QUEUE_ROLE_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                </select>
              </div>
            )}
            <div className="filter-group">
              <label>预警：</label>
              <select value={filters.warning_level} onChange={e => handleFilterChange('warning_level', e.target.value)}>
                <option value="">全部</option>
                {WARNING_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </select>
            </div>
            <div className="filter-group">
              <input
                type="text"
                placeholder="搜索单号/客户/车型"
                value={filters.keyword}
                onChange={e => handleFilterChange('keyword', e.target.value)}
                style={{ width: 200 }}
              />
            </div>
            <button className="primary" onClick={handleSearch}>🔍 查询</button>
            <button className="default" onClick={() => {
              setFilters({ status: '', stage: '', queue_owner_role: '', warning_level: '', keyword: '' });
              setSearchParams({});
              loadData();
            }}>重置</button>
          </div>
        </div>
      )}

      {!queueMode && canBatchAdvance(user) && selectedIds.length > 0 && (
        <div className="batch-actions">
          <span>已选择 {selectedIds.length} 条记录</span>
          <button className="primary" onClick={() => setShowBatchModal(true)}>批量推进</button>
          <button className="default" onClick={() => setSelectedIds([])}>取消选择</button>
        </div>
      )}

      <div className="card">
        {loading ? (
          <div className="empty-state">加载中...</div>
        ) : appointments.length === 0 ? (
          <div className="empty-state">暂无数据</div>
        ) : (
          <table>
            <thead>
              <tr>
                {!queueMode && canBatchAdvance(user) && (
                  <th style={{ width: 40 }}>
                    <input
                      type="checkbox"
                      className="checkbox"
                      checked={selectedIds.length === appointments.filter(a => a.status === '处理中').length && appointments.length > 0}
                      onChange={handleSelectAll}
                    />
                  </th>
                )}
                <th>预约单号</th>
                <th>客户</th>
                <th>联系电话</th>
                <th>车型</th>
                <th>看车日期</th>
                <th>状态</th>
                <th>阶段</th>
                {!queueMode && <th>处理队列</th>}
                <th>预警</th>
                <th>到期日</th>
                <th>当前处理人</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {appointments.map(apt => (
                <tr key={apt.id}>
                  {!queueMode && canBatchAdvance(user) && (
                    <td>
                      {apt.status === '处理中' && (
                        <input
                          type="checkbox"
                          className="checkbox"
                          checked={selectedIds.includes(apt.id)}
                          onChange={e => handleSelect(apt.id, e.target.checked)}
                        />
                      )}
                    </td>
                  )}
                  <td><span className="row-link" onClick={() => navigate(`/appointments/${apt.id}`)}>{apt.appointment_no}</span></td>
                  <td>{apt.customer_name}</td>
                  <td>{apt.customer_phone}</td>
                  <td>{apt.car_model}</td>
                  <td>{dayjs(apt.viewing_date).format('YYYY-MM-DD')}</td>
                  <td><span className="badge badge-status">{apt.status}</span></td>
                  <td><span className="badge badge-stage">{apt.stage}</span></td>
                  {!queueMode && (
                    <td>
                      {apt.queue_owner_role && (
                        <span className="badge badge-queue">{QUEUE_ROLE_NAMES[apt.queue_owner_role]}</span>
                      )}
                    </td>
                  )}
                  <td>
                    <span className={`badge badge-warning-${apt.warning_level === '正常' ? 'normal' : apt.warning_level === '临期' ? 'approaching' : 'overdue'}`}>
                      {apt.warning_level}
                    </span>
                    {apt.exception_count > 0 && (
                      <span style={{ marginLeft: 4, color: '#ff4d4f', fontSize: 12 }}>⚠{apt.exception_count}</span>
                    )}
                  </td>
                  <td style={{ color: apt.warning_level === '逾期' ? '#ff4d4f' : apt.warning_level === '临期' ? '#faad14' : 'inherit' }}>
                    {dayjs(apt.due_date).format('YYYY-MM-DD')}
                  </td>
                  <td>{apt.handler_name || (apt.auditor_name ? `${apt.auditor_name}(审核)` : '未分配')}</td>
                  <td>
                    <div className="btn-group">
                      <button className="default" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => navigate(`/appointments/${apt.id}`)}>
                        详情
                      </button>
                      {canAssignAppointment(user, apt) && (
                        <button className="primary" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => openAssignModal(apt)}>
                          派发
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showAssignModal && selectedAppointment && (
        <Modal
          title={`派发预约单 - ${selectedAppointment.appointment_no}`}
          onClose={() => { setShowAssignModal(false); setSelectedAppointment(null); }}
          footer={
            <>
              <button className="default" onClick={() => { setShowAssignModal(false); setSelectedAppointment(null); }}>取消</button>
              <button className="primary" onClick={handleAssign}>确认派发</button>
            </>
          }
        >
          <div style={{ display: 'grid', gap: '16px' }}>
            <div className="form-group">
              <label>派发队列</label>
              <select
                value={selectedAppointment.queue_role}
                onChange={e => setSelectedAppointment({ ...selectedAppointment, queue_role: e.target.value, handler_id: '' })}
              >
                {QUEUE_ROLE_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>指定处理人（可选）</label>
              <select
                value={selectedAppointment.handler_id}
                onChange={e => setSelectedAppointment({ ...selectedAppointment, handler_id: e.target.value })}
              >
                <option value="">自动分配</option>
                {users.filter(u => u.queue_role === selectedAppointment.queue_role).map(u => (
                  <option key={u.id} value={u.id}>{u.name} - {QUEUE_ROLE_NAMES[u.queue_role]}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>备注</label>
              <textarea
                rows={3}
                value={selectedAppointment.remark}
                onChange={e => setSelectedAppointment({ ...selectedAppointment, remark: e.target.value })}
                placeholder="请输入派发备注"
              />
            </div>
          </div>
        </Modal>
      )}

      {showBatchModal && (
        <Modal
          title="批量推进"
          onClose={() => { setShowBatchModal(false); setBatchTargetStage(''); setBatchRemark(''); }}
          footer={
            <>
              <button className="default" onClick={() => { setShowBatchModal(false); setBatchTargetStage(''); setBatchRemark(''); }}>取消</button>
              <button className="primary" onClick={handleBatchAdvance} disabled={batchLoading || !batchTargetStage}>
                {batchLoading ? '推进中...' : '确认推进'}
              </button>
            </>
          }
        >
          <div style={{ display: 'grid', gap: '16px' }}>
            <p style={{ fontSize: 13, color: '#595959' }}>
              已选择 <strong style={{ color: '#1677ff' }}>{selectedIds.length}</strong> 条记录进行批量推进
            </p>
            <div className="form-group">
              <label>目标阶段</label>
              <select value={batchTargetStage} onChange={e => setBatchTargetStage(e.target.value)}>
                <option value="">请选择目标阶段</option>
                {availableBatchStages.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>备注</label>
              <textarea
                rows={3}
                value={batchRemark}
                onChange={e => setBatchRemark(e.target.value)}
                placeholder="请输入批量推进备注"
              />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
