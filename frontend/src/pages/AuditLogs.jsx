import React, { useState, useEffect } from 'react';
import { logApi } from '../api';
import dayjs from 'dayjs';
import Toast from '../components/Toast';

function AuditLogs() {
  const [activeTab, setActiveTab] = useState('operation');
  const [operationLogs, setOperationLogs] = useState([]);
  const [appealLogs, setAppealLogs] = useState([]);
  const [opTotal, setOpTotal] = useState(0);
  const [apTotal, setApTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [opPage, setOpPage] = useState(1);
  const [apPage, setApPage] = useState(1);
  const [pageSize] = useState(20);
  const [keyword, setKeyword] = useState('');
  const [operator, setOperator] = useState('');
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (activeTab === 'operation') {
      loadOperationLogs();
    } else {
      loadAppealLogs();
    }
  }, [activeTab, opPage, apPage, keyword, operator]);

  const loadOperationLogs = async () => {
    setLoading(true);
    try {
      const result = await logApi.getOperationLogs({
        order_no: keyword,
        operator,
        page: opPage,
        pageSize,
      });
      setOperationLogs(result.data.list);
      setOpTotal(result.data.total);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadAppealLogs = async () => {
    setLoading(true);
    try {
      const result = await logApi.getAuditLogs({
        page: apPage,
        pageSize,
      });
      setAppealLogs(result.data.list);
      setApTotal(result.data.total);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const opTotalPages = Math.ceil(opTotal / pageSize);
  const apTotalPages = Math.ceil(apTotal / pageSize);

  const getStatusClass = (status) => {
    switch (status) {
      case '待签收': return 'status-pending';
      case '异常回传': return 'status-exception';
      case '签收完成': return 'status-completed';
      default: return '';
    }
  };

  return (
    <div>
      <h2 className="page-title">审计轨迹</h2>

      <div className="card">
        <div className="tabs">
          <div
            className={`tab-item ${activeTab === 'operation' ? 'active' : ''}`}
            onClick={() => setActiveTab('operation')}
          >
            📋 订单操作记录
          </div>
          <div
            className={`tab-item ${activeTab === 'appeal' ? 'active' : ''}`}
            onClick={() => setActiveTab('appeal')}
          >
            📝 申诉处理记录
          </div>
        </div>

        {activeTab === 'operation' && (
          <>
            <div className="filter-bar">
              <div className="form-group" style={{ flex: 1, minWidth: '180px' }}>
                <label className="form-label">订单号</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="搜索订单号"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                />
              </div>
              <div className="form-group" style={{ flex: 1, minWidth: '150px' }}>
                <label className="form-label">操作人</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="搜索操作人"
                  value={operator}
                  onChange={(e) => setOperator(e.target.value)}
                />
              </div>
            </div>

            <table>
              <thead>
                <tr>
                  <th>时间</th>
                  <th>订单号</th>
                  <th>操作类型</th>
                  <th>状态变更</th>
                  <th>操作人</th>
                  <th>角色</th>
                  <th>异常原因</th>
                  <th>备注</th>
                </tr>
              </thead>
              <tbody>
                {operationLogs.map(log => (
                  <tr key={log.id}>
                    <td style={{ fontSize: '12px', color: '#6b7280', whiteSpace: 'nowrap' }}>
                      {dayjs(log.created_at).format('YYYY-MM-DD HH:mm:ss')}
                    </td>
                    <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>
                      {log.order_no}
                    </td>
                    <td>{log.operation_type}</td>
                    <td>
                      {log.from_status && log.to_status ? (
                        <>
                          <span className={`status-tag ${getStatusClass(log.from_status)}`}>
                            {log.from_status}
                          </span>
                          <span style={{ margin: '0 6px' }}>→</span>
                          <span className={`status-tag ${getStatusClass(log.to_status)}`}>
                            {log.to_status}
                          </span>
                        </>
                      ) : (
                        <span style={{ color: '#9ca3af' }}>-</span>
                      )}
                    </td>
                    <td>{log.operator}</td>
                    <td><span className="badge">{log.operator_role}</span></td>
                    <td style={{ fontSize: '12px', color: '#ef4444', maxWidth: '180px' }}>
                      {log.exception_reason || '-'}
                    </td>
                    <td style={{ fontSize: '12px', color: '#6b7280', maxWidth: '150px' }}>
                      {log.remark || '-'}
                    </td>
                  </tr>
                ))}
                {operationLogs.length === 0 && (
                  <tr><td colSpan={8} className="empty-state">暂无数据</td></tr>
                )}
              </tbody>
            </table>

            <div className="pagination">
              <div className="pagination-info">共 {opTotal} 条，第 {opPage} / {opTotalPages || 1} 页</div>
              <div className="pagination-btns">
                <button className="pagination-btn" onClick={() => setOpPage(opPage - 1)} disabled={opPage <= 1}>&lt;</button>
                <button className="pagination-btn" onClick={() => setOpPage(opPage + 1)} disabled={opPage >= opTotalPages}>&gt;</button>
              </div>
            </div>
          </>
        )}

        {activeTab === 'appeal' && (
          <>
            <table>
              <thead>
                <tr>
                  <th>时间</th>
                  <th>申诉ID</th>
                  <th>订单号</th>
                  <th>操作动作</th>
                  <th>操作人</th>
                  <th>角色</th>
                  <th>备注</th>
                </tr>
              </thead>
              <tbody>
                {appealLogs.map(log => (
                  <tr key={log.id}>
                    <td style={{ fontSize: '12px', color: '#6b7280', whiteSpace: 'nowrap' }}>
                      {dayjs(log.created_at).format('YYYY-MM-DD HH:mm:ss')}
                    </td>
                    <td style={{ fontFamily: 'monospace' }}>#{log.appeal_id}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>
                      {log.order_id && `订单 #${log.order_id}`}
                    </td>
                    <td>{log.action}</td>
                    <td>{log.operator}</td>
                    <td><span className="badge">{log.operator_role}</span></td>
                    <td style={{ fontSize: '12px', color: '#6b7280' }}>
                      {log.remark || '-'}
                    </td>
                  </tr>
                ))}
                {appealLogs.length === 0 && (
                  <tr><td colSpan={7} className="empty-state">暂无数据</td></tr>
                )}
              </tbody>
            </table>

            <div className="pagination">
              <div className="pagination-info">共 {apTotal} 条，第 {apPage} / {apTotalPages || 1} 页</div>
              <div className="pagination-btns">
                <button className="pagination-btn" onClick={() => setApPage(apPage - 1)} disabled={apPage <= 1}>&lt;</button>
                <button className="pagination-btn" onClick={() => setApPage(apPage + 1)} disabled={apPage >= apTotalPages}>&gt;</button>
              </div>
            </div>
          </>
        )}
      </div>

      <div className="card">
        <h3 className="card-title" style={{ marginBottom: '16px' }}>责任追溯说明</h3>
        <div style={{ fontSize: '14px', lineHeight: '1.8', color: '#4b5563' }}>
          <p><strong>运营专员：</strong>负责跨境订单的初始登记和信息录入，发起申诉和补正提交。</p>
          <p><strong>仓配主管：</strong>负责订单的过程核验，处理物流异常，更新订单状态和证据信息，受理申诉。</p>
          <p><strong>店铺负责人：</strong>负责订单的复核归档，最终确认订单状态，审批申诉结果。</p>
          <p style={{ marginTop: '12px', padding: '12px', background: '#f9fafb', borderRadius: '6px' }}>
            <strong>提示：</strong>所有操作均记录在案，操作人、时间、状态变更、异常原因等信息均可追溯，
            确保跨境订单全流程可审计、责任可追溯。
          </p>
        </div>
      </div>

      {toast && <Toast message={toast.message} type={toast.type} />}
    </div>
  );
}

export default AuditLogs;
