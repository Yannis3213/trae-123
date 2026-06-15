import { useState } from 'react';
import { api, statusLabelMap } from '../lib/api';

const BATCH1_DEMO = [
  {
    order_no: 'XJ2025-IM-001',
    equipment_name: '正压式消防空气呼吸器',
    equipment_model: 'RHZK6.8/C',
    inspection_date: '2025-01-05',
    inspector: '张巡检',
    result: '合格',
    issues: '无',
    loss_type: '正常损耗',
    loss_reason: '气瓶使用年限到期',
    loss_date: '2025-01-06',
    quantity: 1,
    due_date: '2025-02-01',
  },
  {
    order_no: 'XJ2025-IM-002',
    equipment_name: '干粉灭火器',
    equipment_model: 'MFZ/ABC8',
    inspection_date: '2025-01-06',
    inspector: '李巡检',
    result: '需检修',
    issues: '压力表指针不足',
    loss_type: '损坏',
    loss_reason: '压力不足',
    loss_date: '2025-01-07',
    quantity: 2,
    due_date: '2025-02-05',
  },
  {
    order_no: 'XJ2025-IM-003',
    equipment_name: '消防头盔',
    equipment_model: 'FTK-B/A',
    inspection_date: '2025-01-07',
    inspector: '王巡检',
    result: '合格',
    issues: '无',
    due_date: '2025-02-10',
  },
];

const BATCH2_DEMO = [
  {
    order_no: 'XJ2025-IM-002',
    equipment_name: '干粉灭火器',
    equipment_model: 'MFZ/ABC8',
    inspection_date: '2025-01-08',
    inspector: '赵巡检',
    result: '复检合格',
    issues: '已更换压力表',
    loss_type: '损坏',
    loss_reason: '压力不足（已维修）',
    loss_date: '2025-01-09',
    quantity: 1,
    due_date: '2025-02-05',
  },
  {
    order_no: 'XJ2025-IM-004',
    equipment_name: '消防水带',
    equipment_model: '65mm-20m',
    inspection_date: '2025-01-08',
    inspector: '钱巡检',
    result: '合格',
    issues: '无',
    loss_type: '正常损耗',
    loss_reason: '使用年限到期',
    loss_date: '2025-01-10',
    quantity: 5,
    due_date: '2025-02-15',
  },
  {
    order_no: 'XJ2025-IM-005',
    equipment_name: '消防手套',
    equipment_model: 'ST-SH',
    inspection_date: '2025-01-09',
    inspector: '孙巡检',
    result: '需更换',
    issues: '磨损严重',
    loss_type: '报废',
    loss_reason: '磨损严重，不能继续使用',
    loss_date: '2025-01-11',
    quantity: 3,
    due_date: '2025-02-20',
  },
];

export default function ImportIsland() {
  const [source, setSource] = useState('offline_batch1');
  const [overwrite, setOverwrite] = useState(false);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<any>(null);
  const [showDetail, setShowDetail] = useState(false);

  const handleImportDemo = async (batch: number) => {
    setImporting(true);
    setResult(null);
    setMessage('');
    try {
      const data = batch === 1 ? BATCH1_DEMO : BATCH2_DEMO;
      const res = await api.importOrders({
        source: batch === 1 ? 'offline_batch1' : 'offline_batch2',
        data,
        overwrite,
      });
      setResult(res);
      setMessage(
        `导入完成：共 ${res.total} 条，成功 ${res.success_count}，失败 ${res.fail_count}，重复 ${res.duplicate_count}，冲突 ${res.conflict_count}`
      );
    } catch (err: any) {
      setMessage(err?.message || '导入失败');
    } finally {
      setImporting(false);
    }
  };

  const handleJsonImport = async () => {
    const input = prompt('请粘贴 JSON 数组数据：');
    if (!input) return;
    try {
      const data = JSON.parse(input);
      if (!Array.isArray(data)) {
        setMessage('JSON 必须是数组格式');
        return;
      }
      setImporting(true);
      setResult(null);
      const res = await api.importOrders({
        source,
        data,
        overwrite,
      });
      setResult(res);
      setMessage(
        `导入完成：共 ${res.total} 条，成功 ${res.success_count}，失败 ${res.fail_count}，重复 ${res.duplicate_count}，冲突 ${res.conflict_count}`
      );
    } catch (err: any) {
      setMessage(err?.message || '导入失败');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="page-container">
      {message && (
        <div className="toast" style={{ position: 'fixed', top: '60px', right: '20px', zIndex: 9999 }}>
          {message}
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h3 style={{ margin: 0 }}>离线台账导入</h3>
        </div>
        <div className="card-body">
          <div className="alert alert-info">
            <strong>导入说明：</strong>
            <ul style={{ margin: '8px 0 0 0', paddingLeft: 20 }}>
              <li>第一批：3 条新单据，全部为首次导入，应该全部成功</li>
              <li>第二批：3 条单据，其中 1 条与第一批重复（XJ2025-IM-002），2 条新单据</li>
              <li>重复单据会标记为 is_duplicate，不会覆盖已有数据</li>
              <li>线上线下冲突会标记为 has_conflict，保留线上版本</li>
              <li>即使开启"允许覆盖"，也强制禁止覆盖，仅做冲突标记</li>
            </ul>
          </div>

          <div className="form-group" style={{ marginTop: 20 }}>
            <label>来源标识</label>
            <select
              className="input"
              value={source}
              onChange={(e) => setSource(e.target.value)}
            >
              <option value="offline_batch1">第一批离线台账</option>
              <option value="offline_batch2">第二批离线台账</option>
              <option value="manual">手工导入</option>
            </select>
          </div>

          <div className="form-group">
            <label className="checkbox-label" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="checkbox"
                checked={overwrite}
                onChange={(e) => setOverwrite(e.target.checked)}
              />
              允许覆盖（已开启强制保护，即使勾选也不会覆盖）
            </label>
          </div>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <button
              className="btn btn-primary"
              onClick={() => handleImportDemo(1)}
              disabled={importing}
            >
              {importing ? '导入中...' : '导入第一批演示数据'}
            </button>
            <button
              className="btn btn-primary"
              onClick={() => handleImportDemo(2)}
              disabled={importing}
            >
              {importing ? '导入中...' : '导入第二批演示数据'}
            </button>
            <button
              className="btn btn-default"
              onClick={handleJsonImport}
              disabled={importing}
            >
              粘贴 JSON 导入
            </button>
          </div>
        </div>
      </div>

      {result && (
        <div className="card">
          <div className="card-header">
            <h3 style={{ margin: 0 }}>
              导入结果 - {result.batch_no}
              <button
                className="btn btn-default btn-sm"
                style={{ marginLeft: 12 }}
                onClick={() => setShowDetail(!showDetail)}
              >
                {showDetail ? '收起明细' : '展开明细'}
              </button>
            </h3>
          </div>
          <div className="card-body">
            <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>
              <div className="stat-card">
                <div className="stat-value">{result.total}</div>
                <div className="stat-label">总计</div>
              </div>
              <div className="stat-card accepted">
                <div className="stat-value">{result.success_count}</div>
                <div className="stat-label">成功</div>
              </div>
              <div className="stat-card" style={{ background: '#f8d7da' }}>
                <div className="stat-value" style={{ color: '#721c24' }}>{result.fail_count}</div>
                <div className="stat-label" style={{ color: '#721c24' }}>失败</div>
              </div>
              <div className="stat-card" style={{ background: '#fff3cd' }}>
                <div className="stat-value" style={{ color: '#856404' }}>{result.duplicate_count}</div>
                <div className="stat-label" style={{ color: '#856404' }}>重复</div>
              </div>
              <div className="stat-card" style={{ background: '#f5c6cb' }}>
                <div className="stat-value" style={{ color: '#721c24' }}>{result.conflict_count}</div>
                <div className="stat-label" style={{ color: '#721c24' }}>冲突</div>
              </div>
            </div>

            {showDetail && (
              <div className="table-container" style={{ marginTop: 20 }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>单据编号</th>
                      <th>器材名称</th>
                      <th>状态</th>
                      <th>成功</th>
                      <th>重复</th>
                      <th>冲突</th>
                      <th>说明</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.results.map((r: any, i: number) => (
                      <tr key={i}>
                        <td>{r.order_no}</td>
                        <td>{r.equipment_name || '-'}</td>
                        <td>
                          <span className={`badge badge-${r.status}`}>
                            {statusLabelMap[r.status] || r.status}
                          </span>
                        </td>
                        <td>
                          <span className={`badge ${r.success ? 'badge-success' : 'badge-danger'}`}>
                            {r.success ? '是' : '否'}
                          </span>
                        </td>
                        <td>
                          <span className={`badge ${r.is_duplicate ? 'badge-warning' : 'badge-default'}`}>
                            {r.is_duplicate ? '重复' : '否'}
                          </span>
                        </td>
                        <td>
                          <span className={`badge ${r.has_conflict ? 'badge-danger' : 'badge-default'}`}>
                            {r.has_conflict ? '冲突' : '否'}
                          </span>
                        </td>
                        <td>{r.message || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h3 style={{ margin: 0 }}>业务规则说明</h3>
        </div>
        <div className="card-body">
          <div className="detail-grid" style={{ gridTemplateColumns: '1fr' }}>
            <div className="detail-item">
              <span className="detail-label">重复检测</span>
              <span className="detail-value">
                系统内已存在相同单据号 → 标记为 is_duplicate，不计入成功数，不覆盖
              </span>
            </div>
            <div className="detail-item">
              <span className="detail-label">批次内重复</span>
              <span className="detail-value">
                同一批导入数据中有重复单据号 → 仅第一条处理，后续标记为批次内重复
              </span>
            </div>
            <div className="detail-item">
              <span className="detail-label">线上线下冲突</span>
              <span className="detail-value">
                已有单据与导入数据内容不一致 → 标记 has_conflict，保留线上版本
              </span>
            </div>
            <div className="detail-item">
              <span className="detail-label">覆盖请求</span>
              <span className="detail-value">
                即使开启 overwrite 参数，也强制禁止覆盖，仅做冲突标记，确保数据安全
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
