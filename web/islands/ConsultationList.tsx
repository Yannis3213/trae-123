import { useState, useEffect } from "preact/hooks";
import { api } from "../utils/api.ts";
import Layout from "./Layout.tsx";

interface Consultation {
  id: number;
  consultation_no: string;
  patient_name: string;
  patient_gender: string;
  patient_age: number;
  visit_date: string;
  department: string;
  doctor_name: string;
  diagnosis: string;
  symptoms: string;
  has_abnormal: number;
  abnormal_reason: string | null;
  created_at: string;
  updated_at: string;
  prescription_count: number;
  transfer_count: number;
}

export default function ConsultationList() {
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [filters, setFilters] = useState({
    keyword: "",
    has_abnormal: "",
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadConsultations();
  }, [filters]);

  const loadConsultations = async () => {
    setLoading(true);
    try {
      const params = {
        keyword: filters.keyword || undefined,
        has_abnormal: filters.has_abnormal ? filters.has_abnormal === "true" : undefined,
      };

      const resp = await api.getConsultations(params);
      if (resp.success && resp.data) {
        setConsultations(resp.data as Consultation[]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Layout activeTab="consultations">
        <div class="flex items-center justify-center h-64">
          <div class="text-gray-500">加载中...</div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout activeTab="consultations">
      <div class="mb-6">
        <h1 class="text-2xl font-bold text-gray-800 mb-2">问诊档案</h1>
        <p class="text-gray-500">管理患者问诊记录，追溯异常来源</p>
      </div>

      <div class="bg-white rounded-xl shadow-sm border border-gray-100 mb-6">
        <div class="p-4 border-b border-gray-100">
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">关键词</label>
              <input
                type="text"
                value={filters.keyword}
                onChange={(e) =>
                  setFilters({ ...filters, keyword: (e.target as HTMLInputElement).value })
                }
                placeholder="患者姓名、问诊单号、诊断"
                class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">异常标记</label>
              <select
                value={filters.has_abnormal}
                onChange={(e) =>
                  setFilters({ ...filters, has_abnormal: (e.target as HTMLSelectElement).value })
                }
                class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              >
                <option value="">全部</option>
                <option value="true">有异常</option>
                <option value="false">无异常</option>
              </select>
            </div>
            <div class="flex items-end">
              <button
                onClick={loadConsultations}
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
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">问诊单号</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">患者</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">就诊日期</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">科室</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">医生</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">诊断</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">处方数</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">流转单数</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">标记</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              {consultations.length === 0 ? (
                <tr>
                  <td colspan="10" class="px-6 py-12 text-center text-gray-500">
                    暂无问诊档案
                  </td>
                </tr>
              ) : (
                consultations.map((item) => (
                  <tr key={item.id} class="hover:bg-gray-50">
                    <td class="px-4 py-4">
                      <a href={`/consultations/${item.id}`} class="text-blue-600 hover:text-blue-800 font-medium">
                        {item.consultation_no}
                      </a>
                    </td>
                    <td class="px-4 py-4 text-gray-700">
                      {item.patient_name} ({item.patient_gender}, {item.patient_age}岁)
                    </td>
                    <td class="px-4 py-4 text-gray-700">{item.visit_date}</td>
                    <td class="px-4 py-4 text-gray-700">{item.department}</td>
                    <td class="px-4 py-4 text-gray-700">{item.doctor_name}</td>
                    <td class="px-4 py-4 text-gray-700 max-w-[150px] truncate">{item.diagnosis}</td>
                    <td class="px-4 py-4 text-gray-700">{item.prescription_count}</td>
                    <td class="px-4 py-4 text-gray-700">{item.transfer_count}</td>
                    <td class="px-4 py-4">
                      {item.has_abnormal ? (
                        <span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-800">
                          异常
                        </span>
                      ) : (
                        <span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
                          正常
                        </span>
                      )}
                    </td>
                    <td class="px-4 py-4">
                      <a
                        href={`/consultations/${item.id}`}
                        class="text-blue-600 hover:text-blue-800 text-sm"
                      >
                        查看详情
                      </a>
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
