import { h } from 'preact';
import { useState, useEffect, useCallback } from 'preact/hooks';
import { activities as actApi, registrations as regApi } from '../api';

const styles = {
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: { fontSize: 16, fontWeight: 600, color: '#1a365d' },
  btn: {
    padding: '8px 20px',
    fontSize: 13,
    fontWeight: 600,
    color: '#fff',
    background: '#1a365d',
    border: 'none',
    borderRadius: 6,
    cursor: 'pointer',
  },
  list: { display: 'flex', flexDirection: 'column', gap: 12 },
  card: {
    background: '#fff',
    borderRadius: 8,
    padding: '18px 20px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
    cursor: 'pointer',
    transition: 'box-shadow 0.2s',
  },
  cardHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  cardTitle: { fontSize: 15, fontWeight: 600, color: '#2d3748' },
  statusBadge: (color) => ({
    fontSize: 12,
    padding: '2px 10px',
    borderRadius: 12,
    background: color + '20',
    color,
    fontWeight: 600,
  }),
  cardBody: { display: 'flex', flexWrap: 'wrap', gap: '16px 32px' },
  cardField: { fontSize: 13, color: '#718096' },
  cardFieldLabel: { marginRight: 6, fontWeight: 600 },
  detail: {
    background: '#fff',
    borderRadius: 8,
    padding: 24,
    boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
    marginTop: 16,
  },
  detailTitle: { fontSize: 16, fontWeight: 700, color: '#1a365d', marginBottom: 16 },
  regList: { marginTop: 12 },
  regItem: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '10px 14px',
    borderBottom: '1px solid #f0f0f0',
    fontSize: 13,
  },
  backBtn: {
    padding: '6px 14px',
    fontSize: 12,
    background: '#edf2f7',
    border: 'none',
    borderRadius: 6,
    cursor: 'pointer',
    color: '#4a5568',
  },
  modal: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    background: 'rgba(0,0,0,0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
  modalContent: {
    background: '#fff',
    borderRadius: 12,
    padding: 28,
    width: 480,
    maxHeight: '80vh',
    overflow: 'auto',
  },
  modalTitle: { fontSize: 16, fontWeight: 700, color: '#1a365d', marginBottom: 20 },
  formField: { marginBottom: 16 },
  formLabel: { display: 'block', fontSize: 13, fontWeight: 600, color: '#4a5568', marginBottom: 4 },
  formInput: {
    width: '100%',
    padding: '8px 12px',
    fontSize: 13,
    border: '1px solid #e2e8f0',
    borderRadius: 6,
    boxSizing: 'border-box',
    outline: 'none',
  },
};

const ACTIVITY_STATUS = { '招募中': '#3182ce', '进行中': '#38a169', '已结束': '#a0aec0' };

export default function VolunteerActivities({ currentUser }) {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedActivity, setSelectedActivity] = useState(null);
  const [registrations, setRegistrations] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ title: '', activity_date: '', location: '', organizer: '', description: '' });
  const [creating, setCreating] = useState(false);

  const loadList = useCallback(async () => {
    try {
      const data = await actApi.list({ page_size: 100 });
      setList(data.items || data || []);
    } catch {} finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadList(); }, [loadList]);

  const handleSelect = async (activity) => {
    setSelectedActivity(activity);
    try {
      const data = await regApi.list({ activity_id: activity.id, page_size: 100 });
      setRegistrations(data.items || data || []);
    } catch {
      setRegistrations([]);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      await actApi.create(form);
      setShowCreate(false);
      setForm({ title: '', activity_date: '', location: '', organizer: '', description: '' });
      loadList();
    } catch {} finally {
      setCreating(false);
    }
  };

  const updateForm = (key, val) => setForm((prev) => ({ ...prev, [key]: val }));

  if (loading) return <div style={{ color: '#718096', textAlign: 'center', padding: 40 }}>加载中...</div>;

  if (selectedActivity) {
    return (
      <div>
        <button style={styles.backBtn} onClick={() => setSelectedActivity(null)}>
          ← 返回活动列表
        </button>
        <div style={styles.detail}>
          <div style={styles.detailTitle}>{selectedActivity.title}</div>
          <div style={styles.cardBody}>
            <span style={styles.cardField}>
              <span style={styles.cardFieldLabel}>活动日期：</span>
              {selectedActivity.activity_date}
            </span>
            <span style={styles.cardField}>
              <span style={styles.cardFieldLabel}>地点：</span>
              {selectedActivity.location}
            </span>
            <span style={styles.cardField}>
              <span style={styles.cardFieldLabel}>组织者：</span>
              {selectedActivity.organizer}
            </span>
            <span style={styles.cardField}>
              <span style={styles.cardFieldLabel}>状态：</span>
              {selectedActivity.status}
            </span>
          </div>
          {selectedActivity.description && (
            <div style={{ marginTop: 12, fontSize: 13, color: '#718096' }}>
              <span style={styles.cardFieldLabel}>描述：</span>
              {selectedActivity.description}
            </div>
          )}
          <div style={{ marginTop: 20, fontSize: 14, fontWeight: 600, color: '#4a5568' }}>
            报名列表（{registrations.length}）
          </div>
          <div style={styles.regList}>
            {registrations.length === 0 && (
              <div style={{ textAlign: 'center', color: '#a0aec0', padding: 20 }}>暂无报名</div>
            )}
            {registrations.map((reg) => (
              <div style={styles.regItem} key={reg.id}>
                <span>{reg.volunteer_name}</span>
                <span style={{ color: '#718096' }}>{reg.volunteer_phone || '-'}</span>
                <span style={styles.statusBadge(reg.status === '已通过' ? '#38a169' : reg.status === '已拒绝' ? '#e53e3e' : '#dd6b20')}>
                  {reg.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div style={styles.header}>
        <div style={styles.title}>志愿活动列表</div>
        <button style={styles.btn} onClick={() => setShowCreate(true)}>
          + 创建活动
        </button>
      </div>
      <div style={styles.list}>
        {list.length === 0 && <div style={{ textAlign: 'center', color: '#a0aec0', padding: 40 }}>暂无活动</div>}
        {list.map((activity) => {
          const sColor = ACTIVITY_STATUS[activity.status] || '#a0aec0';
          return (
            <div
              style={styles.card}
              onClick={() => handleSelect(activity)}
              onMouseEnter={(e) => (e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.12)')}
              onMouseLeave={(e) => (e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.08)')}
            >
              <div style={styles.cardHeader}>
                <span style={styles.cardTitle}>{activity.title}</span>
                <span style={styles.statusBadge(sColor)}>
                  {activity.status}
                </span>
              </div>
              <div style={styles.cardBody}>
                <span style={styles.cardField}>
                  <span style={styles.cardFieldLabel}>日期：</span>
                  {activity.activity_date}
                </span>
                <span style={styles.cardField}>
                  <span style={styles.cardFieldLabel}>地点：</span>
                  {activity.location}
                </span>
                <span style={styles.cardField}>
                  <span style={styles.cardFieldLabel}>组织者：</span>
                  {activity.organizer}
                </span>
                <span style={styles.cardField}>
                  <span style={styles.cardFieldLabel}>报名数：</span>
                  {activity.registration_count || 0}
                </span>
              </div>
            </div>
          );
        })}
      </div>
      {showCreate && (
        <div style={styles.modal} onClick={() => setShowCreate(false)}>
          <div style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalTitle}>创建志愿活动</div>
            <form onSubmit={handleCreate}>
              <div style={styles.formField}>
                <label style={styles.formLabel}>活动名称</label>
                <input style={styles.formInput} value={form.title} onInput={(e) => updateForm('title', e.target.value)} required />
              </div>
              <div style={styles.formField}>
                <label style={styles.formLabel}>活动日期</label>
                <input style={styles.formInput} type="date" value={form.activity_date} onInput={(e) => updateForm('activity_date', e.target.value)} required />
              </div>
              <div style={styles.formField}>
                <label style={styles.formLabel}>地点</label>
                <input style={styles.formInput} value={form.location} onInput={(e) => updateForm('location', e.target.value)} required />
              </div>
              <div style={styles.formField}>
                <label style={styles.formLabel}>组织者</label>
                <input style={styles.formInput} value={form.organizer} onInput={(e) => updateForm('organizer', e.target.value)} required />
              </div>
              <div style={styles.formField}>
                <label style={styles.formLabel}>描述</label>
                <textarea style={{ ...styles.formInput, height: 80 }} value={form.description} onInput={(e) => updateForm('description', e.target.value)} />
              </div>
              <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
                <button type="button" style={{ ...styles.btn, background: '#edf2f7', color: '#4a5568' }} onClick={() => setShowCreate(false)}>取消</button>
                <button type="submit" style={styles.btn} disabled={creating}>{creating ? '创建中...' : '创建'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
