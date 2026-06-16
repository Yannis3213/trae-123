import { useState } from "react";
import {
  batchImport,
  retryDetail,
  type Order,
  type BatchDetail,
  type BatchImportResponse,
  type RetryResponse,
} from "~/utils/api";
import BatchResultTable from "~/components/BatchResultTable";

interface OrderForm {
  order_no: string;
  delivery_date: string;
  route_name: string;
  driver_name: string;
  vehicle_no: string;
  departure_temp: string;
  arrival_temp: string;
  temperature_ok: string;
  station_name: string;
  station_leader: string;
  sign_status: string;
  exception_type: string;
  exception_remark: string;
}

const emptyForm: OrderForm = {
  order_no: "",
  delivery_date: "",
  route_name: "",
  driver_name: "",
  vehicle_no: "",
  departure_temp: "",
  arrival_temp: "",
  temperature_ok: "true",
  station_name: "",
  station_leader: "",
  sign_status: "正常签收",
  exception_type: "无",
  exception_remark: "",
};

export default function BatchImportPage() {
  const [mode, setMode] = useState<"manual" | "json">("manual");
  const [forms, setForms] = useState<OrderForm[]>([{ ...emptyForm }]);
  const [jsonText, setJsonText] = useState("");
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<BatchImportResponse | null>(null);
  const [error, setError] = useState("");
  const [retryingId, setRetryingId] = useState<number | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);
  const [retries, setRetries] = useState<any[]>([]);

  const userRole = (() => {
    if (typeof window === "undefined") return "";
    try {
      const u = JSON.parse(localStorage.getItem("user") || "{}");
      return u.role || "";
    } catch {
      return "";
    }
  })();

  const canImport = userRole === "履约专员" || userRole === "城市经理";

  const addForm = () => {
    setForms([...forms, { ...emptyForm }]);
  };

  const removeForm = (index: number) => {
    if (forms.length <= 1) return;
    setForms(forms.filter((_, i) => i !== index));
  };

  const updateForm = (index: number, field: keyof OrderForm, value: string) => {
    const updated = [...forms];
    updated[index] = { ...updated[index], [field]: value };
    setForms(updated);
  };

  const formToOrder = (form: OrderForm): Partial<Order> => ({
    order_no: form.order_no,
    delivery_date: form.delivery_date,
    route_name: form.route_name,
    driver_name: form.driver_name,
    vehicle_no: form.vehicle_no,
    departure_temp: Number(form.departure_temp) || 0,
    arrival_temp: Number(form.arrival_temp) || 0,
    temperature_ok: form.temperature_ok === "true",
    station_name: form.station_name,
    station_leader: form.station_leader,
    sign_status: form.sign_status,
    exception_type: form.exception_type,
    exception_remark: form.exception_remark,
  });

  const handleImport = async () => {
    setImporting(true);
    setError("");
    setResult(null);
    setRetryError(null);

    try {
      const userStr = localStorage.getItem("user") || "{}";
      const user = JSON.parse(userStr);

      let orders: Partial<Order>[];
      if (mode === "manual") {
        orders = forms.map(formToOrder);
      } else {
        try {
          orders = JSON.parse(jsonText);
        } catch {
          setError("JSON格式错误，请检查输入");
          setImporting(false);
          return;
        }
      }

      const res = await batchImport({
        orders,
        operator: user.display_name || user.username || "",
        operator_role: user.role || "",
      });
      setResult(res);
    } catch (err: any) {
      setError(err.message || "导入失败");
    } finally {
      setImporting(false);
    }
  };

  const handleRetry = async (detailId: number) => {
    setRetryingId(detailId);
    setRetryError(null);

    try {
      const userStr = localStorage.getItem("user") || "{}";
      const user = JSON.parse(userStr);

      const res: RetryResponse = await retryDetail(detailId, {
        operator: user.display_name || user.username || "",
        operator_role: user.role || "",
      });

      if (result) {
        const updatedDetails = result.details.map((d: BatchDetail) =>
          d.id === detailId ? res.detail : d
        );
        setResult({
          ...result,
          batch: res.batch,
          details: updatedDetails,
        });
      }
    } catch (err: any) {
      setRetryError(err.message || "重试失败");
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {!canImport ? (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
          <div className="text-4xl mb-4">🔒</div>
          <h3 className="text-lg font-medium text-gray-800 mb-2">无操作权限</h3>
          <p className="text-sm text-gray-500">
            您的角色是「{userRole}」，没有批量导入权限。如有需要，请联系履约专员操作。
          </p>
        </div>
      ) : (
        <>
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center gap-4 mb-6">
            <h2 className="text-lg font-semibold text-gray-800">批量导入</h2>
            <div className="flex border border-gray-300 rounded-md overflow-hidden">
              <button
                onClick={() => setMode("manual")}
                className={`px-4 py-1.5 text-sm ${
                  mode === "manual"
                    ? "bg-blue-600 text-white"
                    : "bg-white text-gray-700 hover:bg-gray-50"
                }`}
              >
                手动录入
              </button>
              <button
                onClick={() => setMode("json")}
                className={`px-4 py-1.5 text-sm ${
                  mode === "json"
                    ? "bg-blue-600 text-white"
                    : "bg-white text-gray-700 hover:bg-gray-50"
                }`}
              >
                JSON粘贴
              </button>
            </div>
          </div>

        {mode === "manual" ? (
          <div className="space-y-4">
            {forms.map((form, idx) => (
              <div key={idx} className="border border-gray-200 rounded-md p-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-medium text-gray-600">第 {idx + 1} 条</span>
                  {forms.length > 1 && (
                    <button
                      onClick={() => removeForm(idx)}
                      className="text-red-500 hover:text-red-700 text-sm"
                    >
                      删除
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">单号 *</label>
                    <input
                      type="text"
                      value={form.order_no}
                      onChange={(e) => updateForm(idx, "order_no", e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">配送日期 *</label>
                    <input
                      type="date"
                      value={form.delivery_date}
                      onChange={(e) => updateForm(idx, "delivery_date", e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">路线</label>
                    <input
                      type="text"
                      value={form.route_name}
                      onChange={(e) => updateForm(idx, "route_name", e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">司机</label>
                    <input
                      type="text"
                      value={form.driver_name}
                      onChange={(e) => updateForm(idx, "driver_name", e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">车牌号</label>
                    <input
                      type="text"
                      value={form.vehicle_no}
                      onChange={(e) => updateForm(idx, "vehicle_no", e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">出发温度</label>
                    <input
                      type="number"
                      step="0.1"
                      value={form.departure_temp}
                      onChange={(e) => updateForm(idx, "departure_temp", e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">到达温度</label>
                    <input
                      type="number"
                      step="0.1"
                      value={form.arrival_temp}
                      onChange={(e) => updateForm(idx, "arrival_temp", e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">温度达标</label>
                    <select
                      value={form.temperature_ok}
                      onChange={(e) => updateForm(idx, "temperature_ok", e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      <option value="true">达标</option>
                      <option value="false">不达标</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">团长站点</label>
                    <input
                      type="text"
                      value={form.station_name}
                      onChange={(e) => updateForm(idx, "station_name", e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">团长</label>
                    <input
                      type="text"
                      value={form.station_leader}
                      onChange={(e) => updateForm(idx, "station_leader", e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">签收状态</label>
                    <select
                      value={form.sign_status}
                      onChange={(e) => updateForm(idx, "sign_status", e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      <option>正常签收</option>
                      <option>异常签收</option>
                      <option>缺材料签收</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">异常类型</label>
                    <select
                      value={form.exception_type}
                      onChange={(e) => updateForm(idx, "exception_type", e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      <option>无</option>
                      <option>缺材料</option>
                      <option>超时</option>
                      <option>退回补正</option>
                      <option>状态冲突</option>
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs text-gray-500 mb-1">异常备注</label>
                    <input
                      type="text"
                      value={form.exception_remark}
                      onChange={(e) => updateForm(idx, "exception_remark", e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>
              </div>
            ))}
            <button
              onClick={addForm}
              className="w-full py-2 border-2 border-dashed border-gray-300 rounded-md text-sm text-gray-500 hover:border-blue-400 hover:text-blue-500 transition-colors"
            >
              + 添加一条
            </button>
          </div>
        ) : (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              粘贴JSON数组
            </label>
            <textarea
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              rows={12}
              placeholder='[{"order_no":"CC20240101009","delivery_date":"2024-01-05","route_name":"路线A","driver_name":"赵师傅","vehicle_no":"京A12345","departure_temp":2.0,"arrival_temp":3.5,"temperature_ok":true,"station_name":"朝阳站","station_leader":"刘团长","sign_status":"正常签收","exception_type":"无","exception_remark":""}]'
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        )}

        <div className="flex items-center gap-4 mt-6">
          <button
            onClick={handleImport}
            disabled={importing}
            className="px-6 py-2.5 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            {importing ? "导入中..." : "开始导入"}
          </button>
          {error && (
            <span className="text-sm text-red-600">{error}</span>
          )}
        </div>
      </div>

      {result && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-800">
              导入结果 - {result.batch.batch_no}
            </h3>
            {retryError && (
              <span className="text-sm text-red-600">{retryError}</span>
            )}
          </div>
          <div className="grid grid-cols-6 gap-4 mb-6">
            <div className="bg-gray-50 rounded-md p-3 text-center">
              <div className="text-2xl font-bold text-gray-800">{result.batch.total_count}</div>
              <div className="text-xs text-gray-500 mt-1">总计</div>
            </div>
            <div className="bg-green-50 rounded-md p-3 text-center">
              <div className="text-2xl font-bold text-green-600">{result.batch.success_count}</div>
              <div className="text-xs text-gray-500 mt-1">成功</div>
            </div>
            <div className="bg-red-50 rounded-md p-3 text-center">
              <div className="text-2xl font-bold text-red-600">{result.batch.fail_count}</div>
              <div className="text-xs text-gray-500 mt-1">失败</div>
            </div>
            <div className="bg-blue-50 rounded-md p-3 text-center">
              <div className="text-2xl font-bold text-blue-600">{result.batch.new_count}</div>
              <div className="text-xs text-gray-500 mt-1">新增</div>
            </div>
            <div className="bg-yellow-50 rounded-md p-3 text-center">
              <div className="text-2xl font-bold text-yellow-600">{result.batch.override_count}</div>
              <div className="text-xs text-gray-500 mt-1">覆盖</div>
            </div>
            <div className="bg-red-50 rounded-md p-3 text-center">
              <div className="text-2xl font-bold text-red-600">{result.batch.conflict_count}</div>
              <div className="text-xs text-gray-500 mt-1">冲突</div>
            </div>
          </div>

          {result.details && result.details.length > 0 && (
            <BatchResultTable
              details={result.details}
              retries={retries}
              onRetry={handleRetry}
              retrying={retryingId !== null}
              retryingId={retryingId}
            />
          )}
        </div>
      )}
      </>
      )}
    </div>
  );
}
