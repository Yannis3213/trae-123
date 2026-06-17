import { useState, useEffect } from "preact/hooks";
import { api, type MealConfirmation, type Statistics } from "../utils/api.ts";
import {
  formatDate,
  formatDateOnly,
  getUrgencyClass,
  getUrgencyText,
  getStatusClass,
} from "../utils/store.ts";
import CorrectionModal from "./CorrectionModal.tsx";

interface ConfirmationListProps {
  initialTab: string;
}

export default function ConfirmationList({ initialTab }: ConfirmationListProps) {
  const [tab, setTab] = useState(initialTab);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{
    total: number;
    groups: {
      overdue: { name: string; items: MealConfirmation[] };
      expiring: { name: string; items: MealConfirmation[] };
      normal: { name: string; items: MealConfirmation[] };
    };
    counts: { overdue: number; expiring: number; normal: number };
  } | null>(null);
  const [statistics, setStatistics] = useState<Statistics | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [selectAll, setSelectAll] = useState(false);
  const [error, setError] = useState("");
  const [batchAction, setBatchAction] = useState("");
  const [batchNote, setBatchNote] = useState("");
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [correctionModal, setCorrectionModal] = useState<{
    show: boolean;
    confirmationId: number | null;
    mode: "request" | "submit";
  }>({ show: false, confirmationId: null, mode: "request" });

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const [confirmationsResult, statsResult] = await Promise.all([
        api.getConfirmations(tab),
        api.getStatistics(),
      ]);
      setData(confirmationsResult);
      setStatistics(statsResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    setSelectedIds([]);
    setSelectAll(false);
  }, [tab]);

  const getAllItems = () => {
    if (!data) return [];
    return [
      ...data.groups.overdue.items,
      ...data.groups.expiring.items,
      ...data.groups.normal.items,
    ];
  };

  const handleSelectAll = () => {
    if (selectAll) {
      setSelectedIds([]);
      setSelectAll(false);
    } else {
      const allIds = getAllItems().map((item) => item.id);
      setSelectedIds(allIds);
      setSelectAll(true);
    }
  };

  const handleSelectItem = (id: number) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        const newSelected = prev.filter((i) => i !== id);
        setSelectAll(newSelected.length === getAllItems().length);
        return newSelected;
      } else {
        const newSelected = [...prev, id];
        setSelectAll(newSelected.length === getAllItems().length);
        return newSelected;
      }
    });
  };

  const handleBatchProcess = async () => {
    if (!batchAction) {
      setError("请选择批量操作类型");
      return;
    }

    try {
      const result = await api.batchProcess(selectedIds, batchAction, batchNote);
      setShowBatchModal(false);
      setSelectedIds([]);
      setSelectAll(false);
      setBatchAction("");
      setBatchNote("");

      if (result.batch_no) {
        window.location.href = `/batch-results/${result.batch_no}`;
      } else {
        loadData();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "批量处理失败");
    }
  };

  const handleSingleAction = async (
    id: number,
    action: string,
    note: string = ""
  ) => {
    try {
      if (action === "request_correction") {
        setCorrectionModal({
          show: true,
          confirmationId: id,
          mode: "request",
        });
        return;
      }

      if (action === "submit_correction") {
        setCorrectionModal({
          show: true,
          confirmationId: id,
          mode: "submit",
        });
        return;
      }

      let result;
      switch (action) {
        case "review":
          result = await api.reviewConfirmation(id, note);
          break;
        case "mark_abnormal":
          result = await api.markAbnormal(id, note);
          break;
        case "re_review":
          result = await api.reReview(id, note);
          break;
        case "archive":
          result = await api.archiveConfirmation(id, note);
          break;
        default:
          return;
      }

      if (result) {
        loadData();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "操作失败");
    }
  };

  const handleCorrectionComplete = () => {
    setCorrectionModal({ show: false, confirmationId: null, mode: "request" });
    loadData();
  };

  const getActionButtonClass = (action: string) => {
    switch (action) {
      case "review":
      case "re_review":
        return "bg-green-600 hover:bg-green-700 text-white";
      case "request_correction":
        return "bg-orange-600 hover:bg-orange-700 text-white";
      case "submit_correction":
        return "bg-purple-600 hover:bg-purple-700 text-white";
      case "mark_abnormal":
        return "bg-red-600 hover:bg-red-700 text-white";
      case "archive":
        return "bg-blue-600 hover:bg-blue-700 text-white";
      default:
        return "bg-gray-600 hover:bg-gray-700 text-white";
    }
  };

  const getActionLabel = (action: string) => {
    switch (action) {
      case "review":
        return "办理";
      case "request_correction":
        return "发起补正";
      case "submit_correction":
        return "提交补正";
      case "mark_abnormal":
        return "标记异常";
      case "re_review":
        return "复查";
      case "archive":
        return "归档";
      default:
        return action;
    }
  };

  const renderConfirmationCard = (item: MealConfirmation) => (
    <div
      key={item.id}
      class="bg-white rounded-lg border border-gray-200 p-4 hover:shadow-md transition"
    >
      <div class="flex items-start gap-4">
        <input
          type="checkbox"
          checked={selectedIds.includes(item.id)}
          onChange={() => handleSelectItem(item.id)}
          class="mt-1 w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
        />

        <div class="flex-1 min-w-0">
          <div class="flex items-start justify-between gap-2 mb-2">
            <div>
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-semibold text-gray-900">{item.child_name}</span>
                <span class="text-xs text-gray-500">{item.child_class}</span>
                <span class={`px-2 py-0.5 rounded text-xs font-medium ${getStatusClass(item.status)}`}>
                  {item.status_name}
                </span>
                <span
                  class={`px-2 py-0.5 rounded-full text-xs font-medium border ${getUrgencyClass(item.urgency)}`}
                >
                  {getUrgencyText(item.urgency)}
                </span>
              </div>
              <div class="text-xs text-gray-500 mt-1">
                单号：{item.confirmation_no} | 月份：{item.month} | 版本：v{item.version}
              </div>
            </div>
          </div>

          <div class="flex items-center gap-3 text-xs text-gray-500 mb-3 flex-wrap">
            <span class={`inline-flex items-center gap-1 ${item.has_meal_plan ? "text-green-600" : "text-gray-400"}`}>
              {item.has_meal_plan ? "✓" : "○"} 餐食计划
            </span>
            <span class={`inline-flex items-center gap-1 ${item.has_allergy_check ? "text-green-600" : "text-gray-400"}`}>
              {item.has_allergy_check ? "✓" : "○"} 过敏校验
            </span>
            <span class={`inline-flex items-center gap-1 ${item.has_parent_feedback ? "text-green-600" : "text-gray-400"}`}>
              {item.has_parent_feedback ? "✓" : "○"} 家长反馈
            </span>
          </div>

          <div class="flex items-center justify-between">
            <div class="text-xs text-gray-400">
              截止：{formatDateOnly(item.deadline)} | 创建：{formatDate(item.created_at)}
            </div>
            <div class="flex items-center gap-2">
              <a
                href={`/confirmations/${item.id}`}
                class="px-3 py-1 text-sm text-blue-600 hover:bg-blue-50 rounded transition"
              >
                查看详情
              </a>
              {item.allowed_actions.map((action) => (
                <button
                  key={action}
                  onClick={() => handleSingleAction(item.id, action)}
                  class={`px-3 py-1 text-sm rounded transition ${getActionButtonClass(action)}`}
                >
                  {getActionLabel(action)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const renderGroup = (
    group: { name: string; items: MealConfirmation[] },
    groupKey: string
  ) => {
    if (group.items.length === 0) return null;

    const getGroupHeaderClass = () => {
      switch (groupKey) {
        case "overdue":
          return "bg-red-50 border-red-200 text-red-800";
        case "expiring":
          return "bg-yellow-50 border-yellow-200 text-yellow-800";
        default:
          return "bg-green-50 border-green-200 text-green-800";
      }
    };

    return (
      <div key={groupKey} class="mb-6">
        <div
          class={`px-4 py-2 rounded-t-lg border border-b-0 font-medium ${getGroupHeaderClass()}`}
        >
          {group.name} ({group.items.length})
        </div>
        <div class="border border-t-0 rounded-b-lg divide-y divide-gray-100">
          {group.items.map((item) => renderConfirmationCard(item))}
        </div>
      </div>
    );
  };

  const tabs = [
    { id: "pending", name: "待确认", icon: "⏳" },
    { id: "abnormal", name: "异常", icon: "⚠️" },
    { id: "reviewed", name: "已复查", icon: "✅" },
  ];

  return (
    <div>
      <div class="mb-6">
        <h1 class="text-2xl font-bold text-gray-800 mb-2">膳食确认单列表</h1>
        <p class="text-gray-500 text-sm">
          页面刷新后，列表、详情、统计和操作记录将自动对齐，临期/逾期分组不会丢失
        </p>
      </div>

      {error && (
        <div class="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
          {error}
        </div>
      )}

      {statistics && (
        <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <div class="bg-white rounded-lg p-4 border border-gray-200">
            <div class="text-2xl font-bold text-gray-800">{statistics.total}</div>
            <div class="text-sm text-gray-500">本月总计</div>
          </div>
          <div class="bg-white rounded-lg p-4 border border-gray-200">
            <div class="text-2xl font-bold text-red-600">{statistics.urgency_counts.overdue}</div>
            <div class="text-sm text-gray-500">已逾期</div>
          </div>
          <div class="bg-white rounded-lg p-4 border border-gray-200">
            <div class="text-2xl font-bold text-yellow-600">{statistics.urgency_counts.expiring}</div>
            <div class="text-sm text-gray-500">临期</div>
          </div>
          <div class="bg-white rounded-lg p-4 border border-gray-200">
            <div class="text-2xl font-bold text-green-600">{statistics.completion_rate}%</div>
            <div class="text-sm text-gray-500">完成率</div>
          </div>
        </div>
      )}

      <div class="bg-white rounded-lg border border-gray-200 mb-4">
        <div class="flex border-b border-gray-200">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              class={`flex-1 px-4 py-3 text-sm font-medium transition ${
                tab === t.id
                  ? "text-blue-600 border-b-2 border-blue-600 bg-blue-50"
                  : "text-gray-500 hover:text-gray-700 hover:bg-gray-50"
              }`}
            >
              <span class="mr-1">{t.icon}</span>
              {t.name}
              {data && tab === t.id && (
                <span class="ml-2 px-2 py-0.5 bg-gray-200 rounded-full text-xs">
                  {data.total}
                </span>
              )}
            </button>
          ))}
        </div>

        <div class="p-4 border-b border-gray-200 flex items-center justify-between flex-wrap gap-2">
          <div class="flex items-center gap-4">
            <label class="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={selectAll}
                onChange={handleSelectAll}
                class="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
              />
              <span class="text-sm text-gray-600">全选</span>
            </label>
            <span class="text-sm text-gray-500">
              已选择 {selectedIds.length} 项
            </span>
            {data && (
              <span class="text-xs text-gray-400">
                逾期：{data.counts.overdue} | 临期：{data.counts.expiring} | 正常：{data.counts.normal}
              </span>
            )}
          </div>

          <div class="flex items-center gap-2">
            <button
              onClick={loadData}
              class="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 rounded transition"
            >
              🔄 刷新
            </button>
            {selectedIds.length > 0 && (
              <button
                onClick={() => setShowBatchModal(true)}
                class="px-3 py-1.5 text-sm bg-blue-600 hover:bg-blue-700 text-white rounded transition"
              >
                批量处理
              </button>
            )}
          </div>
        </div>

        <div class="p-4">
          {loading ? (
            <div class="text-center py-12">
              <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
              <p class="text-gray-500">加载中...</p>
            </div>
          ) : data && (data.groups.overdue.items.length > 0 || data.groups.expiring.items.length > 0 || data.groups.normal.items.length > 0) ? (
            <>
              {renderGroup(data.groups.overdue, "overdue")}
              {renderGroup(data.groups.expiring, "expiring")}
              {renderGroup(data.groups.normal, "normal")}
            </>
          ) : (
            <div class="text-center py-12">
              <div class="text-4xl mb-4">📭</div>
              <p class="text-gray-500">暂无{tabs.find((t) => t.id === tab)?.name}的膳食确认单</p>
            </div>
          )}
        </div>
      </div>

      {showBatchModal && (
        <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div class="bg-white rounded-xl shadow-xl max-w-md w-full p-6">
            <h3 class="text-lg font-bold text-gray-800 mb-4">批量处理</h3>
            <p class="text-sm text-gray-600 mb-4">
              已选择 <span class="font-semibold text-blue-600">{selectedIds.length}</span> 项进行批量处理
            </p>

            <div class="space-y-4">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">操作类型</label>
                <select
                  value={batchAction}
                  onChange={(e) => setBatchAction((e.target as HTMLSelectElement).value)}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                >
                  <option value="">请选择操作</option>
                  <option value="review">批量办理</option>
                  <option value="archive">批量归档</option>
                  <option value="request_correction">批量发起补正</option>
                </select>
              </div>

              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">备注（可选）</label>
                <textarea
                  value={batchNote}
                  onChange={(e) => setBatchNote((e.target as HTMLTextAreaElement).value)}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  rows={3}
                  placeholder="请输入处理备注..."
                />
              </div>

              <div class="p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                <p class="text-xs text-yellow-700">
                  ⚠️ 批量处理不会一错全吞，成功项继续走流程，失败项将按缺证据、越权、旧版本、状态冲突分类显示结果。
                </p>
              </div>
            </div>

            <div class="flex gap-3 mt-6">
              <button
                onClick={() => {
                  setShowBatchModal(false);
                  setBatchAction("");
                  setBatchNote("");
                }}
                class="flex-1 px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition"
              >
                取消
              </button>
              <button
                onClick={handleBatchProcess}
                class="flex-1 px-4 py-2 text-sm bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition"
              >
                确认处理
              </button>
            </div>
          </div>
        </div>
      )}

      {correctionModal.show && correctionModal.confirmationId && (
        <CorrectionModal
          confirmationId={correctionModal.confirmationId}
          mode={correctionModal.mode}
          onClose={() => setCorrectionModal({ show: false, confirmationId: null, mode: "request" })}
          onSuccess={handleCorrectionComplete}
        />
      )}
    </div>
  );
}
