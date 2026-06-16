import { Component, createSignal } from "solid-js";
import { useNavigate, A } from "@solidjs/router";
import { useAuth } from "../../lib/auth";
import { Layout } from "../../components/Layout";
import { api } from "../../lib/api";

const BatchImportPage: Component = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [batchName, setBatchName] = createSignal("");
  const [jsonText, setJsonText] = createSignal(
    JSON.stringify(
      [
        {
          order_no: "DQ20250101",
          student_name: "测试学生1",
          student_id: "20230001",
          school_name: "阳光职业技能学校",
          major: "计算机应用",
          enterprise_name: "测试科技公司",
          position_name: "测试实习生",
          internship_start: "2025-01-01",
          internship_end: "2025-06-30",
        },
        {
          order_no: "DQ20250102",
          student_name: "缺材料测试",
          student_id: "",
          school_name: "阳光职业技能学校",
          major: "",
          enterprise_name: "",
          position_name: "运营实习生",
        },
        {
          order_no: "DQ20250103",
          student_name: "逾期测试",
          student_id: "20230003",
          school_name: "阳光职业技能学校",
          major: "电子商务",
          enterprise_name: "过期企业",
          position_name: "实习生",
          internship_start: "2022-01-01",
          internship_end: "2022-06-30",
        },
        {
          order_no: "DQ20240001",
          student_name: "刘同学",
          student_id: "20220101",
          school_name: "阳光职业技能学校",
          major: "计算机应用",
          enterprise_name: "变更后企业名称",
          position_name: "前端开发实习生",
        },
        {
          order_no: "DQ20240004",
          student_name: "并发冲突测试",
          student_id: "20220104",
          school_name: "阳光职业技能学校",
          major: "会计电算化",
          enterprise_name: "恒信会计师事务所",
          position_name: "审计助理实习生",
          _expected_version: 0,
        },
      ],
      null,
      2
    )
  );
  const [loading, setLoading] = createSignal(false);
  const [result, setResult] = createSignal<any>(null);
  const [error, setError] = createSignal("");

  const handleImport = async () => {
    setError("");
    setResult(null);
    setLoading(true);
    try {
      let rows: any[];
      try {
        rows = JSON.parse(jsonText());
        if (!Array.isArray(rows)) throw new Error("必须是数组");
      } catch (e: any) {
        setError("JSON 解析失败：" + e.message);
        return;
      }

      const data = await api.importBatch({
        rows,
        batch_name: batchName() || "手动导入批次",
        source: "manual_import",
      });
      setResult(data);
    } catch (e: any) {
      setError(e.message || "导入失败");
    } finally {
      setLoading(false);
    }
  };

  const failureCategoryStyle = (category: string) => {
    const map: Record<string, string> = {
      "缺材料": "bg-red-100 text-red-700 border-red-200",
      "逾期": "bg-yellow-100 text-yellow-700 border-yellow-200",
      "退回": "bg-purple-100 text-purple-700 border-purple-200",
      "并发冲突": "bg-orange-100 text-orange-700 border-orange-200",
      "系统异常": "bg-gray-100 text-gray-700 border-gray-200",
    };
    return map[category] || "bg-gray-100 text-gray-600";
  };

  if (!user()) {
    return (
      <Layout>
        <div class="text-center py-12 text-gray-400">请先登录</div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <div>
            <A href="/batches" class="text-sm text-gray-500 hover:text-blue-600">
              ← 返回批次列表
            </A>
            <h2 class="text-xl font-bold text-gray-800 mt-1">批量导入实习派遣单</h2>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-6">
          <div class="bg-white rounded-lg shadow p-6">
            <h3 class="font-bold text-gray-800 mb-4">导入配置</h3>

            <div class="space-y-4">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">
                  批次名称
                </label>
                <input
                  type="text"
                  value={batchName()}
                  onInput={(e) => setBatchName(e.target.value)}
                  placeholder="请输入批次名称"
                  class="w-full px-3 py-2 border rounded text-sm"
                />
              </div>

              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">
                  导入数据（JSON 数组格式）
                </label>
                <textarea
                  value={jsonText()}
                  onInput={(e) => setJsonText(e.target.value)}
                  rows={20}
                  class="w-full px-3 py-2 border rounded text-xs font-mono"
                  placeholder='[{"order_no": "...", "student_name": "..."}]'
                />
                <p class="text-xs text-gray-500 mt-1">
                  字段：order_no(可选), student_name, student_id, school_name, major,
                  enterprise_name, position_name, internship_start, internship_end,
                  return_visit_evidence, return_visit_evaluation
                </p>
              </div>

              {error() && (
                <div class="p-3 bg-red-50 text-red-600 text-sm rounded">
                  {error()}
                </div>
              )}

              <button
                onClick={handleImport}
                disabled={loading()}
                class="w-full py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
              >
                {loading() ? "导入中..." : "开始批量导入"}
              </button>
            </div>
          </div>

          <div class="bg-white rounded-lg shadow p-6">
            <h3 class="font-bold text-gray-800 mb-4">导入结果</h3>

            {!result() && !loading() && (
              <div class="text-center py-12 text-gray-400">
                左侧填写数据后点击"开始批量导入"
              </div>
            )}

            {loading() && (
              <div class="text-center py-12 text-gray-400">导入中...</div>
            )}

            {result() && (
              <div class="space-y-4">
                <div class="grid grid-cols-4 gap-3 text-center">
                  <div class="p-3 bg-gray-50 rounded">
                    <div class="text-2xl font-bold text-gray-700">
                      {result().total_count}
                    </div>
                    <div class="text-xs text-gray-500">总数</div>
                  </div>
                  <div class="p-3 bg-green-50 rounded">
                    <div class="text-2xl font-bold text-green-600">
                      {result().success_count}
                    </div>
                    <div class="text-xs text-gray-500">成功</div>
                  </div>
                  <div class="p-3 bg-red-50 rounded">
                    <div class="text-2xl font-bold text-red-600">
                      {result().failed_count}
                    </div>
                    <div class="text-xs text-gray-500">失败</div>
                  </div>
                  <div class="p-3 bg-orange-50 rounded">
                    <div class="text-2xl font-bold text-orange-600">
                      {result().duplicate_count}
                    </div>
                    <div class="text-xs text-gray-500">重复</div>
                  </div>
                </div>

                <div class="pt-3 border-t">
                  <div class="text-sm font-medium text-gray-700 mb-2">
                    批次号：
                    <span class="text-blue-600">{result().batch.batch_no}</span>
                  </div>
                  <A
                    href={`/batch/${result().batch.id}`}
                    class="text-sm text-blue-600 hover:underline"
                  >
                    → 查看批次详情
                  </A>
                </div>

                {result().failed_items?.length > 0 && (
                  <div class="pt-3 border-t">
                    <div class="text-sm font-medium text-red-600 mb-2">
                      失败明细（{result().failed_items.length} 条）
                      <span class="text-xs text-gray-500 ml-2">
                        缺材料 / 逾期 / 退回 / 并发冲突
                      </span>
                    </div>
                    <div class="space-y-2 max-h-64 overflow-y-auto">
                      {result().failed_items.map((item: any, idx: number) => (
                        <div
                          key={idx}
                          class="p-2 bg-red-50 text-xs rounded border border-red-100"
                        >
                          <div class="flex items-center justify-between">
                            <div class="font-medium text-red-700">
                              第 {item.row} 行 · {item.order_no || "无单号"}
                            </div>
                            {item.category && (
                              <span
                                class={`px-1.5 py-0.5 text-xs rounded border ${failureCategoryStyle(item.category)}`}
                              >
                                {item.category}
                              </span>
                            )}
                          </div>
                          <div class="text-gray-700 mt-1">{item.student_name}</div>
                          <div class="text-red-600 mt-1">{item.reason}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {result().duplicate_items?.length > 0 && (
                  <div class="pt-3 border-t">
                    <div class="text-sm font-medium text-orange-600 mb-2">
                      重复拦截（重复回填拦截）
                    </div>
                    <div class="space-y-2 max-h-48 overflow-y-auto">
                      {result().duplicate_items.map((item: any, idx: number) => (
                        <div
                          key={idx}
                          class="p-2 bg-orange-50 text-xs rounded border border-orange-100"
                        >
                          <div class="font-medium text-orange-700">
                            第 {item.row} 行 · {item.order_no}
                          </div>
                          <div class="text-orange-600 mt-1">{item.reason}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default BatchImportPage;
