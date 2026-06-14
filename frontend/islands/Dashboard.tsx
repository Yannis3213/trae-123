import { useEffect, useState } from 'preact/hooks';
import Layout, { PageHeader, StatCard, Card, StatusBadge, WarningBadge, Button, formatDate } from './AppLayout.tsx';
import { apiFetch, Approval, getUser, User, ROLE_SHORT } from '../utils/api.ts';

export default function Dashboard() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<any>({});
  const [recent, setRecent] = useState<Approval[]>([]);
  const [warningSummary, setWarningSummary] = useState<any>({ overdue: [], warning: [], normal: [] });

  useEffect(() => {
    const u = getUser();
    if (!u) {
      window.location.href = '/login';
      return;
    }
    setUser(u);
    Promise.all([
      apiFetch<{ list: Approval[]; stats: any }>('/approvals'),
      apiFetch<{ normal: Approval[]; warning: Approval[]; overdue: Approval[] }>('/approvals/warnings/list'),
    ]).then(([listRes, warnRes]) => {
      if (listRes.code === 0 && listRes.data) {
        setStats(listRes.data.stats || {});
        setRecent(listRes.data.list.slice(0, 8));
      }
      if (warnRes.code === 0 && warnRes.data) {
        setWarningSummary({
          overdue: (warnRes.data.overdue || []).slice(0, 5),
          warning: (warnRes.data.warning || []).slice(0, 5),
          normal: (warnRes.data.normal || []).slice(0, 5),
        });
      }
    }).finally(() => setLoading(false));
  }, []);

  if (!user) {
    return <div style={{ padding: 40, color: '#64748b' }}>正在校验登录态...</div>;
  }

  const overdueCount = warningSummary.overdue?.length || 0;
  const warningCount = warningSummary.warning?.length || 0;
  const normalCount = warningSummary.normal?.length || 0;

  return (
    <Layout active="dashboard">
      <PageHeader
        title={`欢迎回来，${user.realName} 👋`}
        subtitle={`${ROLE_SHORT[user.role] || user.roleName} · 今天是 ${formatDate(new Date().toISOString()).substring(0, 16)} · 月底集中处理装修审批单`}
        right={
          <div style={{ display: 'flex', gap: 8 }}>
            <Button variant="ghost" onClick={() => window.location.href = '/approvals'}>📋 装修申请</Button>
            <Button variant="warning" onClick={() => window.location.href = '/warnings'}>⚠️ 到期预警</Button>
            <Button variant="success" onClick={() => window.location.href = '/batch'}>⚡ 批量处理</Button>
          </div>
        }
      />

      <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 20 }}>
        <Card>
          <div style={{
            display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: 14
          }}>
            <StatCard label="待接单" value={stats.pending_accept || 0} color="#f59e0b" icon="📥" hint="维修主管处理中"
              onClick={() => window.location.href = '/approvals?status=pending_accept'} />
            <StatCard label="已接单(处理中)" value={stats.accepted || 0} color="#3b82f6" icon="🔧" hint="审核主管队列"
              onClick={() => window.location.href = '/approvals?status=accepted'} />
            <StatCard label="复核中" value={stats.reviewing || 0} color="#ec4899" icon="🔍" hint="项目经理复核"
              onClick={() => window.location.href = '/approvals?status=reviewing'} />
            <StatCard label="退回补正" value={stats.returned || 0} color="#ef4444" icon="📝" hint="客服管家补正"
              onClick={() => window.location.href = '/approvals?status=returned'} />
            <StatCard label="验收通过" value={stats.passed || 0} color="#10b981" icon="✅" hint="已归档"
              onClick={() => window.location.href = '/approvals?status=passed'} />
            <div style={{
              padding: 16, borderRadius: 12,
              background: overdueCount > 0
                ? 'linear-gradient(135deg, #ef444418 0%, #fecaca33 100%)'
                : 'linear-gradient(135deg, #10b98112 0%, #bbf7d033 100%)',
              border: `1px solid ${overdueCount > 0 ? '#ef444433' : '#10b98133'}`
            }}>
              <div style={{ fontSize: 12, color: '#475569', marginBottom: 6 }}>⚠️ 预警汇总</div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 14 }}>
                <div>
                  <div style={{ fontSize: 11, color: '#ef4444', fontWeight: 600 }}>逾期</div>
                  <div style={{ fontSize: 26, fontWeight: 700, color: '#ef4444' }}>{overdueCount}</div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: '#f59e0b', fontWeight: 600 }}>临期</div>
                  <div style={{ fontSize: 26, fontWeight: 700, color: '#f59e0b' }}>{warningCount}</div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: '#10b981', fontWeight: 600 }}>正常</div>
                  <div style={{ fontSize: 26, fontWeight: 700, color: '#10b981' }}>{normalCount}</div>
                </div>
              </div>
            </div>
          </div>
        </Card>

        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 20 }}>
          <Card>
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              marginBottom: 14, paddingBottom: 12, borderBottom: '1px solid #e2e8f0'
            }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
                📋 最近装修审批单
              </h3>
              <a href="/approvals" style={{ fontSize: 12, color: '#3b82f6', textDecoration: 'none' }}>查看全部 →</a>
            </div>
            {loading
              ? <div style={{ padding: '20px', color: '#64748b' }}>加载中...</div>
              : recent.length === 0
                ? <div style={{ padding: '20px', color: '#94a3b8', textAlign: 'center' }}>暂无数据</div>
                : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                      <thead>
                        <tr style={{ color: '#64748b' }}>
                          <th style={{ textAlign: 'left', padding: '8px 10px', borderBottom: '1px solid #f1f5f9' }}>单号</th>
                          <th style={{ textAlign: 'left', padding: '8px 10px', borderBottom: '1px solid #f1f5f9' }}>业主/房号</th>
                          <th style={{ textAlign: 'left', padding: '8px 10px', borderBottom: '1px solid #f1f5f9' }}>状态</th>
                          <th style={{ textAlign: 'left', padding: '8px 10px', borderBottom: '1px solid #f1f5f9' }}>预警</th>
                          <th style={{ textAlign: 'left', padding: '8px 10px', borderBottom: '1px solid #f1f5f9' }}>当前处理人</th>
                          <th style={{ textAlign: 'right', padding: '8px 10px', borderBottom: '1px solid #f1f5f9' }}>操作</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recent.map(a => (
                          <tr key={a.id}>
                            <td style={{ padding: '10px', borderBottom: '1px solid #f8fafc', fontWeight: 600, color: '#0f172a' }}>{a.approval_no}</td>
                            <td style={{ padding: '10px', borderBottom: '1px solid #f8fafc' }}>
                              {a.applicant_name} <span style={{ color: '#64748b' }}>· {a.room_no}</span>
                            </td>
                            <td style={{ padding: '10px', borderBottom: '1px solid #f8fafc' }}><StatusBadge status={a.status} /></td>
                            <td style={{ padding: '10px', borderBottom: '1px solid #f8fafc' }}><WarningBadge level={a.warning_level} small /></td>
                            <td style={{ padding: '10px', borderBottom: '1px solid #f8fafc', color: '#475569' }}>
                              {a.handlerName || a.creatorName || '-'}
                            </td>
                            <td style={{ padding: '10px', borderBottom: '1px solid #f8fafc', textAlign: 'right' }}>
                              <a href={`/approvals/${a.id}`} style={{
                                color: '#3b82f6', textDecoration: 'none', fontSize: 12, fontWeight: 600
                              }}>办理 →</a>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
          </Card>

          <Card>
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              marginBottom: 14, paddingBottom: 12, borderBottom: '1px solid #e2e8f0'
            }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
                🔔 到期预警队列
              </h3>
              <a href="/warnings" style={{ fontSize: 12, color: '#3b82f6', textDecoration: 'none' }}>预警中心 →</a>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(warningSummary.overdue || []).map((a: Approval) => (
                <a href={`/approvals/${a.id}`} key={`o-${a.id}`} style={{
                  display: 'flex', alignItems: 'center', gap: 10, padding: 10,
                  borderRadius: 8, border: '1px solid #fecaca', background: '#fef2f2',
                  textDecoration: 'none', color: 'inherit'
                }}>
                  <WarningBadge level="overdue" small />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: '#991b1b' }}>{a.approval_no}</div>
                    <div style={{ fontSize: 11, color: '#b91c1c' }}>{a.applicant_name} · {a.room_no}</div>
                  </div>
                </a>
              ))}
              {(warningSummary.warning || []).map((a: Approval) => (
                <a href={`/approvals/${a.id}`} key={`w-${a.id}`} style={{
                  display: 'flex', alignItems: 'center', gap: 10, padding: 10,
                  borderRadius: 8, border: '1px solid #fde68a', background: '#fffbeb',
                  textDecoration: 'none', color: 'inherit'
                }}>
                  <WarningBadge level="warning" small />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: '#92400e' }}>{a.approval_no}</div>
                    <div style={{ fontSize: 11, color: '#a16207' }}>{a.applicant_name} · {a.room_no}</div>
                  </div>
                </a>
              ))}
              {(warningSummary.normal || []).slice(0, 3).map((a: Approval) => (
                <a href={`/approvals/${a.id}`} key={`n-${a.id}`} style={{
                  display: 'flex', alignItems: 'center', gap: 10, padding: 10,
                  borderRadius: 8, border: '1px solid #dcfce7', background: '#f0fdf4',
                  textDecoration: 'none', color: 'inherit'
                }}>
                  <WarningBadge level="normal" small />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: '#166534' }}>{a.approval_no}</div>
                    <div style={{ fontSize: 11, color: '#15803d' }}>{a.applicant_name} · {a.room_no}</div>
                  </div>
                </a>
              ))}
              {overdueCount === 0 && warningCount === 0 && normalCount === 0 && !loading && (
                <div style={{ padding: 20, color: '#94a3b8', textAlign: 'center', fontSize: 12 }}>暂无预警单据</div>
              )}
            </div>
          </Card>
        </div>

        <Card>
          <h3 style={{
            margin: '0 0 14px 0', fontSize: 16, fontWeight: 700, color: '#0f172a',
            paddingBottom: 12, borderBottom: '1px solid #e2e8f0'
          }}>
            🧭 角色导航快捷操作
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}>
            <div style={{
              padding: 18, borderRadius: 10,
              background: 'linear-gradient(135deg, #0ea5e915 0%, #e0f2fe33 100%)',
              border: '1px solid #0ea5e933'
            }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#0369a1', marginBottom: 6 }}>
                🏠 客服管家 (kefu)
              </div>
              <div style={{ fontSize: 11, color: '#475569', lineHeight: 1.8 }}>
                · 创建装修审批单<br />
                · 退回补正后提交<br />
                · 上传装修材料附件
              </div>
              <Button size="sm" variant="primary" style={{ marginTop: 10 }}
                onClick={() => window.location.href = '/approvals'}>进入工作台</Button>
            </div>
            <div style={{
              padding: 18, borderRadius: 10,
              background: 'linear-gradient(135deg, #3b82f615 0%, #dbeafe33 100%)',
              border: '1px solid #3b82f633'
            }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#1d4ed8', marginBottom: 6 }}>
                🔧 维修主管 (weixiu)
              </div>
              <div style={{ fontSize: 11, color: '#475569', lineHeight: 1.8 }}>
                · 接单处理待办<br />
                · 资料审核/现场巡检<br />
                · 批量推进状态流转
              </div>
              <Button size="sm" variant="primary" style={{ marginTop: 10 }}
                onClick={() => window.location.href = '/batch'}>进入处理</Button>
            </div>
            <div style={{
              padding: 18, borderRadius: 10,
              background: 'linear-gradient(135deg, #8b5cf615 0%, #ede9fe33 100%)',
              border: '1px solid #8b5cf633'
            }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#6d28d9', marginBottom: 6 }}>
                🏗️ 项目经理 (xiangmu)
              </div>
              <div style={{ fontSize: 11, color: '#475569', lineHeight: 1.8 }}>
                · 复核已巡检单据<br />
                · 验收通过 / 退回<br />
                · 月底集中处理归档
              </div>
              <Button size="sm" variant="primary" style={{ marginTop: 10 }}
                onClick={() => window.location.href = '/approvals?status=reviewing'}>复核单据</Button>
            </div>
          </div>
        </Card>
      </div>
    </Layout>
  );
}
