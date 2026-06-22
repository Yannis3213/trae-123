'use client';
import { useEffect, useState } from 'react';
import { useAuth } from '../../lib/auth';
import { useOrderRefresh } from '../../lib/orderRefresh';
import api, { BatchResult } from '../../lib/api';

export default function BatchList() {
  const { user } = useAuth();
  const { refreshTrigger } = useOrderRefresh();
  const [list, setList] = useState<BatchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [openDetail, setOpenDetail] = useState<number | null>(null);

  const load = () => {
    setLoading(true);
    api.get<any, any>('/batch-results').then((r: any) => r && setList(r.data || []))
      .catch(() => setList([])).finally(() => setLoading(false));
  };

  useEffect(() => { if (user) load(); }, [user, refreshTrigger]);

  const actionName = (a: string) => a === 'approve' ? '批量办理提交复核' : a === 'archive' ? '批量归档' : a;

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="text-lg font-semibold text-slate-800">批量操作结果</h2>
          <p className="text-xs text-slate-500 mt-0.5">审计批量办理/归档的执行明细</p>
        </div>
      </div>
      <div className="card-body">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>批次号</th>
                <th>操作类型</th>
                <th>操作人 / 角色</th>
                <th>总数</th>
                <th>成功</th>
                <th>失败</th>
                <th>成功率</th>
                <th>操作时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={9} className="text-center text-slate-400 py-6">加载中...</td></tr>}
              {!loading && list.length === 0 && <tr><td colSpan={9} className="text-center text-slate-400 py-6">暂无批量记录</td></tr>}
              {!loading && list.map((b) => (
                <>
                  <tr key={b.id}>
                    <td className="font-mono text-xs text-primary">{b.batch_no}</td>
                    <td className="text-sm">{actionName(b.action)}</td>
                    <td>
                      <div className="text-sm">{b.operator}</div>
                      <div className="text-xs text-slate-500">{b.operator_role}</div>
                    </td>
                    <td className="text-sm font-medium">{b.total_count}</td>
                    <td className="text-sm text-success font-medium">{b.success_count}</td>
                    <td className="text-sm text-danger font-medium">{b.fail_count}</td>
                    <td className="text-sm">
                      {b.total_count ? Math.round((b.success_count / b.total_count) * 100) : 0}%
                      <div className="w-16 h-1.5 bg-slate-200 rounded mt-1 overflow-hidden">
                        <div
                          className="h-full bg-success"
                          style={{ width: `${b.total_count ? (b.success_count / b.total_count) * 100 : 0}%` }}
                        />
                      </div>
                    </td>
                    <td className="text-xs text-slate-500">{new Date(b.created_at).toLocaleString('zh-CN')}</td>
                    <td>
                      <button onClick={() => setOpenDetail(openDetail === b.id ? null : b.id)} className="text-xs text-primary hover:underline">
                        {openDetail === b.id ? '收起' : '查看明细'}
                      </button>
                    </td>
                  </tr>
                  {openDetail === b.id && (
                    <tr>
                      <td colSpan={9} className="!bg-slate-50 !py-0 border-t-0">
                        <div className="p-4 space-y-3">
                          {b.details?.success_ids?.length > 0 && (
                            <div>
                              <div className="text-xs font-semibold text-success mb-1">✅ 成功订单 ID：</div>
                              <div className="flex flex-wrap gap-1">
                                {b.details.success_ids.map((id) => (
                                  <span key={id} className="text-xs px-2 py-0.5 rounded bg-green-100 text-green-800 font-mono">#{id}</span>
                                ))}
                              </div>
                            </div>
                          )}
                          {b.details?.fails?.length > 0 && (
                            <div>
                              <div className="text-xs font-semibold text-danger mb-1">❌ 失败明细：</div>
                              <div className="space-y-1">
                                {b.details.fails.map((f, i) => (
                                  <div key={i} className="text-xs p-2 rounded bg-red-50 border border-red-100">
                                    订单 #{f.id}：<span className="text-red-700">{f.reason}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
