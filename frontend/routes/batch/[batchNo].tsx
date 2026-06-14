import { useState, useEffect } from "preact/hooks";
import AppLayout from "../../components/AppLayout.tsx";
import {
  getBatchDetail,
  retryBatchItem,
  statusNames,
} from "../../utils/api.ts";

export default function BatchDetailPage() {
  const [batchData, setBatchData] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [batchNo, setBatchNo] = useState("");
  const [message, setMessage] = useState<{ type: string; text: string } | null>(null);

  useEffect(() => {
    const pathParts = window.location.pathname.split("/");
    const no = pathParts[pathParts.length - 1];
    setBatchNo(no);
    fetchDetail(no);
  }, []);

  const fetchDetail = async (no: string) => {
    setLoading(true);
    try {
      const result = await getBatchDetail(no);
      if (result.code === 0 && result.data) {
        setBatchData(result.data.batch);
        setItems(result.data.items || []);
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
    if (!confirm("确定要重试这条导入记录吗？")) return;

    try {
      const result = await retryBatchItem(itemId);
      if (result.code === 0) {
        showMessage("success", "重试成功");
        fetchDetail(batchNo);
      } else {
        showMessage("error", result.message);
      }
    } catch (err) {
      showMessage("error", "重试失败");
    }
  };

  if (loading) {
    return (
      <AppLayout activeMenu="batch">
        <div class="card">
          <p>加载中...</p>
        </div>
      </AppLayout>
    );
  }

  const isImport = batchData?.source !== undefined;

  return (
    <AppLayout activeMenu="batch">
      {message && (
        <div class={`alert alert-${message.type}`} style="margin-bottom: 16px;">
          {message.text}
        </div>
      )}

      <div class="card">
        <div class="card-header">
          <div style="display: flex; align-items: center; gap: 12px;">
            <a href="/batch" class="link">← 返回批量管理</a>
            <div class="card-title" style="margin-bottom: 0;">
              {isImport ? "导入批次详情" : "批量操作详情"}
            </div>
          </div>
          <div style="display: flex; gap: 8px;">
            <span class="badge" style="background: #52c41a;">
              成功 {batchData?.success_count || 0}
            </span>
            <span class="badge" style="background: #f5222d;">
              失败 {batchData?.fail_count || 0}
            </span>
          </div>
        </div>

        {isImport ? (
          <>
            <div class="detail-item">
              <div class="detail-label">批次号：</div>
              <div class="detail-value">{batchData?.batch_no}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">来源：</div>
              <div class="detail-value">{batchData?.source}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">总数：</div>
              <div class="detail-value">{batchData?.total_count} 条</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">导入人：</div>
              <div class="detail-value">{batchData?.imported_by}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">导入时间：</div>
              <div class="detail-value">
                {batchData?.imported_at
                  ? new Date(batchData.imported_at).toLocaleString("zh-CN")
                  : "-"}
              </div>
            </div>
            <div class="detail-item">
              <div class="detail-label">文件名：</div>
              <div class="detail-value">{batchData?.file_name || "-"}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">差异说明：</div>
              <div class="detail-value">{batchData?.diff_summary || "-"}</div>
            </div>
            {batchData?.remark && (
              <div class="detail-item">
                <div class="detail-label">备注：</div>
                <div class="detail-value">{batchData.remark}</div>
              </div>
            )}
          </>
        ) : (
          <>
            <div class="detail-item">
              <div class="detail-label">批次号：</div>
              <div class="detail-value">{batchData?.batch_no}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">操作类型：</div>
              <div class="detail-value">{batchData?.operation_type}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">目标状态：</div>
              <div class="detail-value">
                {batchData?.target_status
                  ? statusNames[batchData.target_status] || batchData.target_status
                  : "-"}
              </div>
            </div>
            <div class="detail-item">
              <div class="detail-label">总数：</div>
              <div class="detail-value">{batchData?.total_count} 条</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">操作人：</div>
              <div class="detail-value">{batchData?.operator}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">操作时间：</div>
              <div class="detail-value">
                {new Date(batchData?.created_at || "").toLocaleString("zh-CN")}
              </div>
            </div>
            {batchData?.remark && (
              <div class="detail-item">
                <div class="detail-label">备注：</div>
                <div class="detail-value">{batchData.remark}</div>
              </div>
            )}
          </>
        )}
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">{isImport ? "导入明细" : "操作明细"}</div>
        </div>

        {items.length === 0 ? (
          <p class="text-gray">暂无数据</p>
        ) : (
          <table>
            <thead>
              <tr>
                {isImport && <th>行号</th>}
                <th>单据号</th>
                <th>标题</th>
                {isImport && <th>分类</th>}
                {!isImport && <th>从状态</th>}
                {!isImport && <th>到状态</th>}
                <th>状态</th>
                <th>失败原因</th>
                {isImport && <th>操作</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  {isImport && <td class="text-sm">{item.line_no}</td>}
                  <td class="text-sm">
                    {item.revision_id ? (
                      <a href={`/revisions/${item.revision_id}`} class="link">
                        {item.revision_no}
                      </a>
                    ) : (
                      item.revision_no || "-"
                    )}
                  </td>
                  <td>{item.title}</td>
                  {isImport && <td class="text-sm">{item.category || "-"}</td>}
                  {!isImport && (
                    <td class="text-sm">
                      {item.from_status
                        ? statusNames[item.from_status] || item.from_status
                        : "-"}
                    </td>
                  )}
                  {!isImport && (
                    <td class="text-sm">
                      {item.to_status
                        ? statusNames[item.to_status] || item.to_status
                        : "-"}
                    </td>
                  )}
                  <td>
                    {item.success ? (
                      <span class="status-tag" style="background: #52c41a;">
                        成功
                      </span>
                    ) : (
                      <span class="status-tag" style="background: #f5222d;">
                        失败
                      </span>
                    )}
                    {isImport && item.is_duplicate && (
                      <span class="badge" style="margin-left: 4px;">重复</span>
                    )}
                    {isImport && item.is_conflict && (
                      <span class="badge" style="background: #faad14; margin-left: 4px;">
                        冲突
                      </span>
                    )}
                  </td>
                  <td class="text-sm" style="color: #f5222d;">
                    {item.fail_reason || "-"}
                  </td>
                  {isImport && (
                    <td>
                      {!item.success && !item.is_duplicate && (
                        <button
                          class="btn btn-link btn-sm"
                          onClick={() => handleRetry(item.id)}
                        >
                          重试
                        </button>
                      )}
                      {item.retried && (
                        <span class="text-xs text-gray">
                          （已重试 {item.retry_count} 次）
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </AppLayout>
  );
}
