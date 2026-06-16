import { createSignal, createEffect, Show } from 'solid-js';
import { api } from '../api';

export default function ImportPage() {
  const [activeTab, setActiveTab] = useState('import');
  const [importResult, setImportResult] = useState(null);
  const [batches, setBatches] = useState([]);
  const [selectedBatch, setSelectedBatch] = useState(null);
  const [batchRecords, setBatchRecords] = useState([]);
  const [showBatchDetail, setShowBatchDetail] = useState(false);
  const [loading, setLoading] = useState(false);
  const [demoData, setDemoData] = useState([
    { patient_name: '测试患者一', patient_gender: '男', patient_age: 45, diagnosis: '腰椎间盘突出', therapy_items: '针灸、推拿', schedule_date: '2024-06-25', schedule_time: '09:00', remark: '' },
    { patient_name: '测试患者二', patient_gender: '女', patient_age: 55, diagnosis: '颈椎病', therapy_items: '颈椎牵引', schedule_date: '2024-06-25', schedule_time: '10:30', remark: '首次治疗' },
    { patient_name: '测试患者三', patient_gender: '男', patient_age: 60, diagnosis: '肩周炎', therapy_items: '针灸、电疗', schedule_date: '2024-06-26', schedule_time: '14:00', remark: '' },
    { patient_name: '王大明', patient_gender: '男', patient_age: 45, diagnosis: '腰椎间盘突出', therapy_items: '针灸、推拿、拔罐', schedule_date: '2024-06-18', schedule_time: '09:00', remark: '重复数据，用于测试冲突' },
  ]);
  const [user, setUser] = useState(null);

  const tabs = [
    { key: 'import', label: '批量导入' },
    { key: 'history', label: '导入记录' },
    { key: 'correction', label: '补正处理' },
  ];

  createEffect(() => {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      setUser(JSON.parse(userStr));
    }
    loadBatches();
  });

  const loadBatches = async () => {
    try {
      const data = await api.getImportBatches({ page: 1, page_size: 20 });
      setBatches(data.items || []);
    } catch (e) {
      console.error(e);
    }
  };

  const handleImport = async () => {
    setLoading(true);
    try {
      const result = await api.importOrders(demoData());
      setImportResult(result);
      loadBatches();
    } catch (e) {
      alert(e.message);
    } finally {
      setLoading(false);
    }
  };

  const loadBatchDetail = async (batch) => {
    setSelectedBatch(batch);
    try {
      const records = await api.getBatchRecords(batch.id);
      setBatchRecords(records);
      setShowBatchDetail(true);
    } catch (e) {
      console.error(e);
    }
  };

  const handleRetry = async (record, overwrite = false) => {
    try {
      await api.retryImport(record.id, overwrite);
      loadBatchDetail(selectedBatch());
      loadBatches();
    } catch (e) {
      alert(e.message);
    }
  };

  const statusColors = {
    success: '#52c41a',
    failed: '#ff4d4f',
    conflict: '#faad14',
  };

  const statusLabels = {
    success: '成功',
    failed: '失败',
    conflict: '冲突',
  };

  const failedAndConflictRecords = () => {
    return batchRecords().filter(r => r.status === 'failed' || r.status === 'conflict');
  };

  return (
    <div>
      <div class="card">
        <h2 class="card-title">批量导入理疗服务单</h2>

        <div class="tabs">
          {tabs.map(tab => (
            <div
              class={`tab-item ${activeTab() === tab.key ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.label}
            </div>
          ))}
        </div>

        <Show when={activeTab() === 'import'}>
          <div class="mb-16">
            <h3 style={{ fontSize: '15px', marginBottom: '12px' }}>📝 待导入数据预览</h3>
            <table class="table">
              <thead>
                <tr>
                  <th>序号</th>
                  <th>患者姓名</th>
                  <th>性别</th>
                  <th>年龄</th>
                  <th>诊断</th>
                  <th>理疗项目</th>
                  <th>排班日期</th>
                  <th>排班时间</th>
                  <th>备注</th>
                </tr>
              </thead>
              <tbody>
                {demoData().map((item, idx) => (
                  <tr>
                    <td>{idx + 1}</td>
                    <td>{item.patient_name}</td>
                    <td>{item.patient_gender}</td>
                    <td>{item.patient_age}</td>
                    <td>{item.diagnosis}</td>
                    <td>{item.therapy_items}</td>
                    <td>{item.schedule_date}</td>
                    <td>{item.schedule_time}</td>
                    <td style={{ fontSize: '12px', color: '#888' }}>{item.remark || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div class="mb-16" style={{ padding: '16px', background: '#f6ffed', borderRadius: '4px' }}>
            <p style={{ color: '#52c41a', fontSize: '13px', marginBottom: '8px' }}>💡 导入说明：</p>
            <ul style={{ color: '#666', fontSize: '13px', paddingLeft: '20px' }}>
              <li>系统会根据「患者姓名 + 排班日期 + 排班时间」判断是否重复</li>
              <li>新增：无重复的记录直接创建</li>
              <li>冲突：存在重复的记录标记为冲突，可选择覆盖</li>
              <li>失败记录会保留，支持重试</li>
            </ul>
          </div>

          <div class="flex justify-between items-center">
            <span style={{ color: '#888', fontSize: '13px' }}>
              共 {demoData().length} 条待导入数据
            </span>
            <button
              class="btn btn-primary"
              onClick={handleImport}
              disabled={loading()}
            >
              {loading() ? '导入中...' : '开始批量导入'}
            </button>
          </div>

          <Show when={importResult()}>
            <div style={{ marginTop: '24px', padding: '20px', background: '#f5f5f5', borderRadius: '8px' }}>
              <h4 style={{ marginBottom: '16px' }}>✅ 导入结果</h4>
              <div class="import-result">
                <div class="import-stat">
                  <div class="num">{importResult().total}</div>
                  <div class="label">总计</div>
                </div>
                <div class="import-stat success">
                  <div class="num">{importResult().success}</div>
                  <div class="label">成功(新增)</div>
                </div>
                <div class="import-stat conflict">
                  <div class="num">{importResult().conflict_count}</div>
                  <div class="label">冲突</div>
                </div>
                <div class="import-stat failed">
                  <div class="num">{importResult().failed}</div>
                  <div class="label">失败</div>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <button class="btn btn-default" onClick={() => setActiveTab('history')}>
                  查看导入记录 →
                </button>
              </div>
            </div>
          </Show>
        </Show>

        <Show when={activeTab() === 'history'}>
          <table class="table">
            <thead>
              <tr>
                <th>批次号</th>
                <th>总计</th>
                <th>成功</th>
                <th>失败</th>
                <th>冲突</th>
                <th>覆盖</th>
                <th>操作人</th>
                <th>状态</th>
                <th>导入时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {batches().map(batch => (
                <tr>
                  <td style={{ fontSize: '12px', color: '#666' }}>{batch.batch_no}</td>
                  <td>{batch.total_count}</td>
                  <td style={{ color: '#52c41a' }}>{batch.success_count}</td>
                  <td style={{ color: '#ff4d4f' }}>{batch.failed_count}</td>
                  <td style={{ color: '#faad14' }}>{batch.conflict_count}</td>
                  <td>{batch.overwrite_count}</td>
                  <td>{batch.operator_name}</td>
                  <td>
                    <span
                      class="status-tag"
                      style={{ background: batch.status === 'completed' ? '#52c41a' : '#faad14' }}
                    >
                      {batch.status === 'completed' ? '完成' : '处理中'}
                    </span>
                  </td>
                  <td style={{ fontSize: '12px' }}>
                    {new Date(batch.created_at).toLocaleString('zh-CN')}
                  </td>
                  <td>
                    <span class="link" onClick={() => loadBatchDetail(batch)}>查看详情</span>
                  </td>
                </tr>
              ))}
              {batches().length === 0 && (
                <tr>
                  <td colspan="10" style={{ textAlign: 'center', color: '#999', padding: '40px' }}>
                    暂无导入记录
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Show>

        <Show when={activeTab() === 'correction'}>
          <h3 style={{ fontSize: '15px', marginBottom: '12px' }}>🔧 补正处理</h3>
          <p style={{ color: '#666', marginBottom: '16px', fontSize: '13px' }}>
            处理导入失败和冲突的记录，支持重试和覆盖操作
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            {batches().filter(b => b.failed_count > 0 || b.conflict_count > 0).length > 0 ? (
              batches()
                .filter(b => b.failed_count > 0 || b.conflict_count > 0)
                .map(batch => (
                  <div
                    style={{
                      padding: '16px',
                      border: '1px solid #e8e8e8',
                      borderRadius: '6px',
                      cursor: 'pointer',
                    }}
                    onClick={() => loadBatchDetail(batch)}
                  >
                    <div style={{ fontWeight: '500', marginBottom: '8px' }}>
                      {batch.batch_no}
                    </div>
                    <div style={{ fontSize: '13px', color: '#666', marginBottom: '8px' }}>
                      失败：{batch.failed_count} 条，冲突：{batch.conflict_count} 条
                    </div>
                    <div style={{ fontSize: '12px', color: '#999' }}>
                      {new Date(batch.created_at).toLocaleString('zh-CN')}
                    </div>
                  </div>
                ))
            ) : (
              <div style={{ gridColumn: '1 / -1', textAlign: 'center', color: '#999', padding: '40px' }}>
                暂无需要补正的记录
              </div>
            )}
          </div>
        </Show>
      </div>

      <Show when={showBatchDetail() && selectedBatch()}>
        <div class="modal-overlay" onClick={() => setShowBatchDetail(false)}>
          <div class="modal" style={{ width: '800px' }} onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <span class="modal-title">导入批次详情 - {selectedBatch().batch_no}</span>
              <span class="modal-close" onClick={() => setShowBatchDetail(false)}>×</span>
            </div>
            <div class="modal-body">
              <table class="table">
                <thead>
                  <tr>
                    <th>行号</th>
                    <th>服务单号</th>
                    <th>状态</th>
                    <th>重试次数</th>
                    <th>错误信息</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {batchRecords().map(record => (
                    <tr>
                      <td>{record.row_index}</td>
                      <td style={{ fontSize: '12px', color: '#666' }}>{record.order_no}</td>
                      <td>
                        <span
                          class="status-tag"
                          style={{ background: statusColors[record.status] || '#999' }}
                        >
                          {statusLabels[record.status] || record.status}
                        </span>
                      </td>
                      <td>{record.retry_count}</td>
                      <td style={{ fontSize: '12px', color: '#ff4d4f' }}>
                        {record.error_message || '-'}
                      </td>
                      <td>
                        {record.status === 'failed' && (
                          <button
                            class="btn btn-primary btn-sm"
                            onClick={() => handleRetry(record)}
                          >
                            重试
                          </button>
                        )}
                        {record.status === 'conflict' && (
                          <button
                            class="btn btn-success btn-sm"
                            onClick={() => handleRetry(record, true)}
                          >
                            覆盖导入
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div class="modal-footer">
              <button class="btn btn-default" onClick={() => setShowBatchDetail(false)}>关闭</button>
            </div>
          </div>
        </div>
      </Show>
    </div>
  );
}

function useState(initial) {
  const [s, setS] = createSignal(initial);
  return [s, setS];
}
