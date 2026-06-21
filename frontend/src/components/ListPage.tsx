import React, { useState, useEffect } from 'react';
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
  exception_reason: string;
  evidence_files: string[];
  created_at: string;
}

interface StatsData {
  total: number;
  pending: number;
  accepted: number;
  verified: number;
  passed: number;
  emergency: number;
  urgent: number;
  byBusinessLine: { key: string; label: string; count: number }[];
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
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [departments, setDepartments] = useState<{ id: number; name: string }[]>([]);
  const [handlers, setHandlers] = useState<{ name: string }[]>([]);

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

  const handleFilterChange = (key: string, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPage(1);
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
      fetchData();
      fetchStats();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div style={styles.page}>
      {/* Header */}
      <header style={styles.header}>
        <div style={styles.headerLeft}>
          <span style={styles.logo}>🏥</span>
          <div>
            <div style={styles.systemTitle}>三甲医院医务部</div>
            <div style={styles.systemSub}>历史记录追溯会诊申请单系统</div>
          </div>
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
        {/* Stats Cards */}
        <div style={styles.statsRow}>
          {stats && (
            <>
              <StatCard label="申请单总数" value={stats.total} color="#0066cc" icon="📋" />
              <StatCard label="待接单" value={stats.pending} color="#ff9500" icon="⏳" />
              <StatCard label="处理中" value={stats.accepted} color="#007aff" icon="🔄" />
              <StatCard label="核验通过" value={stats.verified} color="#34c759" icon="✅" />
              <StatCard label="已归档" value={stats.passed} color="#5856d6" icon="📦" />
              <StatCard label="急会诊" value={stats.emergency} color="#ff3b30" icon="🚨" />
            </>
          )}
        </div>

        {/* Business Line Bar */}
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

        {/* Filters */}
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

        {/* Table */}
        <div style={styles.tableCard}>
          <div style={styles.tableHeader}>
            <span style={styles.tableTitle}>会诊申请单列表</span>
            <span style={styles.tableCount}>共 {total} 条记录</span>
          </div>
          <table style={styles.table}>
            <thead>
              <tr style={styles.tableHeadRow}>
                <th style={styles.th}>单据号</th>
                <th style={styles.th}>患者信息</th>
                <th style={styles.th}>会诊信息</th>
                <th style={styles.th}>优先级</th>
                <th style={styles.th}>业务线</th>
                <th style={styles.th}>状态</th>
                <th style={styles.th}>责任人</th>
                <th style={styles.th}>截止时间</th>
                <th style={styles.th}>异常/证据</th>
                <th style={styles.th}>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={10} style={styles.loadingCell}>加载中...</td></tr>
              ) : list.length === 0 ? (
                <tr><td colSpan={10} style={styles.emptyCell}>暂无数据</td></tr>
              ) : (
                list.map(item => (
                  <tr key={item.id} style={styles.tableRow}>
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
                      <span style={{
                        padding: '4px 12px',
                        borderRadius: '4px',
                        fontSize: '13px',
                        color: '#fff',
                        background: STATUS_COLORS[item.status]
                      }}>{item.status_text || STATUS_LABELS[item.status]}</span>
                    </td>
                    <td style={styles.td}>{item.requester_name}</td>
                    <td style={styles.td}>
                      <div style={item.deadline && new Date(item.deadline) < new Date() ? styles.overdue : ''}>
                        {item.deadline ? item.deadline.substring(0, 16) : '-'}
                      </div>
                    </td>
                    <td style={styles.td}>
                      {item.exception_reason && <div style={styles.exceptionTag}>异常</div>}
                      {item.evidence_files && item.evidence_files.length > 0 && (
                        <div style={styles.evidenceTag}>证据 {item.evidence_files.length}</div>
                      )}
                      {!item.exception_reason && (!item.evidence_files || item.evidence_files.length === 0) && (
                        <span style={styles.subText}>-</span>
                      )}
                    </td>
                    <td style={styles.td}>
                      <button onClick={() => onViewDetail(item.id)} style={styles.viewBtn}>查看详情</button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {/* Pagination */}
          <div style={styles.pagination}>
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              style={styles.pageBtn}
            >上一页</button>
            <span style={styles.pageInfo}>第 {page} / {totalPages || 1} 页</span>
            <button
              onClick={() => setPage(p => Math.min(totalPages || 1, p + 1))}
              disabled={page >= totalPages}
              style={styles.pageBtn}
            >下一页</button>
          </div>
        </div>
      </div>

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
    </div>
  );
}

function StatCard({ label, value, color, icon }: { label: string; value: number; color: string; icon: string }) {
  return (
    <div style={{ ...styles.statCard, borderLeftColor: color }}>
      <div style={styles.statIcon}>{icon}</div>
      <div>
        <div style={styles.statValue}>{value}</div>
        <div style={styles.statLabel}>{label}</div>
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
    position: 'sticky', top: 0, zIndex: 100
  },
  headerLeft: { display: 'flex', alignItems: 'center', gap: '14px' },
  logo: { fontSize: '36px' },
  systemTitle: { fontSize: '18px', fontWeight: 600, color: '#1a1a1a' },
  systemSub: { fontSize: '12px', color: '#888' },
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
  body: { padding: '20px 28px', maxWidth: '1600px', margin: '0 auto' },
  statsRow: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px', marginBottom: '18px' },
  statCard: {
    display: 'flex', alignItems: 'center', gap: '14px',
    padding: '18px', background: '#fff', borderRadius: '10px',
    borderLeft: '4px solid', boxShadow: '0 1px 4px rgba(0,0,0,0.04)'
  },
  statIcon: { fontSize: '32px' },
  statValue: { fontSize: '26px', fontWeight: 700, color: '#1a1a1a', lineHeight: 1.2 },
  statLabel: { fontSize: '12px', color: '#888', marginTop: '2px' },
  businessLineBar: {
    display: 'flex', alignItems: 'center', gap: '16px',
    padding: '12px 18px', background: '#fff', borderRadius: '10px',
    marginBottom: '18px', boxShadow: '0 1px 4px rgba(0,0,0,0.04)'
  },
  businessLineTitle: { fontSize: '13px', color: '#666', fontWeight: 500 },
  businessLineGroups: { display: 'flex', gap: '24px', flexWrap: 'wrap' },
  businessLineItem: { display: 'flex', alignItems: 'center', gap: '8px' },
  businessLineTag: { padding: '3px 10px', borderRadius: '4px', color: '#fff', fontSize: '12px' },
  businessLineCount: { fontSize: '13px', color: '#333', fontWeight: 500 },
  filterCard: {
    background: '#fff', borderRadius: '10px', padding: '18px',
    marginBottom: '18px', boxShadow: '0 1px 4px rgba(0,0,0,0.04)'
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
  tableCard: { background: '#fff', borderRadius: '10px', boxShadow: '0 1px 4px rgba(0,0,0,0.04)' },
  tableHeader: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '16px 20px', borderBottom: '1px solid #f0f0f0'
  },
  tableTitle: { fontSize: '15px', fontWeight: 600 },
  tableCount: { fontSize: '13px', color: '#888' },
  table: { width: '100%', borderCollapse: 'collapse' },
  tableHeadRow: { background: '#fafbfc' },
  th: {
    padding: '12px 14px', textAlign: 'left', fontSize: '12px',
    color: '#666', fontWeight: 500, borderBottom: '1px solid #f0f0f0'
  },
  tableRow: { borderBottom: '1px solid #f5f5f5', transition: 'background 0.15s' },
  td: { padding: '14px', fontSize: '13px', color: '#333', verticalAlign: 'middle' },
  formNo: { fontFamily: 'monospace', fontSize: '13px', color: '#0066cc', fontWeight: 500 },
  patientName: { fontWeight: 500 },
  subText: { fontSize: '12px', color: '#999', marginTop: '2px' },
  overdue: { color: '#ff3b30', fontWeight: 500 },
  exceptionTag: {
    display: 'inline-block', padding: '2px 8px', background: '#fef0f0',
    color: '#f56c6c', borderRadius: '4px', fontSize: '11px', marginRight: '4px'
  },
  evidenceTag: {
    display: 'inline-block', padding: '2px 8px', background: '#ecf5ff',
    color: '#0066cc', borderRadius: '4px', fontSize: '11px'
  },
  viewBtn: {
    padding: '6px 14px', background: '#ecf5ff', color: '#0066cc',
    border: 'none', borderRadius: '4px', fontSize: '12px', cursor: 'pointer'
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
  formSectionTitle: { fontSize: '14px', fontWeight: 600, color: '#1a1a1a', margin: '16px 0 12px', paddingBottom: '8px', borderBottom: '2px solid #0066cc', display: 'inline-block' },
  formGrid2: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' },
  formGrid3: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '14px' },
  formField: { marginBottom: '12px' },
  formLabel: { display: 'block', fontSize: '12px', color: '#666', marginBottom: '4px' },
  formInput: {
    width: '100%', padding: '8px 12px', border: '1px solid #dcdfe6',
    borderRadius: '6px', fontSize: '13px', outline: 'none'
  }
};
