import { useState, useEffect } from "preact/hooks";
import { getExceptionLogs } from "../utils/api.ts";

export default function ExceptionsIsland() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const result = await getExceptionLogs();
      if (result.code === 0) {
        setLogs(result.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const exceptionTypeNames: Record<string, string> = {
    duplicate_submit: "重复提交",
    cross_role: "跨角色操作",
    status_conflict: "状态冲突",
    version_mismatch: "旧版本提交",
    missing_evidence: "缺证据",
    permission_denied: "权限不足",
    data_conflict: "线上线下冲突",
    overwrite_request: "覆盖请求",
  };

  return (
    <div class="card">
      <div class="card-header">
        <span class="card-title">异常日志（仅作审计证据，不替代详情页真实处理结果）</span>
      </div>
      {loading ? (
        <p>加载中...</p>
      ) : logs.length === 0 ? (
        <p class="text-gray">暂无异常日志</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>类型</th>
              <th>关联单据</th>
              <th>操作人</th>
              <th>IP</th>
              <th>详情</th>
              <th>证据</th>
              <th>时间</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}>
                <td><span style="color:#f5222d;">{exceptionTypeNames[l.exception_type] || l.exception_type}</span></td>
                <td>{l.revision_id ? <a href={`/revisions/${l.revision_id}`} class="link">#{l.revision_id}</a> : l.batch_no || "-"}</td>
                <td>{l.operator}</td>
                <td>{l.ip_address}</td>
                <td style="max-width:300px;">{l.detail}</td>
                <td style="max-width:200px;" class="text-sm text-gray">{l.evidence || "-"}</td>
                <td>{l.created_at?.slice(0, 19)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
