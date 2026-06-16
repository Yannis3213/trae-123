import { component$, useStore, $ } from '@builder.io/qwik';
import { batchApi, type BatchImportResult, type BatchImportItem, parseActionError } from '~/api';

interface ImportModalProps {
  onClose$: () => void;
  onSuccess$: () => void;
}

interface ModalState {
  file: File | null;
  importing: boolean;
  result: BatchImportResult | null;
  error: string;
  selectedItems: number[];
  retrying: boolean;
  expandedItems: number[];
  everHadSuccess: boolean;
}

export default component$<ImportModalProps>(({ onClose$, onSuccess$ }) => {
  const state = useStore<ModalState>({
    file: null,
    importing: false,
    result: null,
    error: '',
    selectedItems: [],
    retrying: false,
    expandedItems: [],
    everHadSuccess: false,
  });

  const handleFileChange = $((e: Event) => {
    const target = e.target as HTMLInputElement;
    if (target.files && target.files.length > 0) {
      state.file = target.files[0];
      state.result = null;
      state.error = '';
    }
  });

  const handleImport = $(async () => {
    if (!state.file) {
      state.error = '请选择文件';
      return;
    }

    state.importing = true;
    state.error = '';

    try {
      const result = await batchApi.import(state.file);
      state.result = result;
      if (result.success > 0) {
        state.everHadSuccess = true;
      }
    } catch (err: any) {
      state.error = parseActionError(err.message || '导入失败');
    } finally {
      state.importing = false;
    }
  });

  const handleSelectItem = $((itemId: number, checked: boolean) => {
    if (checked) {
      if (!state.selectedItems.includes(itemId)) {
        state.selectedItems.push(itemId);
      }
    } else {
      const idx = state.selectedItems.indexOf(itemId);
      if (idx > -1) {
        state.selectedItems.splice(idx, 1);
      }
    }
  });

  const handleSelectAllFailed = $((checked: boolean) => {
    if (!state.result) return;

    const failedItems = state.result.items.filter(
      (item) => item.result_type === 'conflict' || item.result_type === 'failed'
    );

    if (checked) {
      state.selectedItems = failedItems.map((item) => item.id);
    } else {
      state.selectedItems = [];
    }
  });

  const toggleExpand = $((itemId: number) => {
    const idx = state.expandedItems.indexOf(itemId);
    if (idx > -1) {
      state.expandedItems.splice(idx, 1);
    } else {
      state.expandedItems.push(itemId);
    }
  });

  const handleRetry = $(async () => {
    if (!state.result || state.selectedItems.length === 0) return;

    state.retrying = true;
    state.error = '';

    try {
      const result = await batchApi.retry(state.result.import_id, state.selectedItems);
      state.result = result;
      state.selectedItems = [];
      if (result.success > 0) {
        state.everHadSuccess = true;
      }
      onSuccess$();
    } catch (err: any) {
      state.error = parseActionError(err.message || '重试失败');
    } finally {
      state.retrying = false;
    }
  });

  const failedItems = state.result?.items.filter(
    (item) => item.result_type === 'conflict' || item.result_type === 'failed'
  ) || [];

  const hasFailed = failedItems.length > 0;

  const handleClose = $(() => {
    if (state.everHadSuccess) {
      onSuccess$();
    } else {
      onClose$();
    }
  });

  const handleDone = $(() => {
    onSuccess$();
  });

  return (
    <div class="modal-mask" onClick$={handleClose}>
      <div class="modal" onClick$={(e) => e.stopPropagation()} style={{ maxWidth: '900px' }}>
        <div class="modal-header">
          <div class="modal-title">批量导入订舱申请</div>
          <button class="modal-close" onClick$={handleClose}>×</button>
        </div>
        <div class="modal-body">
          {!state.result ? (
            <>
              <div class="alert alert-info">
                支持 Excel (.xlsx, .xls) 和 CSV 文件。系统会自动识别新增、覆盖和冲突的记录。
                <br />
                <strong>Excel 表头示例：</strong>订舱号、客户名称、发货人、收货人、装货港、卸货港、船名、航次、柜型、柜量、货物描述、重量、体积
              </div>

              <div class="form-item">
                <label class="form-label">选择文件</label>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange$={handleFileChange}
                  class="form-input"
                  style={{ padding: '6px' }}
                />
                {state.file && (
                  <p style={{ marginTop: '8px', fontSize: '13px', color: '#666' }}>
                    已选择：{state.file.name}（{(state.file.size / 1024).toFixed(2)} KB）
                  </p>
                )}
              </div>

              {state.error && <div class="alert alert-error">{state.error}</div>}
            </>
          ) : (
            <>
              <div class="alert alert-success" style={{ marginBottom: '16px' }}>
                导入完成！共 {state.result.total} 条，
                成功 <strong>{state.result.success}</strong> 条，
                失败 <strong>{state.result.failed}</strong> 条
                （新增 {state.result.new_count}、覆盖 {state.result.overwrite_count}、冲突 {state.result.conflict_count}）
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <h4 style={{ fontSize: '14px' }}>导入结果明细</h4>
                {hasFailed && (
                  <label style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <input
                      type="checkbox"
                      checked={state.selectedItems.length === failedItems.length && failedItems.length > 0}
                      onChange$={(e: any) => handleSelectAllFailed(e.target.checked)}
                    />
                    全选失败项重试
                  </label>
                )}
              </div>

              <div style={{ maxHeight: '400px', overflowY: 'auto', border: '1px solid #eee', borderRadius: '4px' }}>
                <table class="table" style={{ marginBottom: 0 }}>
                  <thead>
                    <tr>
                      {hasFailed && <th style={{ width: '40px' }}></th>}
                      <th style={{ width: '40px' }}></th>
                      <th>行号</th>
                      <th>订舱号</th>
                      <th>结果</th>
                      <th>失败原因</th>
                      <th>重试次数</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.result.items.map((item) => {
                      const isFailed = item.result_type === 'conflict' || item.result_type === 'failed';
                      const resultClass =
                        item.result_type === 'new' || item.result_type === 'overwrite'
                          ? 'tag-green'
                          : item.result_type === 'conflict'
                          ? 'tag-orange'
                          : 'tag-red';
                      const isExpanded = state.expandedItems.includes(item.id);
                      const rawDataEntries = Object.entries(item.raw_data || {}).filter(
                        ([k, v]) => v !== null && v !== ''
                      );

                      return (
                        <>
                          <tr key={item.id}>
                            {hasFailed && (
                              <td>
                                {isFailed && (
                                  <input
                                    type="checkbox"
                                    checked={state.selectedItems.includes(item.id)}
                                    onChange$={(e: any) => handleSelectItem(item.id, e.target.checked)}
                                  />
                                )}
                              </td>
                            )}
                            <td>
                              <button
                                class="btn btn-sm"
                                style={{ padding: '2px 6px', fontSize: '12px' }}
                                onClick$={() => toggleExpand(item.id)}
                              >
                                {isExpanded ? '−' : '+'}
                              </button>
                            </td>
                            <td>{item.row_index}</td>
                            <td>
                              <strong>{item.booking_no}</strong>
                            </td>
                            <td>
                              <span class={`tag ${resultClass}`}>{item.result_type_display}</span>
                            </td>
                            <td>
                              {item.failure_reason_display || '-'}
                              {item.failure_detail && (
                                <div style={{ fontSize: '12px', color: '#999', marginTop: '2px' }}>
                                  {item.failure_detail}
                                </div>
                              )}
                            </td>
                            <td>{item.retry_count}</td>
                          </tr>
                          {isExpanded && rawDataEntries.length > 0 && (
                            <tr key={`${item.id}-raw`}>
                              <td colSpan={hasFailed ? 7 : 6} style={{ backgroundColor: '#fafafa' }}>
                                <div style={{ padding: '12px 16px' }}>
                                  <div style={{ fontSize: '12px', color: '#666', marginBottom: '8px', fontWeight: 'bold' }}>
                                    原始行数据
                                  </div>
                                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px 16px', fontSize: '12px' }}>
                                    {rawDataEntries.map(([key, value]) => (
                                      <div key={key} style={{ display: 'flex', gap: '6px' }}>
                                        <span style={{ color: '#999', minWidth: '80px' }}>{key}:</span>
                                        <span style={{ color: '#333', wordBreak: 'break-all' }}>{String(value)}</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {state.error && <div class="alert alert-error" style={{ marginTop: '12px' }}>{state.error}</div>}
            </>
          )}
        </div>
        <div class="modal-footer">
          <button class="btn" onClick$={handleClose}>
            {state.result ? '关闭' : '取消'}
          </button>
          {!state.result ? (
            <button
              class="btn btn-primary"
              onClick$={handleImport}
              disabled={state.importing || !state.file}
            >
              {state.importing ? '导入中...' : '开始导入'}
            </button>
          ) : hasFailed ? (
            <div style={{ display: 'flex', gap: '8px' }}>
              {state.everHadSuccess && (
                <button class="btn" onClick$={handleDone}>
                  完成
                </button>
              )}
              <button
                class="btn btn-primary"
                onClick$={handleRetry}
                disabled={state.retrying || state.selectedItems.length === 0}
              >
                {state.retrying ? '重试中...' : `重试选中 (${state.selectedItems.length})`}
              </button>
            </div>
          ) : (
            <button class="btn btn-primary" onClick$={handleDone}>
              完成
            </button>
          )}
        </div>
      </div>
    </div>
  );
});
