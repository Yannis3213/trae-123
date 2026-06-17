import { useState, useEffect } from 'preact/hooks';
import { route } from 'preact-router';
import { api } from '../api.js';
import Modal from '../components/Modal.jsx';
import ProcessCertificateModal from '../components/ProcessCertificateModal.jsx';

export default function MonthEndQueue({ user, showToast }) {
  const [queue, setQueue] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [warningFilter, setWarningFilter] = useState('全部');
  const [showProcess, setShowProcess] = useState(null);

  const loadQueue = async () => {
    setLoading(true);
    try {
      await api.refreshWarnings();
      const data = await api.getMonthEndQueue();
      setQueue(data);
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadUsers = async () => {
    try {
      const data = await api.getUsers();
      setUsers(data);
    } catch (e) {}
  };

  useEffect(() => {
    loadQueue();
    loadUsers();
  }, []);

  const handleProcess = async (payload) => {
    try {
      await api.processCertificate(showProcess.id, payload);
      showToast(`处理成功：${payload.targetStatus}`, 'success');
      setShowProcess(null);
      loadQueue();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const filteredItems = queue?.items?.filter((i) =>
    warningFilter === '全部' ? true : i.warningLevel === warningFilter,
  ) || [];

  return (
    <div>
      <div class="page-header">
        <div>
          <div class="page-title">📅 月底集中处理证书申请单队列</div>
          <div class="page-subtitle">
            职业技能学校 · 责任人、截止时间、预警等级、证书申请单状态 四要素联动
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button class="btn btn-default" onClick={loadQueue} disabled={loading}>
            🔄 刷新预警
          </button>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card total">
          <div class="stat-value">{queue?.stats?.total || 0}</div>
          <div class="stat-label">月底队列总数</div>
        </div>
        <div class="stat-card pending">
          <div class="stat-value">{queue?.stats?.pending || 0}</div>
          <div class="stat-label">待处理数</div>
        </div>
        <div class="stat-card warning">
          <div class="stat-value">{queue?.stats?.warning || 0}</div>
          <div class="stat-label">有预警数</div>
        </div>
        <div class="stat-card completed">
          <div class="stat-value">{queue?.stats?.completed || 0}</div>
          <div class="stat-label">已办结数</div>
        </div>
        <div class="stat-card red">
          <div class="stat-value">{queue?.stats?.byWarning?.['红色预警'] || 0}</div>
          <div class="stat-label">🔴 红色预警</div>
        </div>
        <div class="stat-card orange">
          <div class="stat-value">{queue?.stats?.byWarning?.['橙色预警'] || 0}</div>
          <div class="stat-label">🟠 橙色预警</div>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card yellow">
          <div class="stat-value">{queue?.stats?.byWarning?.['黄色预警'] || 0}</div>
          <div class="stat-label">🟡 黄色预警</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">{queue?.stats?.byWarning?.['无'] || 0}</div>
          <div class="stat-label">无预警</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">{queue?.stats?.byRole?.['招生顾问'] || 0}</div>
          <div class="stat-label">招生顾问处理</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">{queue?.stats?.byRole?.['教务主管'] || 0}</div>
          <div class="stat-label">教务主管处理</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">{queue?.stats?.byRole?.['校务负责人'] || 0}</div>
          <div class="stat-label">校务负责人处理</div>
        </div>
        <div class="stat-card" style={{ background: '#ecf5ff' }}>
          <div class="stat-value" style={{ color: '#409eff' }}>{user.role}</div>
          <div class="stat-label">当前岗位视角</div>
        </div>
      </div>

      <div class="card">
        <div class="filter-bar">
          <label>
            预警筛选：
            <select value={warningFilter} onInput={(e) => setWarningFilter(e.target.value)}>
              <option>全部</option>
              <option>红色预警</option>
              <option>橙色预警</option>
              <option>黄色预警</option>
              <option>无</option>
            </select>
          </label>
          <span style={{ color: '#909399', marginLeft: 'auto' }}>
            显示 {filteredItems.length} / {queue?.items?.length || 0} 条
          </span>
        </div>

        <table>
          <thead>
            <tr>
              <th>预警等级</th>
              <th>申请单号</th>
              <th>学生</th>
              <th>证书</th>
              <th>状态</th>
              <th>责任人</th>
              <th>当前处理人</th>
              <th>截止时间</th>
              <th>距离截止</th>
              <th>异常标签</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={11} style={{ textAlign: 'center', padding: 40, color: '#909399' }}>加载中...</td></tr>
            ) : filteredItems.length === 0 ? (
              <tr><td colSpan={11} style={{ textAlign: 'center', padding: 40, color: '#909399' }}>暂无月底队列数据</td></tr>
            ) : (
              filteredItems
                .sort((a, b) => {
                  const order = { '红色预警': 0, '橙色预警': 1, '黄色预警': 2, '无': 3 };
                  return (order[a.warningLevel] ?? 9) - (order[b.warningLevel] ?? 9);
                })
                .map((app) => {
                  const diff = Math.ceil((new Date(app.deadline).getTime() - Date.now()) / 86400000);
                  const diffText = diff < 0
                    ? `已逾期 ${-diff} 天`
                    : diff === 0
                    ? '今天截止'
                    : `剩余 ${diff} 天`;
                  const diffColor = diff < 0 ? '#f56c6c' : diff <= 2 ? '#f56c6c' : diff <= 5 ? '#e6a23c' : '#606266';
                  return (
                    <tr key={app.id}>
                      <td>
                        <span class={`tag tag-warning-${app.warningLevel}`}>{app.warningLevel}</span>
                      </td>
                      <td>
                        <button
                          class="link-btn"
                          onClick={() => route(`/cert/${app.id}`)}
                        >
                          {app.applicationNo}
                        </button>
                      </td>
                      <td>{app.studentName}</td>
                      <td>{app.certificateType}（{app.certificateLevel}）</td>
                      <td>
                        <span class={`tag tag-status-${app.status}`}>{app.status}</span>
                      </td>
                      <td>{app.responsiblePerson}</td>
                      <td>
                        <span class="tag tag-role">{app.currentHandler}（{app.currentHandlerRole}）</span>
                      </td>
                      <td>{app.deadline}</td>
                      <td style={{ color: diffColor, fontWeight: 600 }}>{diffText}</td>
                      <td>
                        {app.exceptionTag ? (
                          <span class="tag tag-exception">{app.exceptionTag}</span>
                        ) : (
                          <span style={{ color: '#c0c4cc' }}>-</span>
                        )}
                      </td>
                      <td>
                        <div class="action-btns">
                          <button
                            class="btn btn-sm btn-default"
                            onClick={() => route(`/cert/${app.id}`)}
                          >
                            详情
                          </button>
                          <button
                            class="btn btn-sm btn-primary"
                            onClick={() => setShowProcess(app)}
                          >
                            处理
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
            )}
          </tbody>
        </table>
      </div>

      {showProcess && (
        <Modal
          title="处理月底队列证书申请单"
          onClose={() => setShowProcess(null)}
          width={640}
        >
          <ProcessCertificateModal
            app={showProcess}
            user={user}
            users={users}
            onClose={() => setShowProcess(null)}
            onSuccess={handleProcess}
          />
        </Modal>
      )}
    </div>
  );
}
