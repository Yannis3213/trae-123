import { createSignal, createEffect, Show, For } from 'solid-js';
import { api, statusMap } from '../api';

const IMPORT_STATUS_MAP = {
  success: { label: '成功', color: '#52c41a' },
  failed: { label: '失败', color: '#f5222d' },
  conflict: { label: '冲突', color: '#faad14' },
};

export default function ImportPage() {
  const [activeTab, setActiveTab] = createSignal('import');
  const [batches, setBatches] = createSignal([]);
  const [batchRecords, setBatchRecords] = createSignal([]);
  const [selectedBatchId, setSelectedBatchId] = createSignal(null);
  const [loading, setLoading] = createSignal(false);
  const [actioningId, setActioningId] = createSignal(null);

  const [importForm, setImportForm] = createSignal([
    {
      patient_name: '',
      patient_gender: '男',
      patient_age: 30,
      diagnosis: '',
      therapy_items: '',
      schedule_date: new Date().toISOString().slice(0, 10),
      schedule_time: '09:00',
      remark: '',
    },
  ]);

  const loadBatches = async () => {
    setLoading(true);
    try {
      const data = await api.getImportBatches({ page: 1, page_size: 20 });
      setBatches(data.items || []);
    } catch (err) {
      console.error('加载批次失败:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadBatchRecords = async (batchId) => {
    setSelectedBatchId(batchId);
    try {
      const records = await api.getBatchRecords(batchId);
      setBatchRecords(records || []);
    } catch (err) {
      alert('加载导入记录失败：' + err.message);
    }
  };

  createEffect(() => {
    if (activeTab() === 'history' || activeTab() === 'fix') {
      loadBatches();
    }
  });

  const parseRawData = (raw) => {
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  };

  const addImportRow = () => {
    setImportForm([
      ...importForm(),
      {
        patient_name: '',
        patient_gender: '男',
        patient_age: 30,
        diagnosis: '',
        therapy_items: '',
        schedule_date: new Date().toISOString().slice(0, 10),
        schedule_time: '09:00',
        remark: '',
      },
    ]);
  };

  const removeImportRow = (idx) => {
    const arr = [...importForm()];
    arr.splice(idx, 1);
    setImportForm(arr);
  };

  const updateImportRow = (idx, field, value) => {
    const arr = [...importForm()];
    arr[idx][field] = field === 'patient_age' ? parseInt(value) || 0 : value;
    setImportForm(arr);
  };

  const handleImport = async () => {
    const valid = importForm().filter(r => r.patient_name.trim() && r.therapy_items.trim());
    if (valid.length === 0) {
      alert('请至少填写一条有效的导入数据（患者姓名和理疗项目必填）');
      return;
    }

    if (!confirm(`确认导入 ${valid.length} 条数据？`)) return;

    setLoading(true);
    try {
      const result = await api.importOrders(valid);
      alert(`导入完成！共${result.total}条，成功${result.success}条，失败${result.failed}条，冲突${result.conflict_count}条`);
      setActiveTab('history');
      loadBatches();
    } catch (err) {
      alert('导入失败：' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = async (recordId, overwrite = false) => {
    if (overwrite) {
      if (!confirm('确认覆盖冲突的服务单？此操作将更新已有服务单的数据。')) return;
    }
    setActioningId(recordId);
    try {
      await api.retryImport(recordId, overwrite);
      alert('操作成功');
      loadBatches();
      if (selectedBatchId()) {
        loadBatchRecords(selectedBatchId());
      }
    } catch (err) {
      alert('操作失败：' + err.message);
    } finally {
      setActioningId(null);
    }
  };

  return (
    <div>
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">批量导入管理</h2>
        </div>

        <div class="tabs">
          <button
            class={`tab-item ${activeTab() === 'import' ? 'active' : ''}`}
            onClick={() => setActiveTab('import')}
          >
            导入
          </button>
          <button
            class={`tab-item ${activeTab() === 'history' ? 'active' : ''}`}
            onClick={() => setActiveTab('history')}
          >
            导入历史
          </button>
          <button
            class={`tab-item ${activeTab() === 'fix' ? 'active' : ''}`}
            onClick={() => setActiveTab('fix')}
          >
            补正处理
          </button>
        </div>

        <div style="padding: 20px;">
          <Show when={activeTab() === 'import'}>
            <div>
              <div style="marginBottom: 16px; display: flex; justifyContent: space-between; alignItems: center;">
                <p style="color: #666; margin: 0;">请填写要导入的理疗服务单数据</p>
                <button class="btn btn-default" onClick={addImportRow}>+ 添加一行</button>
              </div>

              <div class="table-container">
                <table class="table">
                  <thead>
                    <tr>
                      <th>患者姓名</th>
                      <th>性别</th>
                      <th>年龄</th>
                      <th>诊断</th>
                      <th>理疗项目</th>
                      <th>排班日期</th>
                      <th>排班时间</th>
                      <th>备注</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={importForm()}>
                      {(row, idx) => (
                        <tr>
                          <td>
                            <input class="form-input" style="width: 100px;" value={row.patient_name} onInput={(e) => updateImportRow(idx(), 'patient_name', e.target.value)} placeholder="必填" />
                          </td>
                          <td>
                            <select class="form-input" style="width: 70px;" value={row.patient_gender} onChange={(e) => updateImportRow(idx(), 'patient_gender', e.target.value)}>
                              <option value="男">男</option>
                              <option value="女">女</option>
                            </select>
                          </td>
                          <td>
                            <input class="form-input" type="number" style="width: 70px;" value={row.patient_age} onInput={(e) => updateImportRow(idx(), 'patient_age', e.target.value)} />
                          </td>
                          <td>
                            <input class="form-input" style="width: 140px;" value={row.diagnosis} onInput={(e) => updateImportRow(idx(), 'diagnosis', e.target.value)} placeholder="诊断" />
                          </td>
                          <td>
                            <input class="form-input" style="width: 160px;" value={row.therapy_items} onInput={(e) => updateImportRow(idx(), 'therapy_items', e.target.value)} placeholder="必填" />
                          </td>
                          <td>
                            <input class="form-input" type="date" style="width: 140px;" value={row.schedule_date} onInput={(e) => updateImportRow(idx(), 'schedule_date', e.target.value)} />
                          </td>
                          <td>
                            <input class="form-input" type="time" style="width: 120px;" value={row.schedule_time} onInput={(e) => updateImportRow(idx(), 'schedule_time', e.target.value)} />
                          </td>
                          <td>
                            <input class="form-input" style="width: 120px;" value={row.remark || ''} onInput={(e) => updateImportRow(idx(), 'remark', e.target.value)} placeholder="可选" />
                          </td>
                          <td>
                            <button
                              class="btn-link"
                              disabled={importForm().length <= 1}
                              onClick={() => removeImportRow(idx())}
                            >
                              删除
                            </button>
                          </td>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </table>
              </div>

              <div style="marginTop: 16px; textAlign: right;">
                <button class="btn btn-primary" disabled={loading()} onClick={handleImport}>
                  {loading() ? '导入中...' : '开始导入'}
                </button>
              </div>
            </div>
          </Show>

          <Show when={activeTab() === 'history'}>
            <div>
              <Show when={loading()}>
                <p>加载中...</p>
              </Show>
              <Show when={!loading() && batches().length === 0}>
                <p style="color: #999; textAlign: center; padding: 40px;">暂无导入批次</p>
              </Show>
              <Show when={!loading() && batches().length > 0}>
                <div class="table-container">
                  <table class="table">
                    <thead>
                      <tr>
                        <th>批次号</th>
                        <th>总数</th>
                        <th>成功</th>
                        <th>失败</th>
                        <th>冲突</th>
                        <th>覆盖</th>
                        <th>新增</th>
                        <th>操作人</th>
                        <th>状态</th>
                        <th>时间</th>
                        <th>操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      <For each={batches()}>
                        {(batch) => (
                          <tr>
                            <td style="font-family: monospace;">{batch.batch_no}</td>
                            <td>{batch.total_count}</td>
                            <td style="color: #52c41a;">{batch.success_count}</td>
                            <td style="color: #f5222d;">{batch.failed_count}</td>
                            <td style="color: #faad14;">{batch.conflict_count}</td>
                            <td>{batch.overwrite_count}</td>
                            <td>{batch.new_count}</td>
                            <td>{batch.operator_name}</td>
                            <td>{batch.status === 'completed' ? '已完成' : batch.status}</td>
                            <td>{batch.created_at?.slice(0, 19).replace('T', ' ')}</td>
                            <td>
                              <button class="btn-link" onClick={() => loadBatchRecords(batch.id)}>查看记录</button>
                            </td>
                          </tr>
                        )}
                      </For>
                    </tbody>
                  </table>
                </div>

                <Show when={selectedBatchId() && batchRecords().length > 0}>
                  <div style="marginTop: 24px;">
                    <h3 style="fontSize: 16px; marginBottom: 12px;">批次 {batches().find(b => b.id === selectedBatchId())?.batch_no} 导入明细</h3>
                    <div class="table-container">
                      <table class="table">
                        <thead>
                          <tr>
                            <th>行号</th>
                            <th>临时单号</th>
                            <th>状态</th>
                            <th>错误信息</th>
                            <th>重试次数</th>
                            <th>原始数据</th>
                          </tr>
                        </thead>
                        <tbody>
                          <For each={batchRecords()}>
                            {(rec) => {
                              const raw = parseRawData(rec.raw_data);
                              return (
                                <tr>
                                  <td>{rec.row_index}</td>
                                  <td style="fontFamily: monospace; fontSize: 12px;">{rec.order_no}</td>
                                  <td>
                                    <span style={{
                                      color: IMPORT_STATUS_MAP[rec.status]?.color || '#333',
                                      fontWeight: 500,
                                    }}>
                                      {IMPORT_STATUS_MAP[rec.status]?.label || rec.status}
                                    </span>
                                  </td>
                                  <td style="color: #f5222d; fontSize: 12px;">{rec.error_message || '-'}</td>
                                  <td>{rec.retry_count}</td>
                                  <td style="fontSize: 12px; color: #666;">
                                    {raw ? `${raw.patient_name} / ${raw.schedule_date} ${raw.schedule_time}` : '-'}
                                  </td>
                                </tr>
                              );
                            }}
                          </For>
                        </tbody>
                      </table>
                    </div>
                  </div>
                </Show>
              </Show>
            </div>
          </Show>

          <Show when={activeTab() === 'fix'}>
            <div>
              <div style="marginBottom: 16px;">
                <p style="color: #666; margin: 0;">选择批次查看需要补正的失败和冲突记录</p>
              </div>

              <Show when={loading()}>
                <p>加载中...</p>
              </Show>

              <Show when={!loading() && batches().length === 0}>
                <p style="color: #999; textAlign: center; padding: 40px;">暂无导入数据</p>
              </Show>

              <Show when={!loading() && batches().length > 0}>
                <div style="marginBottom: 12px;">
                  <label style="marginRight: 8px;">选择批次：</label>
                  <select
                    class="form-input"
                    style="width: 260px;"
                    value={selectedBatchId() || ''}
                    onChange={(e) => e.target.value && loadBatchRecords(e.target.value)}
                  >
                    <option value="">-- 请选择 --</option>
                    <For each={batches()}>
                      {(batch) => (
                        <option value={batch.id}>
                          {batch.batch_no} (失败{batch.failed_count}/冲突{batch.conflict_count})
                        </option>
                      )}
                    </For>
                  </select>
                </div>

                <Show when={selectedBatchId()}>
                  {(() => {
                    const fixRecords = batchRecords().filter(r => r.status === 'failed' || r.status === 'conflict');
                    return (
                      <div>
                        <Show when={fixRecords.length === 0}>
                          <p style="color: #52c41a; padding: 20px;">该批次没有需要补正的记录</p>
                        </Show>
                        <Show when={fixRecords.length > 0}>
                          <div class="table-container">
                            <table class="table">
                              <thead>
                                <tr>
                                  <th>行号</th>
                                  <th>患者</th>
                                  <th>状态</th>
                                  <th>错误/冲突信息</th>
                                  <th>重试次数</th>
                                  <th>原始数据</th>
                                  <th>操作</th>
                                </tr>
                              </thead>
                              <tbody>
                                <For each={fixRecords}>
                                  {(rec) => {
                                    const raw = parseRawData(rec.raw_data);
                                    return (
                                      <tr>
                                        <td>{rec.row_index}</td>
                                        <td>{raw?.patient_name || rec.order_no}</td>
                                        <td>
                                          <span style={{
                                            color: IMPORT_STATUS_MAP[rec.status]?.color || '#333',
                                            fontWeight: 500,
                                          }}>
                                            {IMPORT_STATUS_MAP[rec.status]?.label || rec.status}
                                          </span>
                                        </td>
                                        <td style="color: #f5222d; fontSize: 12px;">{rec.error_message || '-'}</td>
                                        <td>{rec.retry_count}</td>
                                        <td style="fontSize: 12px; color: #666;">
                                          {raw ? (
                                            <div>
                                              <div>{raw.patient_name} ({raw.patient_gender} {raw.patient_age}岁)</div>
                                              <div>诊断：{raw.diagnosis}</div>
                                              <div>项目：{raw.therapy_items}</div>
                                              <div>排班：{raw.schedule_date} {raw.schedule_time}</div>
                                            </div>
                                          ) : '无原始数据'}
                                        </td>
                                        <td>
                                          <div style="display: flex; gap: 8px;">
                                            <Show when={rec.status === 'failed'}>
                                              <button
                                                class="btn btn-primary btn-sm"
                                                disabled={actioningId() === rec.id}
                                                onClick={() => handleRetry(rec.id, false)}
                                              >
                                                {actioningId() === rec.id ? '处理中...' : '重试'}
                                              </button>
                                            </Show>
                                            <Show when={rec.status === 'conflict'}>
                                              <button
                                                class="btn btn-primary btn-sm"
                                                disabled={actioningId() === rec.id}
                                                onClick={() => handleRetry(rec.id, true)}
                                              >
                                                {actioningId() === rec.id ? '处理中...' : '覆盖导入'}
                                              </button>
                                            </Show>
                                          </div>
                                        </td>
                                      </tr>
                                    );
                                  }}
                                </For>
                              </tbody>
                            </table>
                          </div>
                        </Show>
                      </div>
                    );
                  })()}
                </Show>
              </Show>
            </div>
          </Show>
        </div>
      </div>
    </div>
  );
}
