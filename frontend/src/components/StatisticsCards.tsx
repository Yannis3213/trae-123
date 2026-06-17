import { createSignal, createEffect, onMount } from "solid-js";
import { api } from "../lib/api";

interface Statistics {
  totalCount: number;
  pendingCount: number;
  reviewingCount: number;
  registeringCount: number;
  completedCount: number;
  rejectedCount: number;
  normalCount: number;
  nearingDeadlineCount: number;
  overdueCount: number;
}

interface Props {
  statistics?: Statistics | null;
  loading?: boolean;
}

export default function StatisticsCards(props: Props) {
  const [stats, setStats] = createSignal<Statistics>({
    totalCount: 0,
    pendingCount: 0,
    reviewingCount: 0,
    registeringCount: 0,
    completedCount: 0,
    rejectedCount: 0,
    normalCount: 0,
    nearingDeadlineCount: 0,
    overdueCount: 0,
  });
  const [loading, setLoading] = createSignal(false);

  const loadStatistics = async () => {
    if (props.statistics !== undefined) return;
    setLoading(true);
    try {
      const data = await api.getStatistics();
      setStats(data);
    } catch (e) {
      console.error("Failed to load statistics:", e);
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    loadStatistics();
  });

  createEffect(() => {
    if (props.statistics !== undefined && props.statistics !== null) {
      setStats(props.statistics);
    }
  });

  createEffect(() => {
    if (props.loading !== undefined) {
      setLoading(props.loading);
    }
  });

  const cards = [
    { label: "总单数", value: stats().totalCount, class: "" },
    { label: "待处理", value: stats().pendingCount, class: "warning" },
    { label: "审核中", value: stats().reviewingCount, class: "" },
    { label: "登记中", value: stats().registeringCount, class: "" },
    { label: "已完成", value: stats().completedCount, class: "success" },
    { label: "已退回", value: stats().rejectedCount, class: "danger" },
    { label: "正常", value: stats().normalCount, class: "success" },
    { label: "临期", value: stats().nearingDeadlineCount, class: "warning" },
    { label: "逾期", value: stats().overdueCount, class: "danger" },
  ];

  return (
    <div class="statistics-cards">
      {cards.map((card) => (
        <div class={`stat-card ${card.class}`}>
          <div class="label">{card.label}</div>
          <div class="value">{loading() ? "-" : card.value}</div>
        </div>
      ))}
    </div>
  );
}
