const statusStyles: Record<string, string> = {
  "草稿": "bg-gray-100 text-gray-700",
  "待复核": "bg-amber-100 text-amber-700",
  "已归档": "bg-green-100 text-green-700",
};

const signStatusStyles: Record<string, string> = {
  "正常签收": "bg-green-100 text-green-700",
  "异常签收": "bg-red-100 text-red-700",
  "缺材料签收": "bg-orange-100 text-orange-700",
};

const exceptionTypeStyles: Record<string, string> = {
  "缺材料": "bg-orange-100 text-orange-700",
  "超时": "bg-red-100 text-red-700",
  "退回补正": "bg-blue-100 text-blue-700",
  "状态冲突": "bg-purple-100 text-purple-700",
};

const importTypeStyles: Record<string, string> = {
  "新增": "bg-blue-100 text-blue-700",
  "覆盖": "bg-yellow-100 text-yellow-700",
  "冲突": "bg-red-100 text-red-700",
};

const importStatusStyles: Record<string, string> = {
  "成功": "bg-green-100 text-green-700",
  "失败": "bg-red-100 text-red-700",
};

interface StatusBadgeProps {
  status: string;
  type?: "order" | "sign" | "exception" | "importType" | "importStatus";
}

export default function StatusBadge({ status, type = "order" }: StatusBadgeProps) {
  let style = "bg-gray-100 text-gray-700";

  if (type === "order") {
    style = statusStyles[status] || style;
  } else if (type === "sign") {
    style = signStatusStyles[status] || style;
  } else if (type === "exception") {
    style = exceptionTypeStyles[status] || style;
  } else if (type === "importType") {
    style = importTypeStyles[status] || style;
  } else if (type === "importStatus") {
    style = importStatusStyles[status] || style;
  }

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${style}`}>
      {status}
    </span>
  );
}
