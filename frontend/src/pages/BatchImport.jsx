import { h } from 'preact';
import { useState } from 'preact/hooks';
import { route } from 'preact-router';
import { api, STATUS_LIST, CATEGORY_LIST, ROLE_NAME } from '../api.js';

const SAMPLE_DATA = [
  {
    title: '1号楼电梯异响检测',
    category: '公共巡检',
    location: '1号楼1号电梯',
    status: '待签收',
    description: '电梯运行至3-4层有金属摩擦声',
    current_handler: 'weixiu01',
    evidence_summary: '电梯异响视频1段 · 巡检登记表扫描件',
    hidden_danger_summary: '',
    recheck_summary: '',
    audit_remark: '月度常规巡检项'
  },
  {
    title: '地下车库消防通道堆物',
    category: '隐患整改',
    location: 'B1车库东通道',
    status: '待签收',
    description: '业主堆放装修材料占用消防通道约5米',
    current_handler: 'weixiu01',
    evidence_summary: '',
    hidden_danger_summary: '占用疏散通道 · 违反消防法第28条 · 堆物含易燃板材',
    recheck_summary: '',
    audit_remark: '消防监督员专项检查发现'
  },
  {
    title: '3号楼门禁系统故障修复复查',
    category: '复查关闭',
    location: '3号楼大堂',
    status: '签收完成',
    description: '原门禁读卡器失灵，已更换并调试',
    current_handler: 'weixiu01',
    evidence_summary: '故障照片3张 · 维修工单WD20250312',
    hidden_danger_summary: '',
    recheck_summary: '读卡器已更换 · 刷卡测试正常 · 远程开门响应正常 · 连续50次测试通过率100%',
    audit_remark: '维修已完成，项目经理复核关闭'
  },
  {
    title: '天台雨水管堵塞',
    category: '公共巡检',
    location: '2号楼天台',
    status: '异常回传',
    description: '雨水管口被落叶和杂物堵塞，雨季有积水风险',
    current_handler: 'weixiu01',
    evidence_summary: '',
    hidden_danger_summary: '',
    recheck_summary: '',
    audit_remark: '证据不足，异常回传补证据'
  },
  {
    title: '配电房温湿度超标',
    category: '隐患整改',
    location: '中心配电房',
    status: '待签收',
    description: '',
    current_handler: 'weixiu01',
    evidence_summary: '温湿度记录仪截图，温度35℃湿度82%',
    hidden_danger_summary: '',
    recheck_summary: '',
    audit_remark: '标题填写，其他字段留空以触发缺证据校验'
  },
  {
    order_no: 'DUP-TEST-001',
    title: '重复单号测试项（会失败）',
    category: '公共巡检',
    location: '测试区域',
    status: '待签收',
    evidence_summary: '用于测试旧版本/重复单号冲突场景'
  },
  {
    order_no: 'DUP-TEST-001',
    title: '同一批次内重复单号（会失败）',
    category: '公共巡检',
    location: '测试区域',
    status: '待签收',
    evidence_summary: '用于测试批次内重复单号冲突'
  }
];

export default function BatchImport({ showToast, user }) {
  const [jsonText, setJsonText] = useState(JSON.stringify(SAMPLE_DATA, null, 2));
  const [loading, setL] = useState(false);
  const [preview, setPreview] = useState(null);

  const canImport = user.role === 'customer_service' || user.role === 'maintenance_supervisor';

  const runImport = async () => {
    if (!canImport) return showToast('只有客服管家或维修主管可批量导入', 'error');
    let items;
    try {
      const parsed = JSON.parse(jsonText);
      if (!Array.isArray(parsed)) throw new Error('顶层必须是数组');
      items = parsed;
    } catch (e) {
      return showToast('JSON 格式错误：' + e.message, 'error');
    }
    if (items.length === 0) return showToast('至少导入 1 条数据', 'warning');
    if (items.length > 500) return showToast('单次不超过 500 条', 'warning');

    setL(true);
    try {
      const r = await api.batchImport({ items, remark: `批量导入：${items.length} 条 · ${ROLE_NAME[user.role]} ${user.name}` });
      setPreview(r.data);
      showToast(r.message, r.data.fail_count > 0 ? 'warning' : 'success');
    } catch (e) { showToast(e.message, 'error'); }
    finally { setL(false); }
  };

  return (
    <div class="content">
      <div class="page-title">
        批量导入校验
        <span class="sub">允许部分成功 · 可读失败原因：缺证据 / 越权 / 旧版本 / 状态冲突</span>
      </div>

      {!canImport && (
        <div class="card" style={{borderLeft:'4px solid #f56c6c'}}>
          <strong style={{color:'#f56c6c'}}>权限提示：</strong>
          只有 <strong>客服管家</strong> 或 <strong>维修主管</strong> 可执行批量导入。
          当前角色：<strong>{ROLE_NAME[user.role]}</strong>，请切换账号后重试。
        </div>
      )}

      <div class="card">
        <div class="card-title">
          导入数据（JSON 数组格式）
          <span class="sub" style={{fontWeight:'normal',fontSize:12,color:'#909399',marginLeft:8}}>
            字段说明：title* · category · status（{STATUS_LIST.join('/')}）· location · description ·
            evidence_summary（公共巡检必填）· hidden_danger_summary（隐患整改必填）·
            recheck_summary（复查关闭必填）· current_handler · order_no（避免旧版本重复）
          </span>
        </div>
        <div class="toolbar">
          <button onClick={() => setJsonText(JSON.stringify(SAMPLE_DATA, null, 2))}>加载示例（含7条，含失败用例）</button>
          <button onClick={() => {
            const minimal = [{ title: '最小化示例：公共巡检项', category: '公共巡检', evidence_summary: '证据文本' }];
            setJsonText(JSON.stringify(minimal, null, 2));
          }}>最小化示例（1条成功）</button>
          <button onClick={() => setJsonText('[\n  {\n    "title": ""\n  }\n]')}>清空</button>
          <div class="spacer" />
          <span style={{fontSize:12,color:'#909399'}}>当前：约 {(jsonText.split('\n').length)} 行</span>
          <button class="primary" onClick={runImport} disabled={loading || !canImport}>
            {loading ? '导入校验中...' : '执行批量导入校验'}
          </button>
        </div>
        <textarea
          style={{width:'100%',minHeight:'320px',fontFamily:'SF Mono, Menlo, monospace',fontSize:'12px'}}
          value={jsonText}
          onInput={e => setJsonText(e.target.value)}
          spellcheck={false}
        />
      </div>

      {preview && (
        <div class="card">
          <div class="card-title">
            批量导入结果
            <span style={{marginLeft:10,fontSize:12,color:'#909399'}}>
              批次号：<span style={{fontFamily:'monospace',color:'#303133'}}>{preview.batch_no}</span>
            </span>
            <span style={{marginLeft:'auto'}}>
              <button class="primary" onClick={() => route(`/batch/${preview.batch_id}`)}>查看批次详情 →</button>
              <button style={{marginLeft:8}} onClick={() => route('/batch')}>全部批次列表 →</button>
            </span>
          </div>

          <div class="batch-summary">
            <div class="box t"><div class="n">{preview.total_count}</div><div class="l">总数</div></div>
            <div class="box s"><div class="n">{preview.success_count}</div><div class="l">成功</div></div>
            <div class="box f"><div class="n">{preview.fail_count}</div><div class="l">失败</div></div>
            <div class="box"><div class="n">{preview.total_count > 0 ? Math.round(preview.success_count / preview.total_count * 100) : 0}%</div><div class="l">成功率</div></div>
          </div>

          <table>
            <thead>
              <tr>
                <th style={{width:70}}>行号</th>
                <th style={{width:70}}>结果</th>
                <th>单号</th>
                <th>标题</th>
                <th>失败原因（可读）</th>
              </tr>
            </thead>
            <tbody>
              {preview.results.map(r => (
                <tr key={r.row_index} style={{background: r.success ? 'transparent' : '#fef0f0'}}>
                  <td>{r.row_index + 1}</td>
                  <td>{r.success
                    ? <span class="badge-mini ok">成功</span>
                    : <span class="badge-mini no">失败</span>}</td>
                  <td style={{fontFamily:'monospace',fontSize:12}}>{r.order_no || '-'}</td>
                  <td>{preview.total_count > 0 ? SAMPLE_DATA[r.row_index]?.title || '-' : '-'}</td>
                  <td style={{color:'#f56c6c',fontSize:12,whiteSpace:'pre-wrap'}}>{r.fail_reason || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div class="card">
        <div class="card-title">常见异常对照表（与后端校验一致）</div>
        <table>
          <thead><tr><th style={{width:'18%'}}>异常类型</th><th>触发条件</th><th style={{width:'22%'}}>失败原因示例</th></tr></thead>
          <tbody>
            <tr>
              <td><span class="badge-mini no">缺证据</span></td>
              <td>类别=公共巡检 缺 evidence_summary；隐患整改 缺 hidden_danger_summary；复查关闭 缺 recheck_summary；签收完成缺证据</td>
              <td style={{fontSize:12,color:'#f56c6c'}}>第3行：类别为 [隐患整改] 时，隐患摘要不可缺证据</td>
            </tr>
            <tr>
              <td><span class="badge-mini no">旧版本</span></td>
              <td>order_no 已存在于 inspection_orders 表（重复单号冲突）</td>
              <td style={{fontSize:12,color:'#f56c6c'}}>第6行：整改单号 [DUP-...] 已存在（旧版本/重复单号冲突）</td>
            </tr>
            <tr>
              <td><span class="badge-mini no">状态冲突</span></td>
              <td>同一批次内重复 order_no；状态不在 {STATUS_LIST.join('/')} 内</td>
              <td style={{fontSize:12,color:'#f56c6c'}}>第7行：批次内重复单号 [...]（状态冲突）</td>
            </tr>
            <tr>
              <td><span class="badge-mini no">越权</span></td>
              <td>非客服管家/维修主管发起导入；或单条状态流转越权（在详情页触发）</td>
              <td style={{fontSize:12,color:'#f56c6c'}}>只有客服管家可以创建巡检整改单</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
