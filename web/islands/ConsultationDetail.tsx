import { useState, useEffect } from "preact/hooks";
import { api, getStatusColor } from "../utils/api.ts";
import Layout from "./Layout.tsx";

interface Consultation {
  id: number;
  consultation_no: string;
  patient_name: string;
  patient_gender: string;
  patient_age: number;
  patient_phone: string;
  visit_date: string;
  department: string;
  doctor_name: string;
  diagnosis: string;
  symptoms: string;
  tongue: string;
  pulse: string;
  has_abnormal: number;
  abnormal_reason: string | null;
  created_at: string;
  updated_at: string;
}

interface Transfer {
  id: number;
  transfer_no: string;
  status: string;
  abnormal_type: string | null;
  is_overdue: number;
  is_returned: number;
  created_at: string;
}

interface AbnormalRecord {
  id: number;
  abnormal_type: string;
  abnormal_reason: string;
  evidence: string | null;
  status: string;
  created_at: string;
}

export default function ConsultationDetail({ id }: { id: number }) {
  const [consultation, setConsultation] = useState<Consultation | null>(null);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [abnormals, setAbnormals] = useState<AbnormalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("basic");

  useEffect(() => {
    loadData();
  }, [id]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [cResp, tResp, aResp] = await Promise.all([
        api.getConsultation(id),
        api.getConsultationTransfers(id),
        api.getConsultationAbnormal(id),
      ]);

      if (cResp.success && cResp.data) {
        setConsultation(cResp.data as Consultation);
      }
      if (tResp.success && tResp.data) {
        setTransfers(tResp.data as Transfer[]);
      }
      if (aResp.success && aResp.data) {
        setAbnormals(aResp.data as AbnormalRecord[]);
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

  if (!consultation) {
    return (
      <Layout activeTab="consultations">
        <div class="flex items-center justify-center h-64">
          <div class="text-gray-500">问诊档案不存在</div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout activeTab="consultations">
      <div class="mb-6">
        <div class="flex items-center gap-4 mb-2">
          <a href="/consultations" class="text-gray-500 hover:text-gray-700">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
          </a>
          <h1 class="text-2xl font-bold text-gray-800">问诊档案详情</h1>
          {consultation.has_abnormal && (
            <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
              异常
            </span>
          )}
        </div>
        <p class="text-gray-500 ml-9">问诊单号：{consultation.consultation_no}</p>
      </div>

      <div class="bg-white rounded-xl shadow-sm border border-gray-100 mb-6">
        <div class="border-b border-gray-100">
          <nav class="flex space-x-8 px-6">
            <button
              onClick={() => setActiveTab("basic")}
              class={`py-4 px-1 border-b-2 text-sm font-medium transition ${
                activeTab === "basic"
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              基本信息
            </button>
            <button
              onClick={() => setActiveTab("transfers")}
              class={`py-4 px-1 border-b-2 text-sm font-medium transition ${
                activeTab === "transfers"
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              处方流转单 ({transfers.length})
            </button>
            <button
              onClick={() => setActiveTab("abnormal")}
              class={`py-4 px-1 border-b-2 text-sm font-medium transition ${
                activeTab === "abnormal"
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              异常记录 ({abnormals.length})
            </button>
          </nav>
        </div>

        <div class="p-6">
          {activeTab === "basic" && (
            <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div class="space-y-4">
                <h3 class="text-lg font-medium text-gray-800 border-b pb-2">患者信息</h3>
                <div class="grid grid-cols-2 gap-4">
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">姓名</label>
                    <p class="text-gray-800 font-medium">{consultation.patient_name}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">性别</label>
                    <p class="text-gray-800">{consultation.patient_gender}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">年龄</label>
                    <p class="text-gray-800">{consultation.patient_age}岁</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">联系电话</label>
                    <p class="text-gray-800">{consultation.patient_phone}</p>
                  </div>
                </div>
              </div>

              <div class="space-y-4">
                <h3 class="text-lg font-medium text-gray-800 border-b pb-2">就诊信息</h3>
                <div class="grid grid-cols-2 gap-4">
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">就诊日期</label>
                    <p class="text-gray-800">{consultation.visit_date}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">科室</label>
                    <p class="text-gray-800">{consultation.department}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">主治医生</label>
                    <p class="text-gray-800">{consultation.doctor_name}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">诊断</label>
                    <p class="text-gray-800">{consultation.diagnosis}</p>
                  </div>
                </div>
              </div>

              <div class="space-y-4 md:col-span-2">
                <h3 class="text-lg font-medium text-gray-800 border-b pb-2">四诊信息</h3>
                <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">主诉症状</label>
                    <p class="text-gray-800">{consultation.symptoms}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">舌象</label>
                    <p class="text-gray-800">{consultation.tongue}</p>
                  </div>
                  <div>
                    <label class="block text-sm text-gray-500 mb-1">脉象</label>
                    <p class="text-gray-800">{consultation.pulse}</p>
                  </div>
                </div>
              </div>

              {consultation.has_abnormal && (
                <div class="space-y-4 md:col-span-2">
                  <h3 class="text-lg font-medium text-gray-800 border-b pb-2">异常信息</h3>
                  <div class="p-4 bg-red-50 border border-red-200 rounded-lg">
                    <p class="text-red-700">{consultation.abnormal_reason}</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === "transfers" && (
            <div>
              {transfers.length === 0 ? (
                <div class="text-center py-12 text-gray-500">暂无关联的处方流转单</div>
              ) : (
                <div class="overflow-x-auto">
                  <table class="w-full">
                    <thead class="bg-gray-50">
                      <tr>
                        <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">流转单号</th>
                        <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
                        <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">异常类型</th>
                        <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">标记</th>
                        <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">创建时间</th>
                        <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-gray-100">
                      {transfers.map((t) => (
                        <tr key={t.id} class="hover:bg-gray-50">
                          <td class="px-4 py-4">
                            <a href={`/transfers/${t.id}`} class="text-blue-600 hover:text-blue-800 font-medium">
                              {t.transfer_no}
                            </a>
                          </td>
                          <td class="px-4 py-4">
                            <span class={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium ${getStatusColor(t.status)}`}>
                              {t.status}
                            </span>
                          </td>
                          <td class="px-4 py-4 text-gray-700">{t.abnormal_type || "-"}</td>
                          <td class="px-4 py-4">
                            <div class="flex flex-wrap gap-1">
                              {t.is_overdue && (
                                <span class="text-xs bg-red-100 text-red-800 px-2 py-0.5 rounded">逾期</span>
                              )}
                              {t.is_returned && (
                                <span class="text-xs bg-orange-100 text-orange-800 px-2 py-0.5 rounded">退回</span>
                              )}
                            </div>
                          </td>
                          <td class="px-4 py-4 text-gray-500 text-sm">{t.created_at}</td>
                          <td class="px-4 py-4">
                            <a href={`/transfers/${t.id}`} class="text-blue-600 hover:text-blue-800 text-sm">
                              查看
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === "abnormal" && (
            <div>
              {abnormals.length === 0 ? (
                <div class="text-center py-12 text-gray-500">暂无异常记录</div>
              ) : (
                <div class="space-y-4">
                  {abnormals.map((a) => (
                    <div key={a.id} class="p-4 border border-gray-200 rounded-lg">
                      <div class="flex items-start justify-between mb-2">
                        <div class="flex items-center gap-3">
                          <span class="text-xs bg-yellow-100 text-yellow-800 px-2 py-0.5 rounded">
                            {a.abnormal_type}
                          </span>
                          <span class={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium ${getStatusColor(a.status)}`}>
                            {a.status}
                          </span>
                        </div>
                        <span class="text-xs text-gray-500">{a.created_at}</span>
                      </div>
                      <p class="text-gray-700 text-sm mb-2">{a.abnormal_reason}</p>
                      {a.evidence && (
                        <p class="text-gray-500 text-sm">证据：{a.evidence}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
