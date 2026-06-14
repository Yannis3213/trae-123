import { useState, useEffect } from "preact/hooks";
import AppLayout from "../components/AppLayout.tsx";
import { getExceptionLogs } from "../utils/api.ts";

const exceptionTypeNames: Record<string, string> = {
  duplicate_submit: "重复提交",
  cross_role: "跨角色操作",
  status_conflict: "状态冲突",
  version_mismatch: "版本不匹配",
  missing_evidence: "缺少证据",
  permission_denied: "权限不足",
  data_conflict: "数据冲突",
  overwrite_request: "覆盖请求",
};

const exceptionTypeColors: Record<string, string> = {
  duplicate_submit: "#faad14",
  cross_role: "#f5222d",
  status_conflict: "#fa8c16",
  version_mismatch: "#722ed1",
  missing_evidence: "#faad14",
  permission_denied: "#f5222d",
  data_conflict: "#fa8c16",
  overwrite_request: "#f5222d",
};

export default function ExceptionsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchLogs();
  }, []);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const result = await getExceptionLogs();
      if (result.code === 0 && result.data) {
        setLogs(result.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppLayout activeMenu="exceptions">
      <div class="card">
        <div class="card-header">
          <div class="card-title">异常日志</div>
          <button class="btn btn-default btn-sm" onClick={fetchLogs}>
            刷新
          </button>
        </div>

        <div class="alert alert-info text-sm">
          <strong>说明：</strong>
          异常日志作为操作证据记录，不会替代详情页的真实处理结果。仅用于审计和排查问题。
        </div>

        {loading ? (
          <p>加载中...</p>
        ) : logs.length === 0 ? (
          <p class="text-gray">暂无异常记录</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>异常类型</th>
                <th>关联单据</th>
                <th>操作人</th>
                <th>请求路径</th>
                <th>详情</th>
                <th>证据</th>
                <th>状态</th>
                <th>时间</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td>
                    <span
                      class="status-tag"
                      style={`background: ${exceptionTypeColors[log.exception_type] || "#999"}`}
                    >
                      {exceptionTypeNames[log.exception_type] || log.exception_type}
                    </span>
                  </td>
                  <td class="text-sm">
                    {log.revision_id ? (
                      <a href={`/revisions/${log.revision_id}`} class="link">
                        #{log.revision_id}
                      </a>
                    ) : log.batch_no ? (
                      <a href={`/batch/${log.batch_no}`} class="link">
                        {log.batch_no}
                      </a>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td class="text-sm">{log.operator || "-"}</td>
                  <td class="text-sm text-gray">
                    {log.request_method} {log.request_path}
                  </td>
                  <td class="text-sm">{log.detail || "-"}</td>
                  <td class="text-sm text-gray">{log.evidence || "-"}</td>
                  <td>
                    {log.resolved ? (
                      <span class="status-tag" style="background: #52c41a;">
                        已解决
                      </span>
                    ) : (
                      <span class="status-tag" style="background: #f5222d;">
                        未解决
                      </span>
                    )}
                  </td>
                  <td class="text-sm text-gray">
                    {new Date(log.created_at).toLocaleString("zh-CN")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </AppLayout>
  );
}
