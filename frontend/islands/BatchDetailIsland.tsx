import { useState, useEffect } from "preact/hooks";
import { getBatchDetail, retryBatchItem, statusNames } from "../utils/api.ts";

export default function BatchDetailIsland(props: { batchNo: string }) {
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<any>(null);
  const [message, setMessage] = useState<{ type: string; text: string } | null>(null);

  useEffect(() => {
    fetchDetail();
  }, []);

  const fetchDetail = async () => {
    setLoading(true);
    try {
      const result = await getBatchDetail(props.batchNo);
      if (result.code === 0) {
        setDetail(result.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const showMessage = (type: string, text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3000);
  };

  const handleRetry = async (itemId: number) => {
    try {
      const result = await retryBatchItem(itemId);
      if (result.code === 0) {
        showMessage("success", `重试成功");
        fetchDetail();
      } else {
        showMessage("error", result.message);
      }
    } catch (err) {
      showMessage("error", "重试失败");
    }
  };

  if (loading) {
    return <div class="card">加载中...</div>;
  }

  if (!detail) {
    return <div class="card">未找到批次信息</div>;
  }

  const batch = detail.batch || detail.import || detail.operation;
  const items = detail.items || [];

  return (
    <div>
      {message && (
        <div class={`alert alert-${message.type}`} style="margin-bottom:16px;">
          {message.text}
        </div>
      )}

      <div class="card">
        <div class="card-header">
          <span class="card-title">批次详情 - {batch.batch_no}</span>
          <button class="btn btn-sm btn-default" onClick={() => window.history.back()}>返回</button>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
          <div class="detail-item"><span class="detail-label">批次号：</span><span class="detail-value">{batch.batch_no}</span></div>
          <div class="detail-item"><span class="detail-label">来源/类型：</span><span class="detail-value">{batch.source || batch.operation_type}</span></div>
          <div class="detail-item"><span class="detail-label">总数：</span><span class="detail-value">{batch.total_count}</span></div>
          <div class="detail-item"><span class="detail-label">成功：</span><span class="detail-value" style="color:#52c41a;">{batch.success_count}</span></div>
          <div class="detail-item"><span class="detail-label">失败：</span><span class="detail-value" style="color:#f5222d;">{batch.fail_count}</span></div>
          <div class="detail-item"><span class="detail-label">操作人：</span><span class="detail-value">{batch.imported_by || batch.operator_name || batch.operator}</span></div>
          <div class="detail-item"><span class="detail-label">差异说明：</span><span class="detail-value">{batch.diff_summary || batch.remark || "-"}</span></div>
          <div class="detail-item"><span class="detail-label">时间：</span><span class="detail-value">{batch.created_at?.slice(0, 19)}</span></div>
        </div>
      </div>

      <div class="card" style="margin-top:16px;">
        <div class="card-header">
          <span class="card-title">明细记录（共 {items.length} 条）</span>
        </div>
        <table>
          <thead>
            <tr>
              <th>行号</th>
              <th>单据号/标题</th>
              <th>分类</th>
              <th>状态</th>
              <th>结果</th>
              <th>失败原因</th>
              <th>冲突/重复</th>
              <th>重试</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it: any) => (
              <tr key={it.id}>
                <td>{it.line_no}</td>
                <td>
                  {it.revision_no ? <a href={`/revisions/${it.revision_id}`} class="link">{it.revision_no}</a> : it.title}
                </td>
                <td>{it.category || "-"}</td>
                <td><span class="status-tag" style="background:{it.status && statusNames[it.status] ? '' : '#999'};">
                  {statusNames[it.status] || it.status || "-"}
                </span></td>
                <td>{it.success ? <span style="color:#52c41a;">成功</span> : <span style="color:#f5222d;">失败</span>}</td>
                <td style="max-width:250px;">{it.fail_reason || it.conflict_detail || "-"}</td>
                <td>
                  {it.is_duplicate && <span style="color:#f5222d;">重复</span>}
                  {it.is_conflict && <span style="color:#fa8c16;">冲突</span>}
                  {!it.is_duplicate && !it.is_conflict && "-"}
                </td>
                <td>{it.retried ? `已重试 ${it.retry_count} 次` : "-"}</td>
                <td>
                  {!it.success && (
                    <button class="btn btn-sm btn-default" onClick={() => handleRetry(it.id)}>重试</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
