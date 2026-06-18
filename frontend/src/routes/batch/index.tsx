import { component$ } from '@builder.io/qwik';
import { routeLoader$, useNavigate } from '@builder.io/qwik-city';
import { api } from '~/api';
import { BatchOperation, ROLE_LABELS } from '~/types';
import AppHeader, { getAuthToken, getAuthUser } from '~/components/app-header';

export const useBatchListLoader = routeLoader$(async ({ cookie, redirect }) => {
  const token = getAuthToken(cookie);
  const user = getAuthUser(cookie);
  if (!token) throw redirect(302, '/login');
  const batches = await api.getBatches(token);
  return { batches: batches as BatchOperation[], user };
});

export default component$(() => {
  const loader = useBatchListLoader();
  const nav = useNavigate();
  const batches = loader.value.batches;

  const getTypeLabel = (type: string) => {
    if (type === 'batch_close') return '批量复核关闭';
    return type;
  };

  return (
    <div class="page">
      <AppHeader />
      <div class="container">
        <div class="page-header">
          <h2>批次办理台账</h2>
          <button class="btn btn-default" onClick$={() => nav('/applications')}>← 返回申请列表</button>
        </div>

        <div class="card">
          {batches.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#8c8c8c' }}>
              暂无批次记录
            </div>
          ) : (
            <table class="data-table">
              <thead>
                <tr>
                  <th>批次号</th>
                  <th>操作类型</th>
                  <th>操作人</th>
                  <th>总数</th>
                  <th>成功</th>
                  <th>失败</th>
                  <th>跳过</th>
                  <th>规则版本</th>
                  <th>创建时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {batches.map(b => (
                  <tr key={b.id}>
                    <td>
                      <span style={{ fontFamily: 'monospace', fontWeight: 600, color: '#1890ff' }}>
                        {b.batchNo}
                      </span>
                    </td>
                    <td>{getTypeLabel(b.operationType)}</td>
                    <td>
                      {b.operator?.realName || '-'}
                      <div style={{ fontSize: '12px', color: '#8c8c8c' }}>
                        {b.operator ? ROLE_LABELS[b.operator.role] : ''}
                      </div>
                    </td>
                    <td style={{ fontWeight: 600 }}>{b.totalCount}</td>
                    <td style={{ color: '#52c41a', fontWeight: 600 }}>{b.successCount}</td>
                    <td style={{ color: '#f5222d', fontWeight: 600 }}>{b.failedCount}</td>
                    <td style={{ color: '#faad14', fontWeight: 600 }}>{b.skippedCount}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>
                      {b.ruleVersion}
                      {b.ruleSnapshotDate && (
                        <div style={{ color: '#8c8c8c' }}>{b.ruleSnapshotDate}</div>
                      )}
                    </td>
                    <td style={{ fontSize: '12px', color: '#595959' }}>
                      {new Date(b.createdAt).toLocaleString('zh-CN')}
                    </td>
                    <td>
                      <button class="btn btn-link" onClick$={() => nav(`/batch/${b.id}`)}>
                        查看详情
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
});
