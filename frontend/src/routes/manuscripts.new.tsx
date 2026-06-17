import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, useEffect, useMemo } from "react";
import { api, getUser } from "../lib/api";
import dayjs from "dayjs";

export const Route = createFileRoute("/manuscripts/new")({
  component: NewManuscriptPage,
});

function NewManuscriptPage() {
  const navigate = useNavigate();
  const user = getUser();
  const [form, setForm] = useState({
    title: "",
    author: "",
    category: "社会新闻",
    word_count: 3000,
    deadline: "",
    exception_reason: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const isOverdue = useMemo(() => {
    if (!form.deadline) return false;
    const deadlineEndOfDay = dayjs(form.deadline).endOf("day");
    return dayjs().isAfter(deadlineEndOfDay);
  }, [form.deadline]);

  useEffect(() => {
    if (user?.role !== "registrar") {
      navigate({ to: "/manuscripts" });
    }
  }, []);

  const categories = [
    "社会新闻",
    "财经新闻",
    "文化新闻",
    "时政新闻",
    "三农新闻",
    "科技新闻",
    "体育新闻",
    "国际新闻",
    "民生新闻",
    "深度调查",
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!form.title.trim() || !form.author.trim()) {
      setError("标题和作者不能为空");
      return;
    }
    if (form.word_count < 0) {
      setError("字数不能为负数");
      return;
    }
    if (isOverdue && !form.exception_reason.trim()) {
      setError("截止日期已过，逾期稿件登记必须填写逾期异常原因说明");
      return;
    }
    setLoading(true);
    try {
      const res = await api.createManuscript({
        ...form,
        word_count: Number(form.word_count),
      });
      if (res.code === 0) {
        navigate({
          to: "/manuscripts/$id",
          params: { id: String(res.data?.id) },
        });
      } else {
        setError(res.message || "登记失败");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-6">
        <button
          onClick={() => navigate({ to: "/manuscripts" })}
          className="text-sm text-gray-500 hover:text-gray-700"
        >
          ← 返回稿件列表
        </button>
      </div>
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="px-6 py-5 border-b border-gray-100 bg-gradient-to-r from-purple-50 to-blue-50">
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <span className="text-2xl">📝</span>
            稿件审核单 · 登记录入
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            采编助理录入稿件基础信息，登记完成后稿件进入「待审核」状态
          </p>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              稿件标题 <span className="text-rose-500">*</span>
            </label>
            <input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500"
              placeholder="请输入稿件标题"
              required
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                作者 <span className="text-rose-500">*</span>
              </label>
              <input
                value={form.author}
                onChange={(e) => setForm({ ...form, author: e.target.value })}
                className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500"
                placeholder="请输入作者姓名"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                稿件分类
              </label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                字数
              </label>
              <input
                type="number"
                min={0}
                value={form.word_count}
                onChange={(e) =>
                  setForm({ ...form, word_count: Number(e.target.value) })
                }
                className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                截止日期（可选）
              </label>
              <input
                type="date"
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                className={`w-full px-4 py-2.5 rounded-lg border focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                  isOverdue
                    ? "border-rose-400 bg-rose-50"
                    : "border-gray-300"
                }`}
              />
            </div>
          </div>

          {isOverdue && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 text-sm px-4 py-3 rounded-lg space-y-2">
              <div className="flex items-center gap-2 font-medium">
                <span>⚠️</span>
                <span>截止日期已过，登记即视为逾期稿件</span>
              </div>
              <p className="text-rose-700 text-xs">
                <strong className="text-rose-800">必须填写逾期原因说明</strong>，
                月底集中处理时逾期稿件不能整批放行，需单独审批并说明原因。
              </p>
            </div>
          )}

          {isOverdue && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                逾期原因说明 <span className="text-rose-500">*</span>
              </label>
              <textarea
                value={form.exception_reason}
                onChange={(e) =>
                  setForm({ ...form, exception_reason: e.target.value })
                }
                rows={3}
                required
                className="w-full px-4 py-2.5 rounded-lg border border-rose-300 bg-rose-50/40 focus:outline-none focus:ring-2 focus:ring-rose-500"
                placeholder="请详细说明稿件逾期的原因（必填），如：采访对象临时无法配合、补充重大主题材料等"
              />
            </div>
          )}

          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 text-sm px-4 py-2.5 rounded-lg">
              {error}
            </div>
          )}

          <div className="flex items-center gap-3 pt-4 border-t border-gray-100">
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2.5 bg-primary-600 hover:bg-primary-700 text-white font-medium rounded-lg shadow-sm disabled:opacity-60"
            >
              {loading ? "登记中..." : "✅ 提交登记"}
            </button>
            <button
              type="button"
              onClick={() => navigate({ to: "/manuscripts" })}
              className="px-6 py-2.5 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
            >
              取消
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
