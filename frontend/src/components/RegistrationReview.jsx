import { h } from 'preact';
import { useState, useEffect, useCallback } from 'preact/hooks';
import { registrations as regApi, activities as actApi } from '../api';

const STATUS_MAP = {
  '待审核': { color: '#dd6b20' },
  '已通过': { color: '#38a169' },
  '已拒绝': { color: '#e53e3e' },
};

const styles = {
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  title: { fontSize: 16, fontWeight: 600, color: '#1a365d' },
  btn: {
    padding: '8px 20px', fontSize: 13, fontWeight: 600, color: '#fff',
    background: '#1a365d', border: 'none', borderRadius: 6, cursor: 'pointer',
  },
  groupTitle: {
    fontSize: 14, fontWeight: 700, color: '#2d3748',
    padding: '12px 0 8px', borderBottom: '2px solid #e2e8f0', marginBottom: 8, marginTop: 16,
  },
  table: {
    width: '100%', borderCollapse: 'collapse', background: '#fff',
    borderRadius: 8, overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
  },
  th: {
    padding: '10px 14px', fontSize: 12, fontWeight: 600, color: '#718096',
    textAlign: 'left', background: '#f7fafc', borderBottom: '2px solid #e2e8f0',
  },
  td: { padding: '10px 14px', fontSize: 13, color: '#4a5568', borderBottom: '1px solid #f0f0f0' },
  badge: (color) => ({
    display: 'inline-block', fontSize: 12, padding: '2px 10px',
    borderRadius: 12, background: color + '20', color, fontWeight: 600,
  }),
  actionBtn: (bg) => ({
    padding: '4px 12px', fontSize: 12, color: '#fff', background: bg,
    border: 'none', borderRadius: 4, cursor: 'pointer', marginRight: 6,
  }),
  modal: {
    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
    background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center',
    justifyContent: 'center', zIndex: 1000,
  },
  modalContent: { background: '#fff', borderRadius: 12, padding: 28, width: 480, maxHeight: '80vh', overflow: 'auto' },
  modalTitle: { fontSize: 16, fontWeight: 700, color: '#1a365d', marginBottom: 20 },
  formField: { marginBottom: 16 },
  formLabel: { display: 'block', fontSize: 13, fontWeight: 600, color: '#4a5568', marginBottom: 4 },
  formInput: {
    width: '100%', padding: '8px 12px', fontSize: 13,
    border: '1px solid #e2e8f0', borderRadius: 6, boxSizing: 'border-box', outline: 'none',
  },
  reviewRow: { display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 },
};

export default function RegistrationReview({ currentUser }) {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ activity_id: '', volunteer_name: '', volunteer_phone: '', created_by: currentUser?.id });
  const [reviewRemark, setReviewRemark] = useState({});
  const [activityList, setActivityList] = useState([]);

  const isKeYuan = currentUser?.role === '街道科员';
  const isZhuanGan = currentUser?.role === '社区专干';
  const isLingDao = currentUser?.role === '分管领导';

  const loadList = useCallback(async () => {
    try {
      const data = await regApi.list({});
      setList(data.items || data.registrations || data || []);
    } catch {} finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadList(); }, [loadList]);

  useEffect(() => {
    actApi.list({}).then((data) => setActivityList(data.items || data.activities || data || [])).catch(() => {});
  }, []);

  const handleReview = async (id, status) => {
    const remark = reviewRemark[id] || '';
    try {
      await regApi.review(id, { status, review_remark: remark, reviewed_by: currentUser.id });
      loadList();
    } catch {}
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await regApi.create({ ...form, created_by: currentUser.id });
      setShowCreate(false);
      setForm({ activity_id: '', volunteer_name: '', volunteer_phone: '', created_by: currentUser?.id });
      loadList();
    } catch {}
  };

  const updateForm = (key, val) => setForm((prev) => ({ ...prev, [key]: val }));

  const grouped = {};
  list.forEach((reg) => {
    const key = reg.activity_title || reg.activity_id || '未知活动';
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(reg);
  });

  if (loading) return <div style={{ color: '#718096', textAlign: 'center', padding: 40 }}>加载中...</div>;

  return (
    <div>
      <div style={styles.header}>
        <div style={styles.title}>报名审核</div>
        {isZhuanGan && (
          <button style={styles.btn} onClick={() => setShowCreate(true)}>+ 新建报名</button>
        )}
      </div>

      {Object.keys(grouped).length === 0 && (
        <div style={{ textAlign: 'center', color: '#a0aec0', padding: 40 }}>暂无报名记录</div>
      )}

      {Object.entries(grouped).map(([activityTitle, regs]) => (
        <div key={activityTitle}>
          <div style={styles.groupTitle}>{activityTitle}</div>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>志愿者姓名</th>
                <th style={styles.th}>手机号</th>
                <th style={styles.th}>状态</th>
                <th style={styles.th}>审核备注</th>
                {(isKeYuan || isLingDao) && <th style={styles.th}>操作</th>}
              </tr>
            </thead>
            <tbody>
              {regs.map((reg) => {
                const st = STATUS_MAP[reg.status] || { color: '#a0aec0' };
                return (
                  <tr key={reg.id}>
                    <td style={styles.td}>{reg.volunteer_name}</td>
                    <td style={styles.td}>{reg.volunteer_phone || '-'}</td>
                    <td style={styles.td}>
                      <span style={styles.badge(st.color)}>{reg.status}</span>
                    </td>
                    <td style={styles.td}>{reg.review_remark || '-'}</td>
                    {isKeYuan && (
                      <td style={styles.td}>
                        {reg.status === '待审核' && (
                          <div>
                            <div style={styles.reviewRow}>
                              <input
                                style={{ ...styles.formInput, width: 120, padding: '4px 8px' }}
                                placeholder="备注"
                                value={reviewRemark[reg.id] || ''}
                                onInput={(e) => setReviewRemark((prev) => ({ ...prev, [reg.id]: e.target.value }))}
                              />
                            </div>
                            <div style={styles.reviewRow}>
                              <button style={styles.actionBtn('#38a169')} onClick={() => handleReview(reg.id, '已通过')}>通过</button>
                              <button style={styles.actionBtn('#e53e3e')} onClick={() => handleReview(reg.id, '已拒绝')}>拒绝</button>
                            </div>
                          </div>
                        )}
                        {reg.status !== '待审核' && <span style={{ color: '#a0aec0', fontSize: 12 }}>已处理</span>}
                      </td>
                    )}
                    {isLingDao && <td style={styles.td}><span style={{ color: '#a0aec0', fontSize: 12 }}>仅查看</span></td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}

      {showCreate && (
        <div style={styles.modal} onClick={() => setShowCreate(false)}>
          <div style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalTitle}>新建报名</div>
            <form onSubmit={handleCreate}>
              <div style={styles.formField}>
                <label style={styles.formLabel}>活动</label>
                <select style={styles.formInput} value={form.activity_id} onChange={(e) => updateForm('activity_id', e.target.value)} required>
                  <option value="">请选择活动</option>
                  {activityList.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
                </select>
              </div>
              <div style={styles.formField}>
                <label style={styles.formLabel}>志愿者姓名</label>
                <input style={styles.formInput} value={form.volunteer_name} onInput={(e) => updateForm('volunteer_name', e.target.value)} required />
              </div>
              <div style={styles.formField}>
                <label style={styles.formLabel}>手机号</label>
                <input style={styles.formInput} value={form.volunteer_phone} onInput={(e) => updateForm('volunteer_phone', e.target.value)} required />
              </div>
              <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
                <button type="button" style={{ ...styles.btn, background: '#edf2f7', color: '#4a5568' }} onClick={() => setShowCreate(false)}>取消</button>
                <button type="submit" style={styles.btn}>提交</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
