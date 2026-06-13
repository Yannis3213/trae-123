import { useState } from "react";
import { useNavigate } from "@remix-run/react";
import AppLayout from "~/components/AppLayout";
import { apiRequest } from "~/utils/api";
import type { ImportRequest, WorkOrderImportItem, BatchResult } from "~/types";

const ERROR_CODE_MAP: Record<string, { label: string; color: string }> = {
  OVERWRITE_BLOCKED: { label: "覆盖请求拦截", color: "bg-red-100 text-red-700" },
  DUPLICATE_LEDGER: { label: "重复台账", color: "bg-yellow-100 text-yellow-700" },
  ONLINE_OFFLINE_CONFLICT: { label: "线上线下冲突", color: "bg-orange-100 text-orange-700" },
  LEDGER_CREATE_ERROR: { label: "台账创建失败", color: "bg-red-100 text-red-700" },
  ORDER_CREATE_ERROR: { label: "工单创建失败", color: "bg-red-100 text-red-700" },
};

export default function ImportPage() {
  const navigate = useNavigate();
  const [source, setSource] = useState("");
  const [remarks, setRemarks] = useState("");
  const [items, setItems] = useState<WorkOrderImportItem[]>([
    {
      ledgerNo: "",
      orderNo: "",
      customerName: "",
      customerPhone: "",
      customerAddress: "",
      reportSource: "",
      reportContent: "",
      leakType: "",
      leakLocation: "",
      dueDate: "",
      sourceSystem: "离线台账",
      originalData: "",
    },
  ]);
  const [result, setResult] = useState<BatchResult | null>(null);
  const [loading, setLoading] = useState(false);

  const addItem = () => {
    setItems([
      ...items,
      {
        ledgerNo: "",
        orderNo: "",
        customerName: "",
        customerPhone: "",
        customerAddress: "",
        reportSource: "",
        reportContent: "",
        leakType: "",
        leakLocation: "",
        dueDate: "",
        sourceSystem: "离线台账",
        originalData: "",
      },
    ]);
  };

  const removeItem = (index: number) => {
    const newItems = [...items];
    newItems.splice(index, 1);
    setItems(newItems);
  };

  const updateItem = (index: number, field: keyof WorkOrderImportItem, value: string) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    setItems(newItems);
  };

  const loadSampleData = () => {
    setSource("线下台账导入");
    setRemarks("2024年6月第一批次离线台账导入");
    setItems([
      {
        ledgerNo: "LEDGER-IMPORT-001",
        orderNo: "WO20240614101",
        customerName: "孙先生",
        customerPhone: "13900139101",
        customerAddress: "朝阳区望京SOHO T1",
        reportSource: "现场巡查",
        reportContent: "地下管线漏水，已造成路面积水",
        leakType: "主管道漏损",
        leakLocation: "室外主干道",
        dueDate: "2024-06-20 18:00:00",
        sourceSystem: "CRM离线系统",
        originalData: "{'source':'crm','priority':'high'}",
      },
      {
        ledgerNo: "LEDGER-IMPORT-002",
        orderNo: "WO20240614102",
        customerName: "周女士",
        customerPhone: "13900139102",
        customerAddress: "海淀区中关村软件园",
        reportSource: "客户上门",
        reportContent: "办公区卫生间漏水严重",
        leakType: "支管漏损",
        leakLocation: "室内卫生间",
        dueDate: "2024-06-18 18:00:00",
        sourceSystem: "线下台账",
        originalData: "{'source':'offline','area':'software_park'}",
      },
      {
        ledgerNo: "LEDGER-IMPORT-003",
        orderNo: "WO20240614103",
        customerName: "物业公司",
        customerPhone: "13900139103",
        customerAddress: "西城区金融街购物中心",
        reportSource: "物业报修",
        reportContent: "消防栓被车辆撞坏漏水",
        leakType: "消防栓漏损",
        leakLocation: "室外停车场",
        dueDate: "2024-06-15 12:00:00",
        sourceSystem: "物业对接系统",
        originalData: "{'source':'property','emergency':'yes'}",
      },
    ]);
  };

  const handleImport = async () => {
    if (!source || items.length === 0) {
      alert("请填写来源并至少添加一条数据");
      return;
    }

    const validItems = items.filter((item) => item.ledgerNo && item.customerName);
    if (validItems.length === 0) {
      alert("请至少填写一条完整的数据（台账号和客户姓名为必填）");
      return;
    }

    setLoading(true);
    try {
      const req: ImportRequest = {
        source,
        remarks,
        items: validItems,
      };

      const data = await apiRequest<BatchResult>("/import", {
        method: "POST",
        body: JSON.stringify(req),
      });

      setResult(data);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppLayout>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">批量导入工单</h1>
          <p className="text-gray-500 mt-1">导入离线台账数据，自动创建抢修工单</p>
        </div>
        <div className="flex gap-2">
          <button className="btn btn-secondary" onClick={loadSampleData}>
            加载示例数据
          </button>
          <button className="btn btn-primary" onClick={addItem}>
            + 添加条目
          </button>
        </div>
      </div>

      {!result ? (
        <div className="space-y-6">
          <div className="card p-6">
            <h3 className="text-lg font-bold mb-4">导入信息</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">
                  数据来源 <span className="text-red-500">*</span>
                </label>
                <select
                  className="input"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                >
                  <option value="">请选择</option>
                  <option value="线下台账导入">线下台账导入</option>
                  <option value="Excel批量导入">Excel批量导入</option>
                  <option value="历史系统迁移">历史系统迁移</option>
                  <option value="第三方对接">第三方对接</option>
                </select>
              </div>
              <div>
                <label className="label">备注说明</label>
                <input
                  type="text"
                  className="input"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="可选：填写导入说明"
                />
              </div>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="p-6 border-b border-gray-200">
              <h3 className="text-lg font-bold">导入数据明细</h3>
              <p className="text-sm text-gray-500 mt-1">
                台账号为唯一键，重复导入将被拦截；工单号已存在将判定为线上线下冲突
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th className="w-12">#</th>
                    <th>台账号 *</th>
                    <th>工单号</th>
                    <th>客户姓名 *</th>
                    <th>联系电话</th>
                    <th>客户地址</th>
                    <th>漏水类型</th>
                    <th>截止日期</th>
                    <th>来源系统</th>
                    <th className="w-12">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="text-gray-500">{idx + 1}</td>
                      <td>
                        <input
                          type="text"
                          className="input !py-1 !text-sm"
                          value={item.ledgerNo}
                          onChange={(e) => updateItem(idx, "ledgerNo", e.target.value)}
                          placeholder="如: LEDGER-001"
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          className="input !py-1 !text-sm"
                          value={item.orderNo}
                          onChange={(e) => updateItem(idx, "orderNo", e.target.value)}
                          placeholder="如: WO2024..."
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          className="input !py-1 !text-sm"
                          value={item.customerName}
                          onChange={(e) => updateItem(idx, "customerName", e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          className="input !py-1 !text-sm"
                          value={item.customerPhone}
                          onChange={(e) => updateItem(idx, "customerPhone", e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          className="input !py-1 !text-sm"
                          value={item.customerAddress}
                          onChange={(e) => updateItem(idx, "customerAddress", e.target.value)}
                        />
                      </td>
                      <td>
                        <select
                          className="input !py-1 !text-sm"
                          value={item.leakType}
                          onChange={(e) => updateItem(idx, "leakType", e.target.value)}
                        >
                          <option value="">请选择</option>
                          <option value="主管道漏损">主管道漏损</option>
                          <option value="支管漏损">支管漏损</option>
                          <option value="龙头漏水">龙头漏水</option>
                          <option value="消防栓漏损">消防栓漏损</option>
                          <option value="水表漏损">水表漏损</option>
                        </select>
                      </td>
                      <td>
                        <input
                          type="text"
                          className="input !py-1 !text-sm"
                          value={item.dueDate}
                          onChange={(e) => updateItem(idx, "dueDate", e.target.value)}
                          placeholder="2024-06-20 18:00:00"
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          className="input !py-1 !text-sm"
                          value={item.sourceSystem}
                          onChange={(e) => updateItem(idx, "sourceSystem", e.target.value)}
                        />
                      </td>
                      <td>
                        {items.length > 1 && (
                          <button
                            className="text-red-500 hover:text-red-700"
                            onClick={() => removeItem(idx)}
                          >
                            ✕
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end gap-4">
            <button className="btn btn-secondary" onClick={() => navigate("/")}>
              取消
            </button>
            <button
              className="btn btn-primary px-8"
              onClick={handleImport}
              disabled={loading}
            >
              {loading ? "导入中..." : "开始导入"}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="card p-6">
            <h3 className="text-lg font-bold mb-4">导入结果</h3>
            <div className="grid grid-cols-4 gap-4 mb-6">
              <div className="text-center p-4 bg-gray-50 rounded-lg">
                <div className="text-3xl font-bold text-gray-900">{result.total}</div>
                <div className="text-sm text-gray-500 mt-1">提交总数</div>
              </div>
              <div className="text-center p-4 bg-green-50 rounded-lg">
                <div className="text-3xl font-bold text-green-600">{result.success}</div>
                <div className="text-sm text-gray-500 mt-1">成功</div>
              </div>
              <div className="text-center p-4 bg-red-50 rounded-lg">
                <div className="text-3xl font-bold text-red-600">{result.fail}</div>
                <div className="text-sm text-gray-500 mt-1">失败</div>
              </div>
              <div className="text-center p-4 bg-water-50 rounded-lg">
                <div className="text-3xl font-bold text-water-600">
                  {result.total > 0
                    ? ((result.success / result.total) * 100).toFixed(1)
                    : 0}%
                </div>
                <div className="text-sm text-gray-500 mt-1">成功率</div>
              </div>
            </div>

            <div className="mb-4 p-3 bg-water-50 rounded-lg">
              <div className="text-water-700">
                <span className="font-medium">批次号：</span> {result.batchId}
              </div>
            </div>

            <div className="space-y-3">
              {result.items.map((item, idx) => (
                <div
                  key={idx}
                  className={`p-4 rounded-lg border ${
                    item.success
                      ? "bg-green-50 border-green-200"
                      : "bg-red-50 border-red-200"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-white text-sm ${
                          item.success ? "bg-green-500" : "bg-red-500"
                        }`}
                      >
                        {item.success ? "✓" : "✕"}
                      </span>
                      <span className="font-mono">{item.id}</span>
                      {item.orderNo && (
                        <span className="text-gray-500">({item.orderNo})</span>
                      )}
                    </div>
                    <span
                      className={`font-medium ${
                        item.success ? "text-green-600" : "text-red-600"
                      }`}
                    >
                      {item.success ? "导入成功" : "导入失败"}
                    </span>
                  </div>
                  <div className="mt-2 ml-9 text-sm text-gray-600">{item.message}</div>
                  {item.exceptionCode && (
                    <div className="ml-9 mt-2">
                      <span
                        className={`badge ${
                          ERROR_CODE_MAP[item.exceptionCode]?.color ||
                          "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {ERROR_CODE_MAP[item.exceptionCode]?.label ||
                          item.exceptionCode}
                      </span>
                      <span className="ml-2 text-xs text-gray-400">
                        ({item.exceptionCode})
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-4">
            <button
              className="btn btn-secondary"
              onClick={() => {
                setResult(null);
                setItems([
                  {
                    ledgerNo: "",
                    orderNo: "",
                    customerName: "",
                    customerPhone: "",
                    customerAddress: "",
                    reportSource: "",
                    reportContent: "",
                    leakType: "",
                    leakLocation: "",
                    dueDate: "",
                    sourceSystem: "离线台账",
                    originalData: "",
                  },
                ]);
              }}
            >
              继续导入
            </button>
            <button className="btn btn-primary" onClick={() => navigate("/")}>
              返回列表
            </button>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
