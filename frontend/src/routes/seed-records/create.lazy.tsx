import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import apiClient from "../../api/client";
import { CreateSeedRecordRequest } from "../../api/types";
import { useAuthStore } from "../../store/authStore";
import Layout from "../../components/Layout";
import { createLazyFileRoute } from "@tanstack/react-router";

export const Route = createLazyFileRoute("/seed-records/create")({
  component: CreateSeedRecordPage,
});

function CreateSeedRecordPage() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [formData, setFormData] = useState<CreateSeedRecordRequest>({
    pond_no: "",
    species: "",
    quantity: 0,
    unit: "尾",
    seed_date: new Date().toISOString().split("T")[0],
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const mutation = useMutation({
    mutationFn: async (data: CreateSeedRecordRequest) => {
      const response = await apiClient.post("/seed-records", data);
      return response.data;
    },
    onSuccess: (data) => {
      navigate({ to: `/seed-records/${data.id}` });
    },
    onError: (error: any) => {
      if (error.response?.data?.details) {
        setErrors(error.response.data.details);
      }
    },
  });

  const canCreate = user?.role === "REGISTER";

  if (!canCreate) {
    return (
      <Layout>
        <div className="text-center py-20">
          <div className="text-red-500 text-xl font-semibold mb-4">无权限访问</div>
          <div className="text-gray-500">仅苗种登记员可创建苗种记录</div>
          <button
            onClick={() => navigate({ to: "/seed-records" })}
            className="mt-6 px-6 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
          >
            返回列表
          </button>
        </div>
      </Layout>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};

    if (!formData.pond_no.trim()) {
      newErrors.pond_no = "请输入塘口号";
    }
    if (!formData.species.trim()) {
      newErrors.species = "请输入苗种品种";
    }
    if (!formData.quantity || formData.quantity <= 0) {
      newErrors.quantity = "请输入有效的数量";
    }
    if (!formData.seed_date) {
      newErrors.seed_date = "请选择放苗日期";
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    mutation.mutate(formData);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "number" ? Number(value) || 0 : value,
    }));
    if (errors[name]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[name];
        return newErrors;
      });
    }
  };

  const speciesOptions = [
    "草鱼",
    "鲤鱼",
    "鲫鱼",
    "鲢鱼",
    "鳙鱼",
    "青鱼",
    "鳊鱼",
    "鲈鱼",
    "桂鱼",
    "黑鱼",
    "黄颡鱼",
    "泥鳅",
    "黄鳝",
    "南美白对虾",
    "罗氏沼虾",
    "螃蟹",
    "甲鱼",
    "其他",
  ];

  const unitOptions = ["尾", "公斤", "克", "只", "斤", "箱", "袋"];

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">新增苗种记录</h1>
            <p className="text-gray-500 mt-1">填写苗种入塘基本信息</p>
          </div>
          <button
            onClick={() => navigate({ to: "/seed-records" })}
            className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
          >
            取消
          </button>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  塘口号 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="pond_no"
                  value={formData.pond_no}
                  onChange={handleChange}
                  placeholder="例如：A-01、B-03"
                  className={`w-full px-4 py-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                    errors.pond_no ? "border-red-500" : "border-gray-300"
                  }`}
                />
                {errors.pond_no && (
                  <p className="mt-1 text-sm text-red-500">{errors.pond_no}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  苗种品种 <span className="text-red-500">*</span>
                </label>
                <select
                  name="species"
                  value={formData.species}
                  onChange={handleChange}
                  className={`w-full px-4 py-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                    errors.species ? "border-red-500" : "border-gray-300"
                  }`}
                >
                  <option value="">请选择品种</option>
                  {speciesOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                {errors.species && (
                  <p className="mt-1 text-sm text-red-500">{errors.species}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  数量 <span className="text-red-500">*</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    name="quantity"
                    value={formData.quantity || ""}
                    onChange={handleChange}
                    min="0"
                    step="1"
                    placeholder="请输入数量"
                    className={`flex-1 px-4 py-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                      errors.quantity ? "border-red-500" : "border-gray-300"
                    }`}
                  />
                  <select
                    name="unit"
                    value={formData.unit}
                    onChange={handleChange}
                    className="w-28 px-3 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {unitOptions.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                {errors.quantity && (
                  <p className="mt-1 text-sm text-red-500">{errors.quantity}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  放苗日期 <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  name="seed_date"
                  value={formData.seed_date}
                  onChange={handleChange}
                  className={`w-full px-4 py-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                    errors.seed_date ? "border-red-500" : "border-gray-300"
                  }`}
                />
                {errors.seed_date && (
                  <p className="mt-1 text-sm text-red-500">{errors.seed_date}</p>
                )}
              </div>
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <div className="flex items-start gap-3">
                <div className="text-blue-500 mt-0.5">
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                  </svg>
                </div>
                <div className="text-sm text-blue-800">
                  <p className="font-medium">提示</p>
                  <p className="mt-1">记录创建后状态为「草稿」，您可以：</p>
                  <ul className="list-disc list-inside mt-2 space-y-1">
                    <li>继续编辑基本信息</li>
                    <li>上传苗种入塘、成活观察、批次归档三类证据</li>
                    <li>证据齐全后可提交审核</li>
                  </ul>
                </div>
              </div>
            </div>

            {mutation.isError && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-600">
                创建失败：{(mutation.error as any).response?.data?.message || (mutation.error as any).message}
              </div>
            )}

            <div className="flex justify-end gap-4">
              <button
                type="button"
                onClick={() => navigate({ to: "/seed-records" })}
                className="px-6 py-3 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                disabled={mutation.isPending}
              >
                取消
              </button>
              <button
                type="submit"
                className="px-8 py-3 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                disabled={mutation.isPending}
              >
                {mutation.isPending && (
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                )}
                创建记录
              </button>
            </div>
          </form>
        </div>
      </div>
    </Layout>
  );
}

export default CreateSeedRecordPage;
