import React, { useState, useEffect, useMemo } from 'react';
import {
  request,
  STATUS_LABELS,
  STATUS_COLORS,
  PRIORITY_LABELS,
  PRIORITY_COLORS,
  BUSINESS_LINE_LABELS,
  BUSINESS_LINE_COLORS,
  ROLE_LABELS
} from '../utils/api';

interface AvailableAction {
  key: string;
  label: string;
  next_status: string;
  next_status_text: string;
}

interface FormItem {
  id: number;
  form_no: string;
  patient_name: string;
  from_department: string;
  to_department: string;
  consultation_type: string;
  priority: string;
  priority_text: string;
  status: string;
  status_text: string;
  business_line: string;
  business_line_text: string;
  deadline: string;
  requester_name: string;
  current_handler: string;
  current_handler_name: string;
  exception_reason: string;
  evidence_files: string[];
  created_at: string;
  available_actions: AvailableAction[];
  can_quick_action: boolean;
}

interface StatsData {
  total: number;
  pending: number;
  accepted: number;
  verified: number;
  passed: number;
  rejected: number;
  emergency: number;
  urgent: number;
  exception_count: number;
  byBusinessLine: { key: string; label: string; count: number }[];
  queue_label: string;
}

interface ListPageProps {
  user: any;
  onViewDetail: (id: number) => void;
  onLogout: () => void;
}

export default function ListPage({ user, onViewDetail, onLogout }: ListPageProps) {
  const [list, setList] = useState<FormItem[]>([]);
  const [stats, setStats] = useState<StatsData | null>(null);
  const [total, setTotal] = useState(0);
  const [queueLabel, setQueueLabel] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [departments, setDepartments] = useState<{ id: number; name: string }[]>([]);
  const [handlers, setHandlers] = useState<{ name: string }[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [batchResult, setBatchResult] = useState<any>(null);
  const [toast, setToast] = useState<string>('');

  const [filters, setFilters] = useState({
    status: '',
    priority: '',
    handler: '',
    deadline_from: '',
    deadline_to: '',
    businessLine: '',
    keyword: ''
  });

  const [showCreate, setShowCreate] = useState(false);
  const [newForm, setNewForm] = useState({
    patient_name: '',
    patient_gender: '男',
    patient_age: '',
    patient_id_no: '',
    patient_bed_no: '',
    from_department: '',
    to_department: '',
    consultation_type: '普通会诊',
    priority: 'normal',
    deadline: '',
    chief_complaint: '',
    present_illness: '',
    past_history: '',
    examination: '',
    diagnosis: '',
    consultation_purpose: '',
    exception_reason: ''
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams();
      query.append('page', String(page));
      query.append('pageSize', String(pageSize));
      Object.entries(filters).forEach(([k, v]) => {
        if (v) query.append(k, v);
      });
      const data = await request<any>(`/api/consultation/list?${query.toString()}`);
      setList(data.list);
      setTotal(data.total);
      setQueueLabel(data.queue_label);
      setSelectedIds(prev => {
        const next = new Set<number>();
        data.list.forEach((item: FormItem) => {
          if (prev.has(item.id)) next.add(item.id);
        });
        return next;
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    const data = await request<any>('/api/consultation/statistics');
    setStats(data);
  };

  const fetchOptions = async () => {
    const [depts, hs] = await Promise.all([
      request<any>('/api/consultation/departments'),
      request<any>('/api/consultation/handlers')
    ]);
    setDepartments(depts);
    setHandlers(hs);
  };

  useEffect(() => {
    fetchData();
    fetchStats();
    fetchOptions();
  }, [page, filters]);

  const refreshAll = () => {
    fetchData();
    fetchStats();
  };

  const handleFilterChange = (key: string, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPage(1);
    setSelectedIds(new Set());
  };

  const resetFilters = () => {
    setFilters({
      status: '',
      priority: '',
      handler: '',
      deadline_from: '',
      deadline_to: '',
      businessLine: '',
      keyword: ''
    });
    setPage(1);
    setSelectedIds(new Set());
  };

  const handleQuickAction = async (form: FormItem, action: AvailableAction) => {
    if (!confirm(`确定对【${form.form_no}】执行「${action.label}」操作吗？`)) return;
    try {
      await request(`/api/consultation/status/${form.id}`, {
        method: 'POST',
        body: { action: action.key, remark: `快捷操作：${action.label}` }
      });
      showToast(`【${form.form_no}】${action.label} 成功`);
      refreshAll();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleCreate = async () => {
    if (!newForm.patient_name || !newForm.from_department || !newForm.to_department || !newForm.consultation_purpose) {
      alert('请填写必填项：患者姓名、申请科室、会诊科室、会诊目的');
      return;
    }
    try {
      await request('/api/consultation/create', {
        method: 'POST',
        body: { ...newForm, patient_age: Number(newForm.patient_age) || 0 }
      });
      alert('会诊申请单创建成功');
      setShowCreate(false);
      setNewForm({
        patient_name: '', patient_gender: '男', patient_age: '', patient_id_no: '', patient_bed_no: '',
        from_department: '', to_department: '', consultation_type: '普通会诊', priority: 'normal',
        deadline: '', chief_complaint: '', present_illness: '', past_history: '', examination: '',
        diagnosis: '', consultation_purpose: '', exception_reason: ''
      });
      refreshAll();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === list.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(list.map(i => i.id)));
    }
  };

  const selectedItems = useMemo(
    () => list.filter(i => selectedIds.has(i.id)),
    [list, selectedIds]
  );

  const availableBatchActions = useMemo(() => {
    if (selectedItems.length === 0) return [] as AvailableAction[];
    const firstKeys = new Set(selectedItems[0].available_actions.map(a => a.key));
    selectedItems.slice(1).forEach(item => {
      const keys = new Set(item.available_actions.map(a => a.key));
      [...firstKeys].forEach(k => {
        if (!keys.has(k)) firstKeys.delete(k);
      });
    });
    return selectedItems[0].available_actions.filter(a => firstKeys.has(a.key));
  }, [selectedItems]);

  const handleBatchAction = async (action: AvailableAction) => {
    if (!confirm(`确定对选中的 ${selectedItems.length} 张单据批量执行「${action.label}」吗？`)) return;
    try {
      const data = await request('/api/consultation/batch-status', {
        method: 'POST',
        body: {
          ids: Array.from(selectedIds),
          action: action.key,
          remark: `批量操作：${action.label}`
        }
      });
      setBatchResult(data);
      setSelectedIds(new Set());
      refreshAll();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div style={styles.headerLeft}>
          <span style={styles.logo}>🏥</span>
          <div>
            <div style={styles.systemTitle}>三甲医院医务部</div>
            <div style={styles.systemSub}>历史记录追溯会诊申请单系统</div>
          </div>
          {queueLabel && (
            <div style={styles.queueBadge}>
              <span style={styles.queueIcon}>📂</span>
              当前队列：<b>{queueLabel}</b>
              <span style={styles.queueRole}>（{ROLE_LABELS[user.role]}）</span>
            </div>
          )}
        </div>
        <div style={styles.headerRight}>
          <div style={styles.userInfo}>
            <span style={styles.userAvatar}>{user.name?.charAt(0)}</span>
            <div>
              <div style={styles.userName}>{user.name}</div>
              <div style={styles.userRole}>{ROLE_LABELS[user.role]} · {user.department}</div>
            </div>
          </div>
          <button onClick={onLogout} style={styles.logoutBtn}>退出登录</button>
        </div>
      </header>

      <div style={styles.body}>
        {stats && (
          <div style={styles.statsRow}>
            <StatCard label="队列总数" value={stats.total} color="#0066cc" icon="📋" sub={stats.queue_label} />
            <StatCard label="待接单" value={stats.pending} color="#ff9500" icon="⏳" />
            <StatCard label="已接单" value={stats.accepted} color="#007aff" icon="🔄" />
            <StatCard label="核验通过" value={stats.verified} color="#34c759" icon="✅" />
            <StatCard label="已归档" value={stats.passed} color="#5856d6" icon="📦" />
            <StatCard label="急会诊" value={stats.emergency} color="#ff3b30" icon="🚨" />
            <StatCard label="异常标记" value={stats.exception_count} color="#af52de" icon="⚠️" />
          </div>
        )}

        {stats && (
          <div style={styles.businessLineBar}>
            <div style={styles.businessLineTitle}>业务线进度：</div>
            <div style={styles.businessLineGroups}>
              {stats.byBusinessLine.map(item => (
                <div key={item.key} style={styles.businessLineItem}>
                  <span style={{ ...styles.businessLineTag, background: BUSINESS_LINE_COLORS[item.key] }}>
                    {item.label}
                  </span>
                  <span style={styles.businessLineCount}>{item.count} 单</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={styles.filterCard}>
          <div style={styles.filterRow}>
            <div style={styles.filterItem}>
              <label style={styles.filterLabel}>关键词</label>
              <input
                type="text"
                value={filters.keyword}
                onChange={e => handleFilterChange('keyword', e.target.value)}
                placeholder="单据号/患者/科室"
                style={styles.filterInput}
              />
            </div>
            <div style={styles.filterItem}>
              <label style={styles.filterLabel}>状态</label>
              <select
                value={filters.status}
                onChange={e => handleFilterChange('status', e.target.value)}
                style={styles.filterSelect}
              >
                <option value="">全部</option>
                {Object.entries(STATUS_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
            <div style={styles.filterItem}>
              <label style={styles.filterLabel}>优先级</label>
              <select
                value={filters.priority}
                onChange={e => handleFilterChange('priority', e.target.value)}
                style={styles.filterSelect}
              >
                <option value="">全部</option>
                {Object.entries(PRIORITY_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
            <div style={styles.filterItem}>
              <label style={styles.filterLabel}>责任人</label>
              <select
                value={filters.handler}
                onChange={e => handleFilterChange('handler', e.target.value)}
                style={styles.filterSelect}
              >
                <option value="">全部</option>
                {handlers.map(h => (
                  <option key={h.name} value={h.name}>{h.name}</option>
                ))}
              </select>
            </div>
            <div style={styles.filterItem}>
              <label style={styles.filterLabel}>业务线</label>
              <select
                value={filters.businessLine}
                onChange={e => handleFilterChange('businessLine', e.target.value)}
                style={styles.filterSelect}
              >
                <option value="">全部</option>
                {Object.entries(BUSINESS_LINE_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
          </div>
          <div style={styles.filterRow}>
            <div style={styles.filterItem}>
              <label style={styles.filterLabel}>截止时间从</label>
              <input
                type="date"
                value={filters.deadline_from}
                onChange={e => handleFilterChange('deadline_from', e.target.value)}
                style={styles.filterInput}
              />
            </div>
            <div style={styles.filterItem}>
              <label style={styles.filterLabel}>至</label>
              <input
                type="date"
                value={filters.deadline_to}
                onChange={e => handleFilterChange('deadline_to', e.target.value)}
                style={styles.filterInput}
              />
            </div>
            <div style={{ ...styles.filterItem, marginLeft: 'auto' }}>
              <button onClick={resetFilters} style={styles.resetBtn}>重置</button>
              {user.role === 'dept_secretary' && (
                <button onClick={() => setShowCreate(true)} style={styles.createBtn}>+ 发起会诊申请</button>
              )}
            </div>
          </div>
        </div>

        {/* Batch Action Bar */}
        {selectedIds.size > 0 && (
          <div style={styles.batchBar}>
            <div style={styles.batchBarLeft}>
              <span style={styles.batchCount}>已选 {selectedIds.size} 张单据</span>
              {availableBatchActions.length > 0 ? (
                <>
                  <span style={styles.batchSep}>批量操作：</span>
                  {availableBatchActions.map(a => (
                    <button
                      key={a.key}
                      onClick={() => handleBatchAction(a)}
                      style={{
                        ...styles.batchActionBtn,
                        background:
                          a.key === 'verify_pass' ? '#34c759' :
                          a.key === 'archive_pass' ? '#5856d6' : '#007aff',
                        color: '#fff'
                      }}
                    >
                      {a.label}（{selectedItems.length}）
                    </button>
                  ))}
                </>
              ) : (
                <span style={styles.batchTip}>所选单据无可执行的统一批量操作（当前角色无权限或状态不同）</span>
              )}
            </div>
            <button onClick={() => setSelectedIds(new Set())} style={styles.cancelSelectBtn}>
              取消选择
            </button>
          </div>
        )}

        <div style={styles.tableCard}>
          <div style={styles.tableHeader}>
            <div style={styles.tableHeaderLeft}>
              <input
                type="checkbox"
                checked={list.length > 0 && selectedIds.size === list.length}
                onChange={toggleSelectAll}
                style={styles.selectAllCheckbox}
              />
              <span style={styles.tableTitle}>会诊申请单列表</span>
            </div>
            <span style={styles.tableCount}>共 {total} 条记录</span>
          </div>
          <table style={styles.table}>
            <thead>
              <tr style={styles.tableHeadRow}>
                <th style={{ ...styles.th, width: '42px', padding: '8px 12px' }}>
                </th>
                <th style={styles.th}>单据号</th>
                <th style={styles.th}>患者信息</th>
                <th style={styles.th}>会诊信息</th>
                <th style={styles.th}>优先级</th>
                <th style={styles.th}>业务线</th>
                <th style={styles.th}>状态</th>
                <th style={styles.th}>责任人/处理人</th>
                <th style={styles.th}>截止时间</th>
                <th style={styles.th}>异常/证据</th>
                <th style={styles.th}>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={11} style={styles.loadingCell}>加载中...</td></tr>
              ) : list.length === 0 ? (
                <tr><td colSpan={11} style={styles.emptyCell}>当前队列为空</td></tr>
              ) : (
                list.map(item => (
                  <tr key={item.id} style={{
                    ...styles.tableRow,
                    ...(selectedIds.has(item.id) ? styles.tableRowSelected : {}),
                    ...(item.exception_reason ? styles.tableRowException : {})
                  }}>
                    <td style={{ padding: '12px 12px' }}>
                      <input
                        type="checkbox"
                        checked={selectedIds.has(item.id)}
                        onChange={() => toggleSelect(item.id)}
                        style={styles.rowCheckbox}
                      />
                    </td>
                    <td style={styles.td}>
                      <div style={styles.formNo}>{item.form_no}</div>
                      <div style={styles.subText}>{item.created_at?.substring(0, 16)}</div>
                    </td>
                    <td style={styles.td}>
                      <div style={styles.patientName}>{item.patient_name}</div>
                      <div style={styles.subText}>{item.from_department}</div>
                    </td>
                    <td style={styles.td}>
                      <div>{item.consultation_type}</div>
                      <div style={styles.subText}>→ {item.to_department}</div>
                    </td>
                    <td style={styles.td}>
                      <span style={{
                        padding: '3px 10px',
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: '#fff',
                        background: PRIORITY_COLORS[item.priority]
                      }}>{item.priority_text || PRIORITY_LABELS[item.priority]}</span>
                    </td>
                    <td style={styles.td}>
                      <span style={{
                        padding: '3px 10px',
                        borderRadius: '4px',
                        fontSize: '12px',
                        color: '#fff',
                        background: BUSINESS_LINE_COLORS[item.business_line]
                      }}>{item.business_line_text || BUSINESS_LINE_LABELS[item.business_line]}</span>
                    </td>
                    <td style={styles.td}>
                      {(() => {
                        const isDirectorAccepted = item.status === 'accepted' && item.current_handler === 'medical_director';
                        const displayStatus = isDirectorAccepted ? '主任处理中' : (item.status_text || STATUS_LABELS[item.status]);
                        const displayColor = isDirectorAccepted ? '#5856d6' : STATUS_COLORS[item.status];
                        return (
                          <span style={{
                            padding: '4px 12px',
                            borderRadius: '4px',
                            fontSize: '13px',
                            color: '#fff',
                            background: displayColor
                          }}>{displayStatus}</span>
                        );
                      })()}
                    </td>
                    <td style={styles.td}>
                      <div style={{ fontSize: '13px' }}>申请：{item.requester_name}</div>
                      {item.current_handler_name && (
                        <div style={styles.subText}>处理：{item.current_handler_name}</div>
                      )}
                    </td>
                    <td style={styles.td}>
                      <div style={{
                        fontSize: '13px',
                        color:
                          !item.deadline ? '#999' :
                          new Date(item.deadline) < new Date() ? '#ff3b30' : '#333',
                        fontWeight: new Date(item.deadline) < new Date() ? 500 : 400
                      }}>
                        {item.deadline ? item.deadline.substring(0, 16) : '-'}
                      </div>
                    </td>
                    <td style={styles.td}>
                      {item.exception_reason && (
                        <div style={{
                          ...styles.exceptionTag,
                          title: item.exception_reason
                        }}>异常</div>
                      )}
                      {item.evidence_files && item.evidence_files.length > 0 && (
                        <div style={styles.evidenceTag}>证据 {item.evidence_files.length}</div>
                      )}
                      {!item.exception_reason && (!item.evidence_files || item.evidence_files.length === 0) && (
                        <span style={styles.subText}>-</span>
                      )}
                    </td>
                    <td style={styles.td}>
                      <div style={styles.opsCell}>
                        <button onClick={() => onViewDetail(item.id)} style={styles.viewBtn}>查看详情</button>
                        {item.available_actions?.map(a => (
                          <button
                            key={a.key}
                            onClick={() => handleQuickAction(item, a)}
                            style={{
                              ...styles.quickBtn,
                              background:
                                a.key === 'verify_pass' ? '#34c759' :
                                a.key === 'archive_pass' ? '#5856d6' : '#007aff',
                              color: '#fff'
                            }}
                          >
                            {a.label}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <div style={styles.pagination}>
            <button
              onClick={() => { setPage(p => Math.max(1, p - 1)); setSelectedIds(new Set()); }}
              disabled={page === 1}
              style={styles.pageBtn}
            >上一页</button>
            <span style={styles.pageInfo}>第 {page} / {totalPages || 1} 页</span>
            <button
              onClick={() => { setPage(p => Math.min(totalPages || 1, p + 1)); setSelectedIds(new Set()); }}
              disabled={page >= totalPages}
              style={styles.pageBtn}
            >下一页</button>
          </div>
        </div>
      </div>

      {toast && <div style={styles.toast}>{toast}</div>}

      {/* Create Modal */}
      {showCreate && (
        <div style={styles.modalOverlay} onClick={() => setShowCreate(false)}>
          <div style={styles.modalContent} onClick={e => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <span>发起会诊申请</span>
              <button onClick={() => setShowCreate(false)} style={styles.modalClose}>×</button>
            </div>
            <div style={styles.modalBody}>
              <div style={styles.formSectionTitle}>患者基本信息</div>
              <div style={styles.formGrid3}>
                <FormField label="患者姓名 *" value={newForm.patient_name} onChange={v => setNewForm(s => ({ ...s, patient_name: v }))} />
                <div style={styles.formField}>
                  <label style={styles.formLabel}>性别</label>
                  <select value={newForm.patient_gender} onChange={e => setNewForm(s => ({ ...s, patient_gender: e.target.value }))} style={styles.formInput}>
                    <option value="男">男</option>
                    <option value="女">女</option>
                  </select>
                </div>
                <FormField label="年龄" type="number" value={newForm.patient_age} onChange={v => setNewForm(s => ({ ...s, patient_age: v }))} />
              </div>
              <div style={styles.formGrid3}>
                <FormField label="身份证号" value={newForm.patient_id_no} onChange={v => setNewForm(s => ({ ...s, patient_id_no: v }))} />
                <FormField label="床号" value={newForm.patient_bed_no} onChange={v => setNewForm(s => ({ ...s, patient_bed_no: v }))} />
                <div style={styles.formField}>
                  <label style={styles.formLabel}>优先级</label>
                  <select value={newForm.priority} onChange={e => setNewForm(s => ({ ...s, priority: e.target.value }))} style={styles.formInput}>
                    {Object.entries(PRIORITY_LABELS).map(([v, l]) => (
                      <option key={v} value={v}>{l}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={styles.formSectionTitle}>会诊信息</div>
              <div style={styles.formGrid3}>
                <div style={styles.formField}>
                  <label style={styles.formLabel}>申请科室 *</label>
                  <select value={newForm.from_department} onChange={e => setNewForm(s => ({ ...s, from_department: e.target.value }))} style={styles.formInput}>
                    <option value="">请选择</option>
                    {departments.map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
                  </select>
                </div>
                <div style={styles.formField}>
                  <label style={styles.formLabel}>会诊科室 *</label>
                  <select value={newForm.to_department} onChange={e => setNewForm(s => ({ ...s, to_department: e.target.value }))} style={styles.formInput}>
                    <option value="">请选择</option>
                    {departments.map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
                  </select>
                </div>
                <div style={styles.formField}>
                  <label style={styles.formLabel}>会诊类型</label>
                  <select value={newForm.consultation_type} onChange={e => setNewForm(s => ({ ...s, consultation_type: e.target.value }))} style={styles.formInput}>
                    <option value="普通会诊">普通会诊</option>
                    <option value="急会诊">急会诊</option>
                    <option value="病理会诊">病理会诊</option>
                    <option value="影像会诊">影像会诊</option>
                    <option value="多学科会诊">多学科会诊</option>
                  </select>
                </div>
              </div>
              <div style={styles.formGrid2}>
                <FormField label="截止时间" type="datetime-local" value={newForm.deadline} onChange={v => setNewForm(s => ({ ...s, deadline: v }))} />
                <FormField label="异常原因" value={newForm.exception_reason} onChange={v => setNewForm(s => ({ ...s, exception_reason: v }))} />
              </div>

              <div style={styles.formSectionTitle}>病情信息</div>
              <FormField label="主诉" value={newForm.chief_complaint} onChange={v => setNewForm(s => ({ ...s, chief_complaint: v }))} textarea />
              <FormField label="现病史" value={newForm.present_illness} onChange={v => setNewForm(s => ({ ...s, present_illness: v }))} textarea />
              <div style={styles.formGrid2}>
                <FormField label="既往史" value={newForm.past_history} onChange={v => setNewForm(s => ({ ...s, past_history: v }))} textarea />
                <FormField label="查体" value={newForm.examination} onChange={v => setNewForm(s => ({ ...s, examination: v }))} textarea />
              </div>
              <FormField label="初步诊断" value={newForm.diagnosis} onChange={v => setNewForm(s => ({ ...s, diagnosis: v }))} />
              <FormField label="会诊目的 *" value={newForm.consultation_purpose} onChange={v => setNewForm(s => ({ ...s, consultation_purpose: v }))} textarea />
            </div>
            <div style={styles.modalFooter}>
              <button onClick={() => setShowCreate(false)} style={styles.cancelBtn}>取消</button>
              <button onClick={handleCreate} style={styles.confirmBtn}>提交申请</button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Result Modal */}
      {batchResult && (
        <div style={styles.modalOverlay} onClick={() => setBatchResult(null)}>
          <div style={{ ...styles.modalContent, maxWidth: '720px' }} onClick={e => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <span>批量操作结果（{batchResult.total} 张单据）</span>
              <button onClick={() => setBatchResult(null)} style={styles.modalClose}>×</button>
            </div>
            <div style={styles.modalBody}>
              <div style={styles.batchSummary}>
                <div style={{ ...styles.batchSummaryItem, color: '#34c759' }}>
                  ✅ 成功：<b>{batchResult.success_count}</b>
                </div>
                <div style={{ ...styles.batchSummaryItem, color: '#ff3b30' }}>
                  ❌ 失败：<b>{batchResult.failed_count}</b>
                </div>
              </div>

              {batchResult.success.length > 0 && (
                <>
                  <div style={styles.batchSubTitle}>成功明细（回到单据粒度）</div>
                  <div style={styles.batchList}>
                    {batchResult.success.map((s: any) => (
                      <div key={s.id} style={styles.batchSuccessItem}>
                        <span style={styles.batchFormNo}>{s.form_no}</span>
                        <span style={styles.batchStatusArrow}>
                          {s.from_status_text} → <b style={{ color: STATUS_COLORS[s.to_status] }}>{s.to_status_text}</b>
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {batchResult.failed.length > 0 && (
                <>
                  <div style={styles.batchSubTitle}>失败明细</div>
                  <div style={styles.batchList}>
                    {batchResult.failed.map((f: any, idx: number) => (
                      <div key={idx} style={styles.batchFailedItem}>
                        <span style={styles.batchFormNo}>{f.form_no || `ID:${f.id}`}</span>
                        <span style={styles.batchFailReason}>{f.reason}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
            <div style={styles.modalFooter}>
              <button onClick={() => setBatchResult(null)} style={styles.confirmBtn}>知道了</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, color, icon, sub }: { label: string; value: number; color: string; icon: string; sub?: string }) {
  return (
    <div style={{ ...styles.statCard, borderLeftColor: color }}>
      <div style={styles.statIcon}>{icon}</div>
      <div style={{ flex: 1 }}>
        <div style={styles.statValue}>{value}</div>
        <div style={styles.statLabel}>{label}</div>
        {sub && <div style={styles.statSub}>{sub}</div>}
      </div>
    </div>
  );
}

function FormField({ label, value, onChange, type = 'text', textarea = false }: {
  label: string; value: string; onChange: (v: string) => void; type?: string; textarea?: boolean;
}) {
  return (
    <div style={styles.formField}>
      <label style={styles.formLabel}>{label}</label>
      {textarea ? (
        <textarea value={value} onChange={e => onChange(e.target.value)} style={{ ...styles.formInput, minHeight: '60px', padding: '8px 12px', resize: 'vertical' }} />
      ) : (
        <input type={type} value={value} onChange={e => onChange(e.target.value)} style={styles.formInput} />
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: { minHeight: '100vh', background: '#f0f2f5' },
  header: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '14px 28px', background: '#fff',
    boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
    position: 'sticky', top: 0, zIndex: 100,
    flexWrap: 'wrap', gap: '12px'
  },
  headerLeft: { display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' },
  logo: { fontSize: '36px' },
  systemTitle: { fontSize: '18px', fontWeight: 600, color: '#1a1a1a' },
  systemSub: { fontSize: '12px', color: '#888' },
  queueBadge: {
    marginLeft: '10px', padding: '6px 14px', background: 'linear-gradient(90deg, #e6f0ff, #fff4e6)',
    border: '1px solid #b3d8ff', borderRadius: '20px', fontSize: '13px', color: '#0066cc'
  },
  queueIcon: { marginRight: '4px' },
  queueRole: { color: '#888', fontWeight: 400, marginLeft: '4px', fontSize: '12px' },
  headerRight: { display: 'flex', alignItems: 'center', gap: '20px' },
  userInfo: { display: 'flex', alignItems: 'center', gap: '10px' },
  userAvatar: {
    width: '40px', height: '40px', borderRadius: '50%',
    background: 'linear-gradient(135deg, #0066cc, #0052a3)',
    color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: '16px', fontWeight: 600
  },
  userName: { fontSize: '14px', fontWeight: 500 },
  userRole: { fontSize: '12px', color: '#888' },
  logoutBtn: {
    padding: '8px 18px', border: '1px solid #dcdfe6',
    borderRadius: '6px', background: '#fff', fontSize: '13px', cursor: 'pointer'
  },
  body: { padding: '20px 28px', maxWidth: '1700px', margin: '0 auto' },
  statsRow: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '18px' },
  statCard: {
    display: 'flex', alignItems: 'flex-start', gap: '14px',
    padding: '18px', background: '#fff', borderRadius: '10px',
    borderLeft: '4px solid', boxShadow: '0 1px 4px rgba(0,0,0,0.04)'
  },
  statIcon: { fontSize: '32px' },
  statValue: { fontSize: '26px', fontWeight: 700, color: '#1a1a1a', lineHeight: 1.2 },
  statLabel: { fontSize: '12px', color: '#888', marginTop: '2px' },
  statSub: { fontSize: '11px', color: '#0066cc', marginTop: '4px' },
  businessLineBar: {
    display: 'flex', alignItems: 'center', gap: '16px',
    padding: '12px 18px', background: '#fff', borderRadius: '10px',
    marginBottom: '18px', boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
    flexWrap: 'wrap'
  },
  businessLineTitle: { fontSize: '13px', color: '#666', fontWeight: 500 },
  businessLineGroups: { display: 'flex', gap: '24px', flexWrap: 'wrap' },
  businessLineItem: { display: 'flex', alignItems: 'center', gap: '8px' },
  businessLineTag: { padding: '3px 10px', borderRadius: '4px', color: '#fff', fontSize: '12px' },
  businessLineCount: { fontSize: '13px', color: '#333', fontWeight: 500 },
  filterCard: {
    background: '#fff', borderRadius: '10px', padding: '18px',
    marginBottom: '12px', boxShadow: '0 1px 4px rgba(0,0,0,0.04)'
  },
  filterRow: { display: 'flex', gap: '14px', marginBottom: '12px', alignItems: 'flex-end', flexWrap: 'wrap' },
  filterItem: { display: 'flex', flexDirection: 'column', gap: '4px' },
  filterLabel: { fontSize: '12px', color: '#666' },
  filterInput: {
    padding: '8px 12px', border: '1px solid #dcdfe6',
    borderRadius: '6px', width: '180px', fontSize: '13px', outline: 'none'
  },
  filterSelect: {
    padding: '8px 12px', border: '1px solid #dcdfe6',
    borderRadius: '6px', width: '140px', fontSize: '13px', background: '#fff', outline: 'none'
  },
  resetBtn: {
    padding: '8px 18px', border: '1px solid #dcdfe6',
    borderRadius: '6px', background: '#fff', fontSize: '13px', cursor: 'pointer'
  },
  createBtn: {
    padding: '8px 18px', border: 'none',
    borderRadius: '6px', background: '#0066cc', color: '#fff', fontSize: '13px', cursor: 'pointer'
  },
  batchBar: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '12px 18px', background: 'linear-gradient(90deg, #fff4e6, #e6f0ff)',
    borderRadius: '10px', marginBottom: '12px',
    border: '1px solid #ffd591', flexWrap: 'wrap', gap: '10px'
  },
  batchBarLeft: { display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' },
  batchCount: { fontSize: '14px', fontWeight: 600, color: '#0066cc' },
  batchSep: { fontSize: '13px', color: '#666' },
  batchActionBtn: {
    padding: '7px 16px', border: 'none',
    borderRadius: '6px', fontSize: '13px', fontWeight: 500, cursor: 'pointer'
  },
  batchTip: { fontSize: '12px', color: '#999' },
  cancelSelectBtn: {
    padding: '6px 14px', border: '1px solid #dcdfe6',
    borderRadius: '6px', background: '#fff', fontSize: '12px', cursor: 'pointer'
  },
  tableCard: { background: '#fff', borderRadius: '10px', boxShadow: '0 1px 4px rgba(0,0,0,0.04)' },
  tableHeader: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '14px 20px', borderBottom: '1px solid #f0f0f0'
  },
  tableHeaderLeft: { display: 'flex', alignItems: 'center', gap: '10px' },
  selectAllCheckbox: { width: '16px', height: '16px', cursor: 'pointer' },
  tableTitle: { fontSize: '15px', fontWeight: 600 },
  tableCount: { fontSize: '13px', color: '#888' },
  table: { width: '100%', borderCollapse: 'collapse' },
  tableHeadRow: { background: '#fafbfc' },
  th: {
    padding: '12px 14px', textAlign: 'left', fontSize: '12px',
    color: '#666', fontWeight: 500, borderBottom: '1px solid #f0f0f0'
  },
  tableRow: {
    borderBottom: '1px solid #f5f5f5',
    transition: 'background 0.15s'
  },
  tableRowSelected: { background: '#fffbe6 !important' },
  tableRowException: { background: '#fff7f7' },
  rowCheckbox: { width: '15px', height: '15px', cursor: 'pointer' },
  td: { padding: '14px', fontSize: '13px', color: '#333', verticalAlign: 'middle' },
  formNo: { fontFamily: 'monospace', fontSize: '13px', color: '#0066cc', fontWeight: 500 },
  patientName: { fontWeight: 500 },
  subText: { fontSize: '12px', color: '#999', marginTop: '2px' },
  exceptionTag: {
    display: 'inline-block', padding: '2px 8px', background: '#fef0f0',
    color: '#f56c6c', borderRadius: '4px', fontSize: '11px', marginRight: '4px'
  },
  evidenceTag: {
    display: 'inline-block', padding: '2px 8px', background: '#ecf5ff',
    color: '#0066cc', borderRadius: '4px', fontSize: '11px'
  },
  opsCell: { display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'flex-start' },
  viewBtn: {
    padding: '6px 14px', background: '#ecf5ff', color: '#0066cc',
    border: 'none', borderRadius: '4px', fontSize: '12px', cursor: 'pointer'
  },
  quickBtn: {
    padding: '6px 14px', border: 'none',
    borderRadius: '4px', fontSize: '12px', fontWeight: 500, cursor: 'pointer'
  },
  loadingCell: { padding: '40px', textAlign: 'center', color: '#999' },
  emptyCell: { padding: '40px', textAlign: 'center', color: '#999' },
  pagination: {
    display: 'flex', justifyContent: 'center', alignItems: 'center',
    gap: '14px', padding: '16px'
  },
  pageBtn: {
    padding: '6px 16px', border: '1px solid #dcdfe6',
    borderRadius: '4px', background: '#fff', fontSize: '13px', cursor: 'pointer'
  },
  pageInfo: { fontSize: '13px', color: '#666' },
  modalOverlay: {
    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '20px'
  },
  modalContent: {
    background: '#fff', borderRadius: '10px', width: '100%',
    maxWidth: '900px', maxHeight: '90vh', overflow: 'hidden', display: 'flex', flexDirection: 'column'
  },
  modalHeader: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '16px 20px', borderBottom: '1px solid #f0f0f0', fontSize: '16px', fontWeight: 600
  },
  modalClose: { background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#999' },
  modalBody: { padding: '20px', overflowY: 'auto', flex: 1 },
  modalFooter: {
    padding: '14px 20px', borderTop: '1px solid #f0f0f0',
    display: 'flex', justifyContent: 'flex-end', gap: '10px'
  },
  cancelBtn: {
    padding: '8px 20px', border: '1px solid #dcdfe6',
    borderRadius: '6px', background: '#fff', fontSize: '13px', cursor: 'pointer'
  },
  confirmBtn: {
    padding: '8px 20px', border: 'none',
    borderRadius: '6px', background: '#0066cc', color: '#fff', fontSize: '13px', cursor: 'pointer'
  },
  formSectionTitle: {
    fontSize: '14px', fontWeight: 600, color: '#1a1a1a', margin: '16px 0 12px',
    paddingBottom: '8px', borderBottom: '2px solid #0066cc', display: 'inline-block'
  },
  formGrid2: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' },
  formGrid3: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '14px' },
  formField: { marginBottom: '12px' },
  formLabel: { display: 'block', fontSize: '12px', color: '#666', marginBottom: '4px' },
  formInput: {
    width: '100%', padding: '8px 12px', border: '1px solid #dcdfe6',
    borderRadius: '6px', fontSize: '13px', outline: 'none'
  },
  toast: {
    position: 'fixed', top: '80px', left: '50%', transform: 'translateX(-50%)',
    background: 'rgba(52, 199, 89, 0.95)', color: '#fff',
    padding: '10px 24px', borderRadius: '20px',
    boxShadow: '0 4px 12px rgba(0,0,0,0.15)', zIndex: 2000,
    fontSize: '14px', fontWeight: 500
  },
  batchSummary: {
    display: 'flex', gap: '30px', padding: '14px 18px',
    background: '#fafbfc', borderRadius: '8px', marginBottom: '16px'
  },
  batchSummaryItem: { fontSize: '15px' },
  batchSubTitle: { fontSize: '13px', fontWeight: 600, color: '#1a1a1a', margin: '12px 0 8px' },
  batchList: {
    display: 'flex', flexDirection: 'column', gap: '6px',
    maxHeight: '260px', overflowY: 'auto',
    border: '1px solid #ebeef5', borderRadius: '6px', padding: '8px'
  },
  batchSuccessItem: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '8px 12px', background: '#f0f9eb', borderRadius: '4px'
  },
  batchFailedItem: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '8px 12px', background: '#fef0f0', borderRadius: '4px'
  },
  batchFormNo: { fontFamily: 'monospace', fontSize: '13px', fontWeight: 500, color: '#333' },
  batchStatusArrow: { fontSize: '12px', color: '#666' },
  batchFailReason: { fontSize: '12px', color: '#f56c6c' }
};
