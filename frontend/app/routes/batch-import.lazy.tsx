import { createLazyFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { GET, POST } from "~/lib/api";

type Batch = {
  id: number;
  batch_no: string;
  filename: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  errors: string[];
  imported_at: string;
  imported_by: number | null;
  imported_by_name: string | null;
  status: string;
  status_label: string;
};

const DEMO_RECORDS = [
  {
    apartment_no: "D栋203",
    facility_type: "水电",
    facility_name: "热水器",
    description: "热水器不出热水，需要检查加热管",
    priority: "high",
    contact_name: "李租客",
    contact_phone: "13900112233",
    photos: ["demo_photo_1.jpg", "demo_photo_2.jpg"],
    has_diff: true,
    diffs: [
      { field_name: "facility_name", field_label: "设施名称", online_value: "电热水器", imported_value: "热水器" },
      { field_name: "priority", field_label: "优先级", online_value: "medium", imported_value: "high" },
    ],
  },
  {
    apartment_no: "E栋601",
    facility_type: "门窗",
    facility_name: "阳台推拉门",
    description: "推拉门滑轮损坏，开关困难",
    priority: "medium",
    contact_name: "王租客",
    contact_phone: "13800223344",
    photos: ["door_1.jpg"],
  },
  {
    apartment_no: "A栋1102",
    facility_type: "家电",
    facility_name: "洗衣机",
    description: "洗衣机排水管漏水",
    priority: "low",
    contact_name: "张租客",
    contact_phone: "13700334455",
    photos: [],
  },
];

export const Route = createLazyFileRoute("/batch-import")({
  component: BatchImportPage,
});

function BatchImportPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [importing, setImporting] = useState(false);
  const [jsonText, setJsonText] = useState(JSON.stringify(DEMO_RECORDS, null, 2));

  useEffect(() => {
    loadBatches();
  }, []);

  const loadBatches = async () => {
    setLoading(true);
    try {
      const data = await GET<Batch[]>("/api/batch-import/batches");
      setBatches(data);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const showMsg = (type: "success" | "error", text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 4000);
  };

  const doImport = async () => {
    setImporting(true);
    try {
      let records: any[];
      try {
        records = JSON.parse(jsonText);
      } catch {
        showMsg("error", "JSON 格式不正确，请检查");
        setImporting(false);
        return;
      }
      if (!Array.isArray(records)) {
        showMsg("error", "JSON 必须是数组格式");
        setImporting(false);
        return;
      }
      const r = await POST<any>("/api/batch-import/upload", {
        records,
        filename: `manual_${Date.now()}.json`,
      });
      showMsg("success", `导入完成：成功 ${r.success_count} 条，失败 ${r.fail_count} 条`);
      setJsonText(JSON.stringify(DEMO_RECORDS, null, 2));
      loadBatches();
    } catch (err: any) {
      showMsg("error", err.message || "导入失败");
    } finally {
      setImporting(false);
    }
  };

  const fmtDate = (s: string) => {
    if (!s) return "-";
    return new Date(s).toLocaleString("zh-CN");
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">批量导入</h1>
        <p className="text-gray-500 mt-1">批量导入维修工单后进行校验</p>
      </div>

      {message && (
        <div className={`px-4 py-3 rounded-lg text-sm ${
          message.type === "success" ? "bg-green-50 border border-green-200 text-green-700" : "bg-red-50 border border-red-200 text-red-700"
        }`}>
          {message.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-lg shadow border border-gray-200 p-5">
          <div className="flex justify-between items-center mb-3">
            <div className="font-semibold text-gray-900">导入数据（JSON 数组）</div>
            <button
              onClick={() => setJsonText(JSON.stringify(DEMO_RECORDS, null, 2))}
              className="text-xs text-blue-600 hover:underline"
            >
              恢复示例数据
            </button>
          </div>
          <textarea
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            rows={18}
            className="w-full px-3 py-2 border border-gray-300 rounded font-mono text-xs outline-none focus:border-blue-500"
            placeholder='[{"apartment_no":"A栋301","facility_name":"水龙头",...}]'
          />
          <div className="mt-4 flex justify-between items-center">
            <div className="text-xs text-gray-500">
              支持字段：order_no、apartment_no、facility_type、facility_name、description、priority、contact_name、contact_phone、photos、diffs
            </div>
            <button
              onClick={doImport}
              disabled={importing}
              className="px-5 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition font-medium disabled:opacity-50"
            >
              {importing ? "导入中..." : "开始导入校验"}
            </button>
          </div>
        </div>

        <div className="space-y-5">
          <div className="bg-white rounded-lg shadow border border-gray-200 p-5">
            <div className="font-semibold text-gray-900 mb-3">校验规则说明</div>
            <ul className="text-sm text-gray-600 space-y-2 list-disc list-inside">
              <li>设施报修信息不齐 → 工单停留在<strong>租务队列</strong>，无法派发</li>
              <li>师傅接单信息不齐 → 工单停留在<strong>协调队列</strong>，无法关闭</li>
              <li>验收回访信息不齐 → 工单停留在<strong>经理队列</strong>，无法关闭</li>
              <li>线上记录与导入来源不一致 → 详情页展示<strong>差异字段</strong>，标注具体内容</li>
              <li>状态流转均写入<strong>审计轨迹</strong>，可追溯每一步变更</li>
              <li>队列按职责拆分：租务专员 → 维修协调员 → 门店经理</li>
            </ul>
            <div className="mt-4 pt-4 border-t border-gray-100">
              <Link to={"/work-orders" as any} className="text-blue-600 hover:underline text-sm">
                查看所有维修工单 →
              </Link>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow border border-gray-200 p-5">
            <div className="font-semibold text-gray-900 mb-3">最近导入批次</div>
            {loading ? (
              <div className="text-sm text-gray-500 py-4">加载中...</div>
            ) : batches.length === 0 ? (
              <div className="text-sm text-gray-500 py-4">暂无导入批次</div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {batches.map((b) => (
                  <div key={b.id} className="border border-gray-100 rounded p-3 text-sm">
                    <div className="flex justify-between items-center">
                      <div>
                        <div className="font-mono text-xs text-gray-600">{b.batch_no}</div>
                        {b.imported_by_name && <div className="text-xs text-gray-500 mt-0.5">导入人：{b.imported_by_name}</div>}
                      </div>
                      <div className="flex space-x-2">
                        <span className="px-1.5 py-0.5 bg-green-100 text-green-700 rounded text-xs">
                          成功 {b.success_count}
                        </span>
                        {b.fail_count > 0 && (
                          <span className="px-1.5 py-0.5 bg-red-100 text-red-700 rounded text-xs">
                            失败 {b.fail_count}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-xs text-gray-500 mt-1">{b.filename}</div>
                    <div className="flex justify-between items-center mt-1">
                      <div className="text-xs text-gray-400">{fmtDate(b.imported_at)}</div>
                      <span className="text-xs text-gray-500">{b.status_label}</span>
                    </div>
                    {b.errors.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-gray-100">
                        {b.errors.map((e, i) => (
                          <div key={i} className="text-xs text-red-600">{e}</div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
