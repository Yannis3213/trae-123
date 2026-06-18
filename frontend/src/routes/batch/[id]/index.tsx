import { component$, useSignal } from '@builder.io/qwik';
import { routeLoader$, useNavigate } from '@builder.io/qwik-city';
import { api } from '~/api';
import {
  BatchOperation,
  BatchOperationItem,
  EXCEPTION_LABELS,
  STATUS_LABELS,
  ROLE_LABELS,
} from '~/types';
import AppHeader, { getAuthToken, getAuthUser } from '~/components/app-header';

export const useBatchDetailLoader = routeLoader$(async ({ params, cookie, redirect }) => {
  const token = getAuthToken(cookie);
  const user = getAuthUser(cookie);
  if (!token) throw redirect(302, '/login');
  const id = Number(params.id);
  const [batch, items] = await Promise.all([
    api.getBatch(token, id),
    api.getBatchItems(token, id),
  ]);
  return { batch: batch as BatchOperation, items: items as BatchOperationItem[], user };
});

export default component$(() => {
  const loader = useBatchDetailLoader();
  const nav = useNavigate();
  const batch = loader.value.batch;
  const items = loader.value.items;
  const user = loader.value.user;
  const activeTab = useSignal<'all' | 'success' | 'failed' | 'skipped'>('all');

  const successItems = items.filter(i => i.result === 'success');
  const failedItems = items.filter(i => i.result === 'failed');
  const skippedItems = items.filter(i => i.result === 'skipped');

  const getTypeLabel = (type: string) => {
    if (type === 'batch_close') return '批量复核关闭';
    return type;
  };

  const getResultLabel = (result: string) => {
    if (result === 'success') return '成功';
    if (result === 'failed') return '失败';
    if (result === 'skipped') return '跳过';
    return result;
  };

  const getResultColor = (result: string) => {
    if (result === 'success') return '#52c41a';
    if (result === 'failed') return '#f5222d';
    if (result === 'skipped') return '#faad14';
    return '#1890ff';
  };

  const filteredItems =
    activeTab.value === 'all' ? items :
    activeTab.value === 'success' ? successItems :
    activeTab.value === 'failed' ? failedItems : skippedItems;

  return (
    <div class="page">
      <AppHeader />
      <div class="container">
        <div class="page-header">
          <div>
            <button class="btn btn-default" style={{ marginBottom: '8px' }} onClick$={() => nav('/batch')}>
              ← 返回批次列表
            </button>
            <h2>
              批次详情
              <span style={{ fontFamily: 'monospace', color: '#1890ff', marginLeft: '12px', fontSize: '18px' }}>
                {batch.batchNo}
              </span>
            </h2>
          </div>
        </div>

        <div class="card">
          <div class="card-header">批次概览</div>
          <div class="card-body">
            <div class="detail-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
              <div>
                <div class="label">操作类型</div>
                <div class="value">{getTypeLabel(batch.operationType)}</div>
              </div>
              <div>
                <div class="label">操作人</div>
                <div class="value">
                  {batch.operator?.realName || '-'}
                  <div style={{ fontSize: '12px', color: '#8c8c8c' }}>
                    {batch.operator ? ROLE_LABELS[batch.operator.role] : ''}
                  </div>
                </div>
              </div>
              <div>
                <div class="label">创建时间</div>
                <div class="value" style={{ fontSize: '14px' }}>
                  {new Date(batch.createdAt).toLocaleString('zh-CN')}
                </div>
              </div>
              <div>
                <div class="label">规则版本</div>
                <div class="value" style={{ fontFamily: 'monospace' }}>
                  {batch.ruleVersion}
                  {batch.ruleSnapshotDate && (
                    <div style={{ fontSize: '12px', color: '#8c8c8c' }}>
                      快照日：{batch.ruleSnapshotDate}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid #f0f0f0' }}>
              <div style={{ display: 'flex', gap: '24px', marginBottom: '8px' }}>
                <div style={{ flex: 1, textAlign: 'center', padding: '12px', background: '#f6ffed', borderRadius: '6px' }}>
                  <div style={{ fontSize: '24px', fontWeight: 700, color: '#52c41a' }}>{batch.successCount}</div>
                  <div style={{ fontSize: '12px', color: '#52c41a' }}>成功</div>
                </div>
                <div style={{ flex: 1, textAlign: 'center', padding: '12px', background: '#fff1f0', borderRadius: '6px' }}>
                  <div style={{ fontSize: '24px', fontWeight: 700, color: '#f5222d' }}>{batch.failedCount}</div>
                  <div style={{ fontSize: '12px', color: '#f5222d' }}>失败</div>
                </div>
                <div style={{ flex: 1, textAlign: 'center', padding: '12px', background: '#fffbe6', borderRadius: '6px' }}>
                  <div style={{ fontSize: '24px', fontWeight: 700, color: '#faad14' }}>{batch.skippedCount}</div>
                  <div style={{ fontSize: '12px', color: '#faad14' }}>跳过</div>
                </div>
                <div style={{ flex: 1, textAlign: 'center', padding: '12px', background: '#e6f7ff', borderRadius: '6px' }}>
                  <div style={{ fontSize: '24px', fontWeight: 700, color: '#1890ff' }}>{batch.totalCount}</div>
                  <div style={{ fontSize: '12px', color: '#1890ff' }}>总计</div>
                </div>
              </div>
            </div>

            {batch.summary && (
              <div style={{ marginTop: '12px', padding: '10px 12px', background: '#fafafa', borderRadius: '4px', fontSize: '13px', color: '#595959' }}>
                <b>执行摘要：</b>{batch.summary}
              </div>
            )}
          </div>
        </div>

        <div class="card">
          <div class="card-header">单据明细</div>
          <div class="card-body">
            <div class="tabs">
              <button
                class={{ 'tab-btn': true, active: activeTab.value === 'all' }}
                onClick$={() => activeTab.value = 'all'}
              >
                全部 ({items.length})
              </button>
              <button
                class={{ 'tab-btn': true, active: activeTab.value === 'success' }}
                onClick$={() => activeTab.value = 'success'}
              >
                成功 ({successItems.length})
              </button>
              <button
                class={{ 'tab-btn': true, active: activeTab.value === 'failed' }}
                onClick$={() => activeTab.value = 'failed'}
              >
                失败 ({failedItems.length})
              </button>
              <button
                class={{ 'tab-btn': true, active: activeTab.value === 'skipped' }}
                onClick$={() => activeTab.value = 'skipped'}
              >
                跳过 ({skippedItems.length})
              </button>
            </div>

            {filteredItems.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '30px', color: '#8c8c8c' }}>
                该分类下无数据
              </div>
            ) : (
              <table class="data-table" style={{ marginTop: '12px' }}>
                <thead>
                  <tr>
                    <th>结果</th>
                    <th>申请单号</th>
                    <th>处理前状态</th>
                    <th>异常类型</th>
                    <th>截止日期</th>
                    <th>原因 / 说明</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.map(item => (
                    <tr key={item.id}>
                      <td>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '2px 8px',
                            borderRadius: '10px',
                            fontSize: '12px',
                            fontWeight: 600,
                            color: getResultColor(item.result),
                            background: item.result === 'success' ? '#f6ffed' :
                                       item.result === 'failed' ? '#fff1f0' : '#fffbe6',
                          }}
                        >
                          {getResultLabel(item.result)}
                        </span>
                      </td>
                      <td style={{ fontFamily: 'monospace' }}>{item.applicationNo || '-'}</td>
                      <td>{item.statusBefore ? STATUS_LABELS[item.statusBefore as any] || item.statusBefore : '-'}</td>
                      <td>
                        {item.exceptionType ? (
                          <span style={{ color: '#fa8c16' }}>
                            {EXCEPTION_LABELS[item.exceptionType as any] || item.exceptionType}
                          </span>
                        ) : '-'}
                      </td>
                      <td>{item.deadline || '-'}</td>
                      <td style={{ fontSize: '12px', color: item.result === 'failed' ? '#f5222d' : '#595959', maxWidth: '300px' }}>
                        {item.reason || '-'}
                      </td>
                      <td>
                        {item.applicationId && (
                          <button class="btn btn-link" onClick$={() => nav(`/applications/${item.applicationId}`)}>
                            查看单据
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});
