import { json, redirect } from "@remix-run/node";
import { useLoaderData, useOutletContext, useSearchParams, Link } from "@remix-run/react";
import { useState } from "react";
import type { User } from "~/lib/types";

const BACKEND_URL = "http://localhost:18010";

export async function loader({ request }: { request: Request }) {
  return json({});
}

export async function action({ request }: { request: Request }) {
  const formData = await request.formData();
  const userId = formData.get("user_id") as string;
  const data = {
    applicant_name: formData.get("applicant_name") as string,
    nationality: formData.get("nationality") as string,
    passport_no: formData.get("passport_no") as string,
    visa_type: formData.get("visa_type") as string,
    destination_country: formData.get("destination_country") as string,
    travel_date: formData.get("travel_date") as string,
    return_date: formData.get("return_date") as string,
    priority: formData.get("priority") as string || "normal",
    deadline: formData.get("deadline") as string,
    materials: [] as { material_type: string; material_name: string }[],
  };
  const materialTypes = formData.getAll("material_type") as string[];
  const materialNames = formData.getAll("material_name") as string[];
  materialTypes.forEach((type, i) => {
    if (type && materialNames[i]) {
      data.materials.push({ material_type: type, material_name: materialNames[i] });
    }
  });

  const res = await fetch(`${BACKEND_URL}/api/applications?user_id=${userId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json();
    return json({ error: err.detail || "创建失败" }, { status: 400 });
  }
  const app = await res.json();
  return redirect(`/visa/${app.id}?user_id=${userId}`);
}

export default function NewApplication() {
  const { currentUser } = useOutletContext<{ currentUser: User | null }>();
  const [searchParams] = useSearchParams();
  const [materialRows, setMaterialRows] = useState<{ type: string; name: string }[]>([
    { type: "identity", name: "护照原件" },
    { type: "identity", name: "身份证复印件" },
  ]);

  const addMaterialRow = () => {
    setMaterialRows([...materialRows, { type: "", name: "" }]);
  };

  const removeMaterialRow = (index: number) => {
    setMaterialRows(materialRows.filter((_, i) => i !== index));
  };

  const updateMaterialRow = (index: number, field: "type" | "name", value: string) => {
    const updated = [...materialRows];
    updated[index] = { ...updated[index], [field]: value };
    setMaterialRows(updated);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link to={`/visa?user_id=${currentUser?.id || ""}`} className="text-blue-600 hover:text-blue-800 text-sm">
          ← 返回列表
        </Link>
        <h2 className="text-xl font-bold text-gray-900">新建签证申请</h2>
      </div>

      <form method="post" className="space-y-6">
        <input type="hidden" name="user_id" value={currentUser?.id || ""} />

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">申请人信息</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">申请人姓名 *</label>
              <input name="applicant_name" required className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">国籍</label>
              <input name="nationality" defaultValue="中国" className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">护照号</label>
              <input name="passport_no" placeholder="E12345678" className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">签证类型</label>
              <select name="visa_type" className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500">
                <option value="旅游签证">旅游签证</option>
                <option value="商务签证">商务签证</option>
                <option value="留学签证">留学签证</option>
                <option value="工作签证">工作签证</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">目的地国家</label>
              <input name="destination_country" required className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">优先级</label>
              <select name="priority" className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500">
                <option value="low">低</option>
                <option value="normal">普通</option>
                <option value="high">高</option>
                <option value="urgent">紧急</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">出行日期</label>
              <input name="travel_date" type="date" className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">返回日期</label>
              <input name="return_date" type="date" className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">截止时间 *</label>
              <input name="deadline" type="date" required className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-gray-700">签证材料</h3>
            <button type="button" onClick={addMaterialRow} className="text-sm text-blue-600 hover:text-blue-800">
              + 添加材料
            </button>
          </div>
          <div className="space-y-3">
            {materialRows.map((row, index) => (
              <div key={index} className="flex gap-2 items-center">
                <select
                  name="material_type"
                  value={row.type}
                  onChange={(e) => updateMaterialRow(index, "type", e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-md text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="identity">身份证明</option>
                  <option value="financial">财力证明</option>
                  <option value="travel">行程材料</option>
                  <option value="employment">工作/学习</option>
                  <option value="other">其他</option>
                </select>
                <input
                  name="material_name"
                  value={row.name}
                  onChange={(e) => updateMaterialRow(index, "name", e.target.value)}
                  placeholder="材料名称"
                  required
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {materialRows.length > 1 && (
                  <button type="button" onClick={() => removeMaterialRow(index)} className="text-red-500 hover:text-red-700 text-sm px-2">
                    删除
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="flex gap-3">
          <button type="submit" className="btn-primary">创建申请</button>
          <Link to={`/visa?user_id=${currentUser?.id || ""}`} className="btn-secondary">取消</Link>
        </div>
      </form>
    </div>
  );
}
