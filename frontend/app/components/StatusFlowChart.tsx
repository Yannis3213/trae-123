import { Status } from "~/utils/constants";
import { getStatusName, getStatusColor } from "~/utils/helpers";
import type { ProcessingRecord } from "~/utils/types";

interface StatusFlowChartProps {
  currentStatus: string;
  records?: ProcessingRecord[];
}

interface FlowNode {
  status: string;
  label: string;
  icon: string;
  x: number;
  y: number;
  isMain: boolean;
}

interface FlowEdge {
  from: string;
  to: string;
  isMain: boolean;
}

const FLOW_NODES: FlowNode[] = [
  { status: Status.DRAFT, label: "草稿", icon: "📝", x: 0, y: 50, isMain: true },
  { status: Status.PENDING_REVIEW, label: "待审核", icon: "⏳", x: 16.66, y: 50, isMain: true },
  { status: Status.UNDER_REVIEW, label: "审核中", icon: "🔍", x: 33.32, y: 50, isMain: true },
  { status: Status.PENDING_FINAL_REVIEW, label: "待复核", icon: "📋", x: 49.98, y: 50, isMain: true },
  { status: Status.APPROVED, label: "审核通过", icon: "✅", x: 66.64, y: 50, isMain: true },
  { status: Status.RECEPTION_CONFIRMED, label: "接待确认", icon: "🤝", x: 83.3, y: 50, isMain: true },
  { status: Status.DEPARTURE_ARCHIVED, label: "离场归档", icon: "📦", x: 100, y: 50, isMain: true },
  { status: Status.RETURNED_FOR_CORRECTION, label: "退回补正", icon: "↩️", x: 16.66, y: 15, isMain: false },
  { status: Status.REJECTED, label: "已拒绝", icon: "❌", x: 49.98, y: 15, isMain: false },
  { status: Status.CANCELLED, label: "已取消", icon: "🚫", x: 66.64, y: 15, isMain: false },
  { status: Status.OVERDUE, label: "已超期", icon: "⏰", x: 83.3, y: 15, isMain: false },
];

const FLOW_EDGES: FlowEdge[] = [
  { from: Status.DRAFT, to: Status.PENDING_REVIEW, isMain: true },
  { from: Status.PENDING_REVIEW, to: Status.UNDER_REVIEW, isMain: true },
  { from: Status.UNDER_REVIEW, to: Status.PENDING_FINAL_REVIEW, isMain: true },
  { from: Status.PENDING_FINAL_REVIEW, to: Status.APPROVED, isMain: true },
  { from: Status.APPROVED, to: Status.RECEPTION_CONFIRMED, isMain: true },
  { from: Status.RECEPTION_CONFIRMED, to: Status.DEPARTURE_ARCHIVED, isMain: true },
  { from: Status.UNDER_REVIEW, to: Status.RETURNED_FOR_CORRECTION, isMain: false },
  { from: Status.RETURNED_FOR_CORRECTION, to: Status.PENDING_REVIEW, isMain: false },
  { from: Status.PENDING_REVIEW, to: Status.REJECTED, isMain: false },
  { from: Status.UNDER_REVIEW, to: Status.REJECTED, isMain: false },
  { from: Status.PENDING_FINAL_REVIEW, to: Status.REJECTED, isMain: false },
  { from: Status.DRAFT, to: Status.CANCELLED, isMain: false },
  { from: Status.PENDING_REVIEW, to: Status.CANCELLED, isMain: false },
  { from: Status.PENDING_REVIEW, to: Status.OVERDUE, isMain: false },
  { from: Status.PENDING_FINAL_REVIEW, to: Status.OVERDUE, isMain: false },
];

const STATUS_ORDER = [
  Status.DRAFT,
  Status.PENDING_REVIEW,
  Status.UNDER_REVIEW,
  Status.PENDING_FINAL_REVIEW,
  Status.APPROVED,
  Status.RECEPTION_CONFIRMED,
  Status.DEPARTURE_ARCHIVED,
];

export function StatusFlowChart({ currentStatus, records = [] }: StatusFlowChartProps) {
  const getVisitedStatuses = () => {
    const visited = new Set<string>();
    records.forEach((r) => {
      if (r.from_status) visited.add(r.from_status);
      if (r.to_status) visited.add(r.to_status);
    });
    const currentIndex = STATUS_ORDER.indexOf(currentStatus);
    if (currentIndex >= 0) {
      for (let i = 0; i <= currentIndex; i++) {
        visited.add(STATUS_ORDER[i]);
      }
    }
    return visited;
  };

  const visitedStatuses = getVisitedStatuses();

  const isNodeVisited = (status: string) => visitedStatuses.has(status);
  const isNodeCurrent = (status: string) => status === currentStatus;

  const isEdgeActive = (edge: FlowEdge) => {
    return isNodeVisited(edge.from) && isNodeVisited(edge.to);
  };

  const getNodeStyles = (node: FlowNode) => {
    const isVisited = isNodeVisited(node.status);
    const isCurrent = isNodeCurrent(node.status);

    let bgColor = "bg-gray-100";
    let borderColor = "border-gray-200";
    let textColor = "text-gray-500";
    let ringClass = "";

    if (isCurrent) {
      bgColor = "bg-primary-100";
      borderColor = "border-primary-500";
      textColor = "text-primary-700";
      ringClass = "ring-2 ring-primary-200 ring-offset-2";
    } else if (isVisited) {
      bgColor = "bg-green-100";
      borderColor = "border-green-500";
      textColor = "text-green-700";
    }

    return { bgColor, borderColor, textColor, ringClass };
  };

  const getEdgePath = (edge: FlowEdge) => {
    const fromNode = FLOW_NODES.find((n) => n.status === edge.from);
    const toNode = FLOW_NODES.find((n) => n.status === edge.to);
    if (!fromNode || !toNode) return "";

    const startX = fromNode.x;
    const startY = fromNode.y;
    const endX = toNode.x;
    const endY = toNode.y;

    if (edge.isMain) {
      return `M ${startX + 4} ${startY} L ${endX - 4} ${endY}`;
    } else {
      const midY = (startY + endY) / 2;
      return `M ${startX} ${startY - 4} Q ${startX} ${midY} ${(startX + endX) / 2} ${midY} Q ${endX} ${midY} ${endX} ${endY + 4}`;
    }
  };

  const getEdgeColor = (edge: FlowEdge) => {
    if (isEdgeActive(edge)) {
      return edge.isMain ? "#22c55e" : "#f59e0b";
    }
    return "#e5e7eb";
  };

  const getEdgeDashArray = (edge: FlowEdge) => {
    if (edge.isMain) return "";
    return "5,5";
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <h3 className="text-base font-semibold text-gray-900 mb-4">状态流转图</h3>

      <div className="relative w-full" style={{ height: "220px" }}>
        <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 70" preserveAspectRatio="none">
          {FLOW_EDGES.map((edge, index) => (
            <g key={`edge-${index}`}>
              <path
                d={getEdgePath(edge)}
                fill="none"
                stroke={getEdgeColor(edge)}
                strokeWidth="0.8"
                strokeDasharray={getEdgeDashArray(edge)}
                markerEnd={`url(#arrowhead-${isEdgeActive(edge) ? 'active' : 'inactive'})`}
              />
            </g>
          ))}
          <defs>
            <marker
              id="arrowhead-active"
              markerWidth="3"
              markerHeight="2"
              refX="2.5"
              refY="1"
              orient="auto"
            >
              <polygon points="0 0, 3 1, 0 2" fill="#22c55e" />
            </marker>
            <marker
              id="arrowhead-inactive"
              markerWidth="3"
              markerHeight="2"
              refX="2.5"
              refY="1"
              orient="auto"
            >
              <polygon points="0 0, 3 1, 0 2" fill="#e5e7eb" />
            </marker>
          </defs>
        </svg>

        {FLOW_NODES.map((node) => {
          const styles = getNodeStyles(node);
          return (
            <div
              key={node.status}
              className="absolute transform -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${node.x}%`, top: `${node.y}%` }}
            >
              <div
                className={`w-16 h-16 rounded-2xl border-2 ${styles.bgColor} ${styles.borderColor} ${styles.ringClass} flex flex-col items-center justify-center transition-all duration-300`}
              >
                <span className="text-xl mb-0.5">{node.icon}</span>
                <span className={`text-xs font-medium ${styles.textColor} text-center leading-tight px-1`}>
                  {node.label}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 pt-4 border-t border-gray-100">
        <div className="flex items-center justify-center gap-6 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-green-500"></span>
            <span className="text-gray-600">已完成</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-primary-500 ring-2 ring-primary-200"></span>
            <span className="text-gray-600">当前状态</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-gray-300"></span>
            <span className="text-gray-600">待处理</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-6 h-0 border-t-2 border-dashed border-orange-400"></span>
            <span className="text-gray-600">异常路径</span>
          </div>
        </div>
      </div>

      <div className="mt-4 text-center">
        <div className="inline-flex items-center gap-2 px-4 py-2 bg-gray-50 rounded-xl">
          <span className="text-sm text-gray-600">当前状态：</span>
          <span className={`px-2.5 py-0.5 rounded-full text-sm font-medium ${getStatusColor(currentStatus)}`}>
            {getStatusName(currentStatus)}
          </span>
        </div>
      </div>
    </div>
  );
}
