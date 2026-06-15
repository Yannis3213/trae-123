import { useNavigate } from "@remix-run/react";
import { useState } from "react";

interface ImportResult {
  success: boolean;
  order_no?: string;
  elder_name?: string;
  error?: string;
}

interface ImportResponse {
  batch_no: string;
  total_count: int;
  success_count: int;
  failed_count: int;
  results: ImportResult[];
}

export default function ImportPage() {
  const navigate = useNavigate();
  const [file, setFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ImportResponse | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setResult(null);
    }
  };

  const handleImport = async () => {
    if (!file) {
      alert("请选择要导入的 Excel 文件");
      return;
    }

    setImporting(true);
    const token = localStorage.getItem("token");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("http://localhost:8006/api/orders/import", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      if (res.ok) {
        const data = await res.json();
        setResult(data);
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.detail || "导入失败");
      }
    } catch (error) {
      alert("导入失败，请检查网络连接");
    } finally {
      setImporting(false);
    }
  };

  const downloadTemplate = () => {
    const header = [
      "老人姓名",
      "身份证号",
      "房间号",
      "护理等级",
      "早餐",
      "午餐",
      "晚餐",
      "加餐",
      "饮食要求",
      "开始日期",
      "结束日期",
      "是否过敏",
      "过敏源",
      "是否有饮食禁忌",
      "禁忌事项",
      "慢性病",
    ];

    const sampleData = [
      ["张爷爷", "110101194001011234", "101室", "一级护理", "小米粥、鸡蛋", "米饭、红烧肉", "面条、青菜", "牛奶", "低盐", "2025-01-01", "2025-01-31", "否", "", "是", "辛辣", "高血压"],
    ];

    const csvContent = [header.join(","), ...sampleData.map((row) => row.join(","))].join("\n");
    const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "餐食服务单导入模板.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div className="card">
        <div className="card-title">批量导入餐食服务单</div>

        <div style={{ marginBottom: "16px" }}>
          <button className="btn btn-default" onClick={downloadTemplate}>
            📥 下载导入模板
          </button>
          <span style={{ marginLeft: "12px", color: "#6b7280", fontSize: "13px" }}>
            支持 Excel (.xlsx) 格式文件，请先下载模板填写
          </span>
        </div>

        <div
          style={{
            border: "2px dashed #d1d5db",
            borderRadius: "8px",
            padding: "40px",
            textAlign: "center",
            background: "#f9fafb",
            marginBottom: "16px",
          }}
        >
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleFileChange}
            style={{ display: "none" }}
            id="file-upload"
          />
          <label htmlFor="file-upload" style={{ cursor: "pointer" }}>
            <div style={{ fontSize: "48px", marginBottom: "12px" }}>📁</div>
            {file ? (
              <div>
                <p style={{ fontSize: "14px", color: "#374151", marginBottom: "4px" }}>
                  已选择文件：{file.name}
                </p>
                <p style={{ fontSize: "12px", color: "#9ca3af" }}>
                  点击可重新选择
                </p>
              </div>
            ) : (
              <div>
                <p style={{ fontSize: "14px", color: "#6b7280", marginBottom: "4px" }}>
                  点击选择文件或拖拽文件到此处
                </p>
                <p style={{ fontSize: "12px", color: "#9ca3af" }}>
                  支持 .xlsx / .xls / .csv 格式
                </p>
              </div>
            )}
          </label>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px" }}>
          <button
            className="btn btn-primary"
            onClick={handleImport}
            disabled={!file || importing}
          >
            {importing ? "导入中..." : "开始导入"}
          </button>
        </div>
      </div>

      {result && (
        <div className="card">
          <div className="card-title">
            导入结果
            <span style={{ marginLeft: "12px", fontSize: "13px", fontWeight: "normal" }}>
              批次号：{result.batch_no}
            </span>
          </div>

          <div style={{ display: "flex", gap: "24px", marginBottom: "20px" }}>
            <div>
              <span style={{ color: "#6b7280", fontSize: "13px" }}>总数量：</span>
              <span style={{ fontSize: "18px", fontWeight: "600" }}>{result.total_count}</span>
            </div>
            <div>
              <span style={{ color: "#6b7280", fontSize: "13px" }}>成功：</span>
              <span style={{ fontSize: "18px", fontWeight: "600", color: "#10b981" }}>
                {result.success_count}
              </span>
            </div>
            <div>
              <span style={{ color: "#6b7280", fontSize: "13px" }}>失败：</span>
              <span style={{ fontSize: "18px", fontWeight: "600", color: "#ef4444" }}>
                {result.failed_count}
              </span>
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th style={{ width: "80px" }}>状态</th>
                <th>老人姓名</th>
                <th>服务单号</th>
                <th>错误信息</th>
              </tr>
            </thead>
            <tbody>
              {result.results.map((item, idx) => (
                <tr key={idx}>
                  <td>
                    {item.success ? (
                      <span className="badge badge-success">成功</span>
                    ) : (
                      <span className="badge badge-danger">失败</span>
                    )}
                  </td>
                  <td>{item.elder_name || "-"}</td>
                  <td>{item.order_no || "-"}</td>
                  <td style={{ color: "#ef4444" }}>{item.error || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div style={{ marginTop: "16px", textAlign: "right" }}>
            <button
              className="btn btn-primary"
              onClick={() => navigate("/orders")}
            >
              查看服务单列表
            </button>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-title">导入说明</div>
        <ul style={{ color: "#6b7280", lineHeight: "2", paddingLeft: "20px" }}>
          <li>支持 Excel (.xlsx/.xls) 和 CSV 格式文件导入</li>
          <li>导入后的服务单初始状态为「草稿」，需要提交后进入审核流程</li>
          <li>系统会自动检测重复数据（同一身份证号有进行中的服务单）</li>
          <li>导入失败的数据会显示具体错误原因，请根据提示修正后重新导入</li>
          <li>线下台账会记录原始内容、批次、来源、差异和重复回填拦截信息</li>
          <li>只有餐食服务登记员可以进行批量导入操作</li>
        </ul>
      </div>
    </div>
  );
}
