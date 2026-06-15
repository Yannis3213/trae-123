import { useNavigate, useParams } from "@remix-run/react";
import { useEffect, useState } from "react";

export default function OrderNewPage() {
  const navigate = useNavigate();
  const params = useParams();
  const isEdit = !!params.id;
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    elder_name: "",
    elder_id_card: "",
    room_no: "",
    nursing_level: "",
    breakfast: "",
    lunch: "",
    dinner: "",
    extra_meal: "",
    dietary_requirements: "",
    start_date: new Date().toISOString().split("T")[0],
    end_date: "",
    has_allergy: false,
    allergy_items: "",
    has_diet_taboo: false,
    taboo_items: "",
    chronic_disease: "",
  });

  useEffect(() => {
    if (isEdit && params.id) {
      fetchOrderDetail();
    }
  }, [isEdit, params.id]);

  const fetchOrderDetail = async () => {
    const token = localStorage.getItem("token");
    try {
      const res = await fetch(`http://localhost:8006/api/orders/${params.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setFormData({
          elder_name: data.elder_name,
          elder_id_card: data.elder_id_card,
          room_no: data.room_no,
          nursing_level: data.nursing_level,
          breakfast: data.meal_arrangement?.breakfast || "",
          lunch: data.meal_arrangement?.lunch || "",
          dinner: data.meal_arrangement?.dinner || "",
          extra_meal: data.meal_arrangement?.extra_meal || "",
          dietary_requirements: data.meal_arrangement?.dietary_requirements || "",
          start_date: data.meal_arrangement?.start_date || "",
          end_date: data.meal_arrangement?.end_date || "",
          has_allergy: data.dietary_restriction?.has_allergy || false,
          allergy_items: data.dietary_restriction?.allergy_items || "",
          has_diet_taboo: data.dietary_restriction?.has_diet_taboo || false,
          taboo_items: data.dietary_restriction?.taboo_items || "",
          chronic_disease: data.dietary_restriction?.chronic_disease || "",
        });
      }
    } catch (error) {
      console.error("获取详情失败:", error);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    if (type === "checkbox") {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData({ ...formData, [name]: checked });
    } else {
      setFormData({ ...formData, [name]: value });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const token = localStorage.getItem("token");
    try {
      let res;
      if (isEdit) {
        res = await fetch(`http://localhost:8006/api/orders/${params.id}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(formData),
        });
      } else {
        res = await fetch("http://localhost:8006/api/orders", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(formData),
        });
      }

      if (res.ok) {
        alert(isEdit ? "修改成功" : "创建成功");
        navigate("/orders");
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.detail || "操作失败");
      }
    } catch (error) {
      alert("操作失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ fontSize: "18px" }}>{isEdit ? "编辑服务单" : "新建服务单"}</h2>
          <button className="btn btn-default" onClick={() => navigate(-1)}>
            返回
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="card">
          <div className="card-title">老人基本信息</div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">老人姓名 *</label>
              <input
                type="text"
                name="elder_name"
                className="form-input"
                value={formData.elder_name}
                onChange={handleChange}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">身份证号 *</label>
              <input
                type="text"
                name="elder_id_card"
                className="form-input"
                value={formData.elder_id_card}
                onChange={handleChange}
                required
              />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">房间号 *</label>
              <input
                type="text"
                name="room_no"
                className="form-input"
                value={formData.room_no}
                onChange={handleChange}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">护理等级 *</label>
              <select
                name="nursing_level"
                className="form-select"
                value={formData.nursing_level}
                onChange={handleChange}
                required
              >
                <option value="">请选择</option>
                <option value="特护">特护</option>
                <option value="一级护理">一级护理</option>
                <option value="二级护理">二级护理</option>
                <option value="三级护理">三级护理</option>
              </select>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-title">餐食安排</div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">早餐 *</label>
              <input
                type="text"
                name="breakfast"
                className="form-input"
                value={formData.breakfast}
                onChange={handleChange}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">午餐 *</label>
              <input
                type="text"
                name="lunch"
                className="form-input"
                value={formData.lunch}
                onChange={handleChange}
                required
              />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">晚餐 *</label>
              <input
                type="text"
                name="dinner"
                className="form-input"
                value={formData.dinner}
                onChange={handleChange}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">加餐</label>
              <input
                type="text"
                name="extra_meal"
                className="form-input"
                value={formData.extra_meal}
                onChange={handleChange}
              />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">饮食要求</label>
            <textarea
              name="dietary_requirements"
              className="form-textarea"
              value={formData.dietary_requirements}
              onChange={handleChange}
              rows={2}
            />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">开始日期 *</label>
              <input
                type="date"
                name="start_date"
                className="form-input"
                value={formData.start_date}
                onChange={handleChange}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">结束日期 *</label>
              <input
                type="date"
                name="end_date"
                className="form-input"
                value={formData.end_date}
                onChange={handleChange}
                required
              />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-title">禁忌信息</div>
          <div className="form-row">
            <div className="form-group">
              <div className="check-item">
                <input
                  type="checkbox"
                  name="has_allergy"
                  id="has_allergy"
                  checked={formData.has_allergy}
                  onChange={handleChange}
                />
                <label htmlFor="has_allergy">是否有过敏史</label>
              </div>
              {formData.has_allergy && (
                <input
                  type="text"
                  name="allergy_items"
                  className="form-input"
                  placeholder="请输入过敏源"
                  value={formData.allergy_items}
                  onChange={handleChange}
                />
              )}
            </div>
            <div className="form-group">
              <div className="check-item">
                <input
                  type="checkbox"
                  name="has_diet_taboo"
                  id="has_diet_taboo"
                  checked={formData.has_diet_taboo}
                  onChange={handleChange}
                />
                <label htmlFor="has_diet_taboo">是否有饮食禁忌</label>
              </div>
              {formData.has_diet_taboo && (
                <input
                  type="text"
                  name="taboo_items"
                  className="form-input"
                  placeholder="请输入禁忌事项"
                  value={formData.taboo_items}
                  onChange={handleChange}
                />
              )}
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">慢性病</label>
            <textarea
              name="chronic_disease"
              className="form-textarea"
              value={formData.chronic_disease}
              onChange={handleChange}
              rows={2}
              placeholder="如：高血压、糖尿病等"
            />
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px" }}>
          <button
            type="button"
            className="btn btn-default"
            onClick={() => navigate(-1)}
          >
            取消
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={loading}
          >
            {loading ? "提交中..." : isEdit ? "保存修改" : "创建服务单"}
          </button>
        </div>
      </form>
    </div>
  );
}
