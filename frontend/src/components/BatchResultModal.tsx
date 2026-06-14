import { createMemo, For, Show } from 'solid-js';
import type { BatchResultItem } from '../types';

interface Props {
  show: boolean;
  batch_no?: string;
  total?: number;
  success?: number;
  fail?: number;
  results: BatchResultItem[];
  onClose: () => void;
}

const ERROR_CODE_STYLES: Record<string, { icon: string; color: string; bg: string; label: string }> = {
  STATUS_CONFLICT:           { icon: '🔄', color: '#f59e0b', bg: '#fffbeb', label: '状态冲突' },
  VERSION_CONFLICT:          { icon: '🔀', color: '#f59e0b', bg: '#fffbeb', label: '版本冲突' },
  HANDLER_MISMATCH:          { icon: '👤', color: '#f59e0b', bg: '#fffbeb', label: '处理人不匹配' },
  UNRESOLVED_ABNORMAL:       { icon: '⚠️', color: '#ef4444', bg: '#fef2f2', label: '存在未解决异常' },
  DEPARTURE_CONFIRM_REQUIRED:{ icon: '🔐', color: '#ef4444', bg: '#fef2f2', label: '需先完成离园确认' },
  MISSING_VERSION:           { icon: '📦', color: '#f59e0b', bg: '#fffbeb', label: '请求缺少版本号' },
  MISSING_PARAMS:          { icon: '🗒️', color: '#f59e0b', bg: '#fffbeb', label: '缺少请求参数' },
  MISSING_EVIDENCE:          { icon: '📄', color: '#ef4444', bg: '#fef2f2', label: '凭证缺失' },
  DEADLINE_EXCEEDED:         { icon: '⏰', color: '#b91c1c', bg: '#fef2f2', label: '已超期' },
  PERMISSION_DENIED:         { icon: '🔒', color: '#7f1d1d', bg: '#fef2f2', label: '无权限' },
  UNAUTHORIZED:              { icon: '🚫', color: '#7f1d1d', bg: '#fef2f2', label: '未授权' },
  DUPLICATE_SUBMISSION:      { icon: '🔁', color: '#f59e0b', bg: '#fffbeb', label: '重复提交' },
  INVALID_PARAMS:            { icon: '❌', color: '#ef4444', bg: '#fef2f2', label: '参数错误' },
  VALIDATION_ERROR:          { icon: '⚠️', color: '#f59e0b', bg: '#fffbeb', label: '校验失败' },
  BUSINESS_VALIDATION:       { icon: '⚠️', color: '#f59e0b', bg: '#fffbeb', label: '业务校验失败' },
  NOT_FOUND:                 { icon: '❓', color: '#6b7280', bg: '#f9fafb', label: '记录不存在' },
  RECORD_NOT_EXIST:          { icon: '❓', color: '#6b7280', bg: '#f9fafb', label: '记录不存在' },
  DATABASE_ERROR:            { icon: '💾', color: '#7f1d1d', bg: '#fef2f2', label: '数据库错误' },
  INTERNAL_ERROR:            { icon: '💥', color: '#7f1d1d', bg: '#fef2f2', label: '内部错误' },
  SERVER_ERROR:              { icon: '💥', color: '#7f1d1d', bg: '#fef2f2', label: '服务器错误' },
  NETWORK_ERROR:             { icon: '🌐', color: '#6b7280', bg: '#f9fafb', label: '网络错误' },
  UNKNOWN_ERROR:             { icon: '❔', color: '#6b7280', bg: '#f9fafb', label: '未知错误' },
  OPERATION_NOT_ALLOWED:     { icon: '⛔', color: '#7f1d1d', bg: '#fef2f2', label: '操作不允许' },
  CONFIRM_REQUIRED:          { icon: '🔐', color: '#ef4444', bg: '#fef2f2', label: '需先确认' },
  ABNORMAL_HAS_EXISTED:      { icon: '📌', color: '#f59e0b', bg: '#fffbeb', label: '已有异常' },
};

function resolveField<T>(item: any, camel: string, snake: string, fallback?: T): T {
  const v = item?.[camel] ?? item?.[snake];
  return (v === undefined || v === null ? (fallback as any) : v) as T;
}

function parseError(reason?: string): { code: string; message: string } {
  if (!reason) return { code: '', message: '' };
  const m = reason.match(/^\[([A-Z0-9_]+)\]\s*(.*)$/);
  if (m) return { code: m[1], message: m[2] };
  const m2 = reason.match(/^([A-Z0-9_]+)[:：]\s*(.*)$/);
  if (m2) return { code: m2[1], message: m2[2] };
  return { code: '', message: reason };
}

export default function BatchResultModal(props: Props) {
  const successCount = createMemo(() => {
    if (typeof props.success === 'number') return props.success;
    return props.results.filter((r) => r.success).length;
  });
  const failCount = createMemo(() => {
    if (typeof props.fail === 'number') return props.fail;
    return props.results.length - successCount();
  });
  const total = createMemo(() => {
    if (typeof props.total === 'number') return props.total;
    return props.results.length;
  });
  const successRate = createMemo(() => {
    const t = total();
    if (t === 0) return 0;
    return Math.round((successCount() / t) * 100);
  });

  function getCodeStyle(code: string) {
    if (!code) return ERROR_CODE_STYLES.UNKNOWN_ERROR;
    return ERROR_CODE_STYLES[code] || ERROR_CODE_STYLES.UNKNOWN_ERROR;
  }

  function downloadReport() {
    const lines = [
      '批量操作结果报告',
      `生成时间：${new Date().toLocaleString('zh-CN')}`,
      `批次号：${props.batch_no || '—'}`,
      `总计：${total()} 条`,
      `成功：${successCount()} 条（${successRate()}%）`,
      `失败：${failCount()} 条`,
      '',
      '--- 详细结果 ---',
      '',
      ...props.results.map((r, i) => {
        const recordNo = resolveField<string>(r, 'recordNo', 'record_no', '');
        const reason = resolveField<string>(r, 'reason', 'reason', '');
        const err = parseError(reason);
        return [
          `${String(i + 1).padStart(3, ' ')}. 单号：${recordNo}`,
          `     状态：${r.success ? '✅ 成功' : '❌ 失败'}` +
            (!r.success && err.code ? `  [错误码: ${err.code}]` : ''),
          !r.success ? `     说明：${err.message || reason || '未知失败原因'}` : '',
          '',
        ].filter(Boolean).join('\n');
      }),
    ];
    const content = lines.join('\n');
    try {
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `批量结果_${props.batch_no || Date.now()}.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      console.warn('导出失败');
    }
  }

  return (
    <Show when={props.show}>
      <div class="modal-mask" onClick={props.onClose}>
        <div class="modal modal-extra-wide" onClick={(e) => e.stopPropagation()}>
          <div class="modal-header">
            <span class="modal-title">
              批量操作结果
              <Show when={props.batch_no}>
                <span class="batch-no-tag">批次号：{props.batch_no}</span>
              </Show>
            </span>
            <button class="modal-close" onClick={props.onClose}>×</button>
          </div>
          <div class="modal-body">

            <div class="batch-summary-panel">
              <div class="batch-stats-row">
                <div class="batch-stat-item">
                  <div class="batch-stat-label">总数</div>
                  <div class="batch-stat-value batch-stat-total">{total()}</div>
                </div>
                <div class="batch-stat-item">
                  <div class="batch-stat-label">成功</div>
                  <div class="batch-stat-value batch-stat-success">{successCount()}</div>
                </div>
                <div class="batch-stat-item">
                  <div class="batch-stat-label">失败</div>
                  <div class="batch-stat-value batch-stat-fail">{failCount()}</div>
                </div>
                <div class="batch-stat-item">
                  <div class="batch-stat-label">成功率</div>
                  <div class={`batch-stat-value ${successRate() === 100 ? 'batch-stat-success' : successRate() >= 50 ? 'batch-stat-warning' : 'batch-stat-fail'}`}>
                    {successRate()}%
                  </div>
                </div>
                <div class="batch-stat-progress-wrap">
                  <div class="batch-stat-progress-label">处理进度条</div>
                  <div class="batch-stat-progress-bar">
                    <div
                      class="batch-stat-progress-fill"
                      style={{
                        width: `${successRate()}%`,
                        background: successRate() === 100 ? '#10b981' : successRate() >= 50 ? '#f59e0b' : '#ef4444',
                      }}
                    />
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', 'align-items': 'center' }}>
                <button class="btn btn-sm" onClick={downloadReport}>
                  📥 导出报告
                </button>
              </div>
            </div>

            <div style={{ 'margin-top': '16px' }}>
              <table class="data-table batch-result-table">
                <thead>
                  <tr>
                    <th style={{ width: '60px', 'text-align': 'center' }}>序号</th>
                    <th>单据号</th>
                    <th style={{ width: '100px', 'text-align': 'center' }}>状态</th>
                    <th>结果说明 / 错误详情</th>
                  </tr>
                </thead>
                <tbody>
                  <For each={props.results}>
                    {(r, idx) => {
                      const recordNo = resolveField<string>(r, 'recordNo', 'record_no', '');
                      const reason = resolveField<string>(r, 'reason', 'reason', '');
                      const err = parseError(reason);
                      const style = getCodeStyle(err.code);
                      return (
                        <tr class={r.success ? 'batch-row-success' : 'batch-row-fail'}>
                          <td style={{ 'text-align': 'center' }}>{idx() + 1}</td>
                          <td>
                            <span class="font-medium">{recordNo}</span>
                          </td>
                          <td style={{ 'text-align': 'center' }}>
                            {r.success ? (
                              <span class="batch-status-success">✅ 成功</span>
                            ) : (
                              <span class="batch-status-fail">❌ 失败</span>
                            )}
                          </td>
                          <td>
                            <Show when={r.success}>
                              <span style={{ color: '#059669' }}>
                                {err.message || reason || '操作成功完成'}
                              </span>
                            </Show>
                            <Show when={!r.success}>
                              <div class="batch-error-box">
                                <Show when={err.code}>
                                  <span
                                    class="batch-error-code"
                                    style={{ background: style.bg, color: style.color, 'border-color': style.color }}
                                    title={style.label}
                                  >
                                    <span style={{ 'margin-right': '4px' }}>{style.icon}</span>
                                    {err.code}
                                  </span>
                                </Show>
                                <span class="batch-error-message">
                                  {err.message || reason || '未知失败原因，请联系管理员查看服务端日志'}
                                </span>
                              </div>
                            </Show>
                          </td>
                        </tr>
                      );
                    }}
                  </For>
                </tbody>
              </table>
            </div>

            <Show when={failCount() > 0}>
              <div class="batch-fail-suggest">
                <div class="batch-fail-title">⚠️ 失败处理建议</div>
                <div class="batch-fail-list">
                  <div>📌 <b>STATUS_CONFLICT / 状态冲突</b>：记录当前状态不允许此操作，请进入详情页确认状态</div>
                  <div>📌 <b>VERSION_CONFLICT / 版本冲突</b>：记录已被他人修改，请刷新后重试</div>
                  <div>📌 <b>MISSING_EVIDENCE / 凭证缺失</b>：请登记员补充相关凭证材料后再执行</div>
                  <div>📌 <b>DEADLINE_EXCEEDED / 已超期</b>：超过处理期限，使用「逾期推进」功能延期处理</div>
                  <div>📌 <b>PERMISSION_DENIED / 无权限</b>：请使用顶部「角色切换」功能切换到有权限的角色</div>
                  <div>📌 <b>CONFIRM_REQUIRED / 需先确认</b>：离园类型需先完成「离园确认」</div>
                  <div>📌 <b>其他错误码</b>：请记录错误码和单据号，联系管理员排查后端日志</div>
                </div>
              </div>
            </Show>

          </div>
          <div class="modal-footer">
            <button class="btn btn-primary" onClick={props.onClose}>
              知道了（关闭）
            </button>
          </div>
        </div>
      </div>
    </Show>
  );
}
