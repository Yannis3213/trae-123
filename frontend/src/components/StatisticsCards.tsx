import { createSignal, createEffect, onMount } from "solid-js";
import { api } from "../lib/api";

interface Statistics {
  total: number;
  pending: number;
  reviewing: number;
  registering: number;
  completed: number;
  rejected: number;
  normal: number;
  nearing: number;
  overdue: number;
}

export default function StatisticsCards() {
  const [stats, setStats] = createSignal<Statistics>({
    total: 0,
    pending: 0,
    reviewing: 0,
    registering: 0,
    completed: 0,
    rejected: 0,
    normal: 0,
    nearing: 0,
    overdue: 0,
  });
  const [loading, setLoading] = createSignal(false);

  const loadStatistics = async () => {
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

  const cards = [
    { label: "总单数", value: stats().total, class: "" },
    { label: "待处理", value: stats().pending, class: "warning" },
    { label: "审核中", value: stats().reviewing, class: "" },
    { label: "登记中", value: stats().registering, class: "" },
    { label: "已完成", value: stats().completed, class: "success" },
    { label: "已退回", value: stats().rejected, class: "danger" },
    { label: "正常", value: stats().normal, class: "success" },
    { label: "临期", value: stats().nearing, class: "warning" },
    { label: "逾期", value: stats().overdue, class: "danger" },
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
