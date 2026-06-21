import { useState, useEffect } from "preact/hooks";
import { api, getStatusColor } from "../utils/api.ts";
import Layout from "./Layout.tsx";

interface AbnormalRecord {
  id: number;
  abnormal_no: string;
  abnormal_type: string;
  abnormal_reason: string;
  evidence: string | null;
  status: string;
  consultation_id: number;
  consultation_no: string;
  prescription_id: number | null;
  prescription_no: string | null;
  transfer_id: number | null;
  transfer_no: string | null;
  patient_name: string;
  created_by_name: string;
  created_at: string;
  handled_at: string | null;
  handled_by_name: string | null;
}

export default function AuditLedger() {
  const [records, setRecords] = useState<AbnormalRecord[]>([]);
  const [filters, setFilters] = useState({
    status: "",
    abnormal_type: "",
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadRecords();
  }, [filters]);

  const loadRecords = async () => {
    setLoading(true);
    try {
      const params = {
        status: filters.status || undefined,
        abnormal_type: filters.abnormal_type || undefined,
      };

      const resp = await api.getAbnormalLedger(params);
      if (resp.success && resp.data) {
        setRecords(resp.data as AbnormalRecord[]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Layout activeTab="audit">
        <div class="flex items-center justify-center h-64">
          <div class="text-gray-500">加载中...</div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout activeTab="audit">
      <div class="mb-6">
        <h1 class="text-2xl font-bold text-gray-800 mb-2">异常台账</h1>
        <p class="text-gray-500">从问诊档案切入，追溯所有异常记录的处理轨迹</p>
      </div>

      <div class="bg-white rounded-xl shadow-sm border border-gray-100 mb-6">
        <div class="p-4 border-b border-gray-100">
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">状态</label>
              <select
                value={filters.status}
                onChange={(e) =>
                  setFilters({ ...filters, status: (e.target as HTMLSelectElement).value })
                }
                class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              >
                <option value="">全部</option>
                <option value="待接单">待接单</option>
                <option value="已接单">已接单</option>
                <option value="验收通过">验收通过</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">异常类型</label>
              <select
                value={filters.abnormal_type}
                onChange={(e) =>
                  setFilters({ ...filters, abnormal_type: (e.target as HTMLSelectElement).value })
                }
                class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              >
                <option value="">全部</option>
                <option value="材料缺失">材料缺失</option>
                <option value="剂量异常">剂量异常</option>
                <option value="记录不完整">记录不完整</option>
                <option value="历史补录">历史补录</option>
              </select>
            </div>
            <div class="flex items-end">
              <button
                onClick={loadRecords}
                class="w-full px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition"
              >
                查询
              </button>
            </div>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full">
            <thead class="bg-gray-50">
              <tr>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">异常编号</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">患者</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">异常类型</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">异常原因</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">关联业务</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">状态</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">登记人</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">登记时间</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              {records.length === 0 ? (
                <tr>
                  <td colspan="9" class="px-6 py-12 text-center text-gray-500">
                    暂无异常记录
                  </td>
                </tr>
              ) : (
                records.map((item) => (
                  <tr key={item.id} class="hover:bg-gray-50">
                    <td class="px-4 py-4 text-gray-800 font-medium">{item.abnormal_no}</td>
                    <td class="px-4 py-4 text-gray-700">{item.patient_name}</td>
                    <td class="px-4 py-4">
                      <span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800">
                        {item.abnormal_type}
                      </span>
                    </td>
                    <td class="px-4 py-4 text-gray-700 max-w-[200px] truncate">{item.abnormal_reason}</td>
                    <td class="px-4 py-4 text-sm">
                      <div class="space-y-1">
                        {item.consultation_no && (
                          <div>
                            <a href={`/consultations/${item.consultation_id}`} class="text-blue-600 hover:text-blue-800">
                              问诊：{item.consultation_no}
                            </a>
                          </div>
                        )}
                        {item.prescription_no && (
                          <div>
                            <a href={`/prescriptions/${item.prescription_id}`} class="text-blue-600 hover:text-blue-800">
                              处方：{item.prescription_no}
                            </a>
                          </div>
                        )}
                        {item.transfer_no && (
                          <div>
                            <a href={`/transfers/${item.transfer_id}`} class="text-blue-600 hover:text-blue-800">
                              流转：{item.transfer_no}
                            </a>
                          </div>
                        )}
                      </div>
                    </td>
                    <td class="px-4 py-4">
                      <span class={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium ${getStatusColor(item.status)}`}>
                        {item.status}
                      </span>
                    </td>
                    <td class="px-4 py-4 text-gray-700 text-sm">{item.created_by_name}</td>
                    <td class="px-4 py-4 text-gray-500 text-sm">{item.created_at}</td>
                    <td class="px-4 py-4">
                      {item.transfer_id && (
                        <a
                          href={`/transfers/${item.transfer_id}`}
                          class="text-blue-600 hover:text-blue-800 text-sm"
                        >
                          追溯处理
                        </a>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Layout>
  );
}
