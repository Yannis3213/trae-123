import { useState } from 'react';
import { api, type ImportRecord } from '../lib/api';

const DEMO_DATA_1 = [
  {
    order_no: 'INS-2024-011',
    equipment_name: '手提式干粉灭火器',
    equipment_model: 'MFZ/ABC5',
    inspection_date: '2024-06-10',
    inspector: '张巡检',
    due_date: '2024-06-20',
    station: '第一消防救援站',
  },
  {
    order_no: 'INS-2024-012',
    equipment_name: '室内消火栓',
    equipment_model: 'SN65',
    inspection_date: '2024-06-10',
    inspector: '李巡检',
    due_date: '2024-06-18',
    station: '第一消防救援站',
  },
  {
    order_no: 'INS-2024-001',
    equipment_name: '重复测试项',
    equipment_model: 'TEST',
    inspection_date: '2024-06-01',
    inspector: '测试',
    due_date: '2024-06-15',
    station: '第一消防救援站',
  },
];

const DEMO_DATA_2 = [
  {
    order_no: 'INS-2024-013',
    equipment_name: '消防应急广播',
    equipment_model: 'GB-2000',
    inspection_date: '2024-06-09',
    inspector: '王巡检',
    due_date: '2024-06-19',
    station: '第二消防救援站',
  },
  {
    order_no: 'INS-2024-014',
    equipment_name: '防火卷帘',
    equipment_model: 'FJM-3000',
    inspection_date: '2024-06-08',
    inspector: '赵巡检',
    due_date: '2024-06-17',
    station: '第二消防救援站',
  },
  {
    order_no: '',
    equipment_name: '无编号器材',
    equipment_model: 'TEST',
    inspection_date: '2024-06-01',
    inspector: '测试',
    due_date: '2024-06-15',
    station: '第二消防救援站',
  },
];

export default function ImportIsland() {
  const [source, setSource] = useState('离线台账');
  const [jsonText, setJsonText] = useState(JSON.stringify(DEMO_DATA_1, null, 2));
  const [importing, setImporting] = useState(false);
  const [results, setResults] = useState<{
    batch_no: string;
    source: string;
    total: number;
    success_count: number;
    fail_count: number;
    results: ImportRecord[];
  } | null>(null);
  const [error, setError] = useState('');

  const handleDemo = (idx: number) => {
    setJsonText(JSON.stringify(idx === 1 ? DEMO_DATA_1 : DEMO_DATA_2, null, 2));
  };

  const handleImport = async () => {
    setError('');
    setResults(null);

    if (!source.trim()) {
      setError('请填写导入来源');
      return;
    }

    let data;
    try {
      data = JSON.parse(jsonText);
    } catch {
      setError('JSON 格式错误，请检查数据');
      return;
    }

    if (!Array.isArray(data) || data.length === 0) {
      setError('请提供有效的数据数组');
      return;
    }

    setImporting(true);
    try {
      const res = await api.importOrders({ source, data });
      setResults(res.data);
    } catch (err: any) {
      setError(err.message || '导入失败');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-title">批量导入器材巡检单</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <a className="btn" href="/orders">返回列表</a>
          <a className="btn" href="/batches">查看导入批次</a>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <div className="form-row">
          <label className="form-label">导入来源</label>
          <input
            className="input"
            style={{ width: 300 }}
            value={source}
            onChange={e => setSource(e.target.value)}
            placeholder="如：离线台账、Excel导入、系统录入等"
          />
        </div>

        <div className="form-row">
          <label className="form-label">演示数据</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" onClick={() => handleDemo(1)}>加载演示数据（第一批次）</button>
            <button className="btn" onClick={() => handleDemo(2)}>加载演示数据（第二批次，含冲突/缺项）</button>
          </div>
          <div style={{ fontSize: 12, color: '#909399', marginTop: 6 }}>
            提示：演示数据 2 包含重复单据号和缺编号项，用于验证冲突检测和校验逻辑
          </div>
        </div>

        <div className="form-row">
          <label className="form-label">导入数据（JSON 数组格式）</label>
          <textarea
            className="textarea"
            style={{ minHeight: 300, fontFamily: 'monospace', fontSize: 13 }}
            value={jsonText}
            onChange={e => setJsonText(e.target.value)}
            placeholder='[{"order_no":"INS-XXX","equipment_name":"灭火器","equipment_model":"MFZ/ABC4","inspection_date":"2024-06-01","inspector":"张巡检","due_date":"2024-06-15"}]'
          />
          <div style={{ fontSize: 12, color: '#909399', marginTop: 6 }}>
            字段说明：order_no（单据号，唯一必填）、equipment_name（器材名称，必填）、equipment_model、inspection_date、inspector、due_date、station
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            className="btn btn-primary"
            onClick={handleImport}
            disabled={importing}
          >
            {importing ? '导入中...' : '执行导入'}
          </button>
        </div>
      </div>

      {results && (
        <div className="card">
          <h3 style={{ fontSize: 16, fontWeight: 500, marginBottom: 12 }}>
            导入结果
          </h3>
          <div style={{ marginBottom: 16, display: 'flex', gap: 12 }}>
            <span className="tag tag-info">批次号：{results.batch_no}</span>
            <span className="tag">来源：{results.source}</span>
            <span className="tag">总计：{results.total}</span>
            <span className="tag tag-success">成功：{results.success_count}</span>
            <span className="tag tag-danger">失败：{results.fail_count}</span>
          </div>
          <table>
            <thead>
              <tr>
                <th>单据号</th>
                <th>结果</th>
                <th>是否重复</th>
                <th>是否冲突</th>
                <th>说明</th>
              </tr>
            </thead>
            <tbody>
              {results.results.map((r, i) => (
                <tr key={i}>
                  <td>{r.order_no || '（空）'}</td>
                  <td>
                    <span className={`badge ${r.success ? 'badge-passed' : 'badge-overdue'}`}>
                      {r.success ? '成功' : '失败'}
                    </span>
                  </td>
                  <td>{r.is_duplicate ? <span className="tag tag-warning">是</span> : '否'}</td>
                  <td>{r.has_conflict ? <span className="tag tag-danger">是</span> : '否'}</td>
                  <td>{r.message}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div style={{ marginTop: 16, fontSize: 13, color: '#606266' }}>
            <strong>说明：</strong>重复回填、线上线下冲突和覆盖请求不会悄悄写入，会被系统拦截并标记为失败。
            您可以对失败项修正后重新提交导入（使用新批次号）。
          </div>
        </div>
      )}
    </div>
  );
}
