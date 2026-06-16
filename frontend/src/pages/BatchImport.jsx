import { createSignal, Show, For } from 'solid-js';
import { useNavigate } from '../lib/router.js';
import { api } from '../lib/api.js';
import Modal from '../components/Modal.jsx';

const TEMPLATE = [
  { customer_name: '张三示例', customer_phone: '13800000001', complaint_type: '质量问题', product_name: '有机菠菜', purchase_date: '2026-06-16', complaint_content: '商品有变质情况，要求赔偿', amount: 25.5, evidence_count: 3 },
  { customer_name: '李四示例', customer_phone: '13800000002', complaint_type: '缺斤少两', product_name: '进口车厘子', purchase_date: '2026-06-15', complaint_content: '标称500g实际仅420g', amount: 88, evidence_count: 1 },
  { customer_name: '缺手机号示例', customer_phone: '123', complaint_type: '配送问题', product_name: '外卖配送', purchase_date: '2026-06-16', complaint_content: '配送超时', amount: 200, evidence_count: 2 }
];

export default function BatchImport({ user }) {
  const navigate = useNavigate();
  const [dragOver, setDragOver] = createSignal(false);
  const [rows, setRows] = createSignal([]);
  const [filename, setFilename] = createSignal('');
  const [preview, setPreview] = createSignal(false);
  const [loading, setLoading] = createSignal(false);
  const [result, setResult] = createSignal(null);
  const [alert, setAlert] = createSignal({ type: '', msg: '' });
  const [confirmOpen, setConfirmOpen] = createSignal(false);

  const loadTemplate = () => {
    setRows(JSON.parse(JSON.stringify(TEMPLATE)));
    setFilename('template_sample_' + Date.now() + '.csv');
    setPreview(true);
    setResult(null);
    showAlert('success', '已加载批量导入示例模板（含成功/失败样例）');
  };

  const parseCSV = (text) => {
    const lines = text.trim().split(/\r?\n/);
    if (lines.length < 2) throw new Error('CSV内容为空或格式错误');
    const headers = lines[0].split(',').map(h => h.trim());
    const data = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',');
      const obj = {};
      headers.forEach((h, idx) => {
        let v = (cols[idx] || '').trim();
        if (h === 'amount' || h === 'evidence_count') v = parseFloat(v) || 0;
        obj[h] = v;
      });
      data.push(obj);
    }
    return data;
  };

  const handleFile = async (file) => {
    if (!file) return;
    setFilename(file.name);
    try {
      const text = await file.text();
      const parsed = parseCSV(text);
      setRows(parsed);
      setPreview(true);
      setResult(null);
      showAlert('success', `已解析 ${parsed.length} 条记录，请确认后导入`);
    } catch (e) {
      showAlert('error', '文件解析失败：' + e.message);
    }
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) handleFile(f);
  };

  const onFileInput = (e) => {
    const f = e.target.files?.[0];
    if (f) handleFile(f);
  };

  const rowError = (r) => {
    const errs = [];
    if (!r.customer_name || !r.customer_name.trim()) errs.push('顾客姓名为空');
    if (!/^\d{11}$/.test(String(r.customer_phone || '').trim())) errs.push('手机号格式错');
    if (!r.complaint_type) errs.push('缺投诉类型');
    if (!r.product_name) errs.push('缺商品名');
    if (!r.purchase_date) errs.push('缺购买日期');
    if (!r.complaint_content || !String(r.complaint_content).trim()) errs.push('缺投诉内容');
    return errs.join('；');
  };

  const doImport = async () => {
    if (rows().length === 0) { showAlert('warning', '无数据可导入'); return; }
    try {
      setLoading(true);
      const res = await api.batchImport(filename() || 'import.csv', rows());
      setResult(res);
      setConfirmOpen(false);
      showAlert('success', `导入完成：成功${res.success}，失败${res.fail}`);
    } catch (e) {
      showAlert('error', '导入失败：' + e.message);
    } finally {
      setLoading(false);
    }
  };

  const showAlert = (type, msg) => {
    setAlert({ type, msg });
    setTimeout(() => setAlert({ type: '', msg: '' }), 3500);
  };

  const goBatchList = () => navigate('/batch/list');

  return (
    <div>
      <div class="page-header">
        <div>
          <div class="page-title">批量导入投诉工单</div>
          <div class="page-title-sub">导入后即时校验，失败原因和批量审计可查询</div>
        </div>
        <div class="page-actions">
          <button class="btn btn-secondary btn-sm" onClick={loadTemplate}>📋 加载示例模板</button>
          <button class="btn btn-info btn-sm" onClick={goBatchList}>📊 查看批量结果</button>
        </div>
      </div>

      <Show when={alert().msg}>
        <div class={`alert alert-${alert().type}`}>
          <span style="font-weight:600;">{alert().type === 'error' ? '❌' : alert().type === 'success' ? '✅' : '⚠️'}</span>
          {alert().msg}
        </div>
      </Show>

      <div class="card">
        <div class="card-body">
          <div
            class={`drop-zone ${dragOver() ? 'drag-over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            onClick={() => document.getElementById('file-input')?.click()}
          >
            <input id="file-input" type="file" accept=".csv,text/csv" style="display:none" onChange={onFileInput} />
            <div class="drop-icon">📥</div>
            <div class="drop-text">点击或拖拽 CSV 文件到此区域</div>
            <div class="drop-hint">支持 .csv 格式文件，表头字段：customer_name, customer_phone, complaint_type, product_name, purchase_date, complaint_content, amount, evidence_count</div>
          </div>

          <div class="alert alert-info mt-4" style="margin-top:20px;">
            <strong>📌 导入校验规则：</strong>
            手机号必须为11位数字，顾客姓名、投诉类型、商品名称、购买日期、投诉内容为必填项；不符合的行将导入失败并记录原因。
          </div>
        </div>
      </div>

      <Show when={preview() && rows().length > 0}>
        <div class="card" style="margin-top:20px;">
          <div class="card-header">
            <div class="card-title">导入预览（共 {rows().length} 条）</div>
            <div class="action-group">
              <button class="btn btn-secondary btn-sm" onClick={() => { setRows([]); setPreview(false); setFilename(''); setResult(null); }}>清空</button>
              <button class="btn btn-primary btn-sm" onClick={() => setConfirmOpen(true)} disabled={loading()}>
                {loading() ? '导入中...' : '🚀 确认批量导入'}
              </button>
            </div>
          </div>
          <div style="overflow-x:auto;">
            <table class="data-table">
              <thead>
                <tr>
                  <th>行号</th>
                  <th>顾客姓名</th>
                  <th>手机号</th>
                  <th>投诉类型</th>
                  <th>商品</th>
                  <th>购买日期</th>
                  <th>投诉内容</th>
                  <th>金额</th>
                  <th>证据数</th>
                  <th>预校验</th>
                </tr>
              </thead>
              <tbody>
                <For each={rows()}>
                  {(r, i) => {
                    const err = rowError(r);
                    return (
                      <tr>
                        <td>{i() + 1}</td>
                        <td>{r.customer_name || '-'}</td>
                        <td>{r.customer_phone || '-'}</td>
                        <td>{r.complaint_type || '-'}</td>
                        <td>{r.product_name || '-'}</td>
                        <td>{r.purchase_date || '-'}</td>
                        <td style="max-width:240px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">{r.complaint_content || '-'}</td>
                        <td>¥{Number(r.amount || 0).toFixed(2)}</td>
                        <td>{r.evidence_count || 0}</td>
                        <td>{err
                          ? <span class="tag tag-overdue">预计失败：{err}</span>
                          : <span class="tag" style="background:#d1fae5; color:#065f46;">预计成功</span>}</td>
                      </tr>
                    );
                  }}
                </For>
              </tbody>
            </table>
          </div>
        </div>
      </Show>

      <Show when={result()}>
        <div class="card" style="margin-top:20px;">
          <div class="card-header">
            <div class="card-title">🎉 批量导入结果</div>
            <div class="action-group">
              <button class="btn btn-info btn-sm" onClick={() => navigate(`/batch/list`)}>📊 查看批量审计详情</button>
            </div>
          </div>
          <div class="card-body">
            <div class="batch-summary" style="padding:0; background:transparent; border:none;">
              <div class="batch-stat">
                <span class="batch-stat-num">{result().total}</span>
                <span class="batch-stat-label">总数</span>
              </div>
              <div class="batch-stat">
                <span class="batch-stat-num" style="color:#059669;">{result().success}</span>
                <span class="batch-stat-label">成功</span>
              </div>
              <div class="batch-stat">
                <span class="batch-stat-num" style="color:#dc2626;">{result().fail}</span>
                <span class="batch-stat-label">失败</span>
              </div>
              <div class="batch-stat">
                <span class="batch-stat-num" style="font-family:monospace; font-size:14px; color:#2563eb;">{result().batch_no}</span>
                <span class="batch-stat-label">批次号</span>
              </div>
            </div>
          </div>
        </div>
      </Show>

      <Modal
        open={confirmOpen()}
        title="确认批量导入"
        onClose={() => setConfirmOpen(false)}
        footer={
          <>
            <button class="btn btn-secondary" onClick={() => setConfirmOpen(false)}>取消</button>
            <button class="btn btn-primary" onClick={doImport} disabled={loading()}>
              {loading() ? '导入中...' : '确认导入'}
            </button>
          </>
        }
      >
        <div class="alert alert-info" style="margin-bottom:0;">
          ℹ️ 将批量导入 <strong>{rows().length}</strong> 条投诉工单，成功/失败结果将记录到批量审计，可随时在「批量结果」页面查询详情及失败原因
        </div>
      </Modal>
    </div>
  );
}
