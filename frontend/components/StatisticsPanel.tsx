"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Statistics } from "@/lib/types";

export default function StatisticsPanel() {
  const [stats, setStats] = useState<Statistics | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const s = await api.getStatistics();
        if (alive) setStats(s);
      } catch (e: any) {
        if (alive) setErr(e.message || "统计加载失败");
      }
    };
    load();
    const t = setInterval(load, 30000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  if (err) {
    return (
      <div className="card" style={{ color: "var(--danger)" }}>
        统计加载失败：{err}
      </div>
    );
  }
  if (!stats) {
    return <div className="card">统计加载中…</div>;
  }

  const cards = [
    {
      label: "单据总数",
      value: stats.total,
      sub: "月底集中处理",
      cls: "",
    },
    {
      label: "待签收",
      value: stats.pending,
      sub: "等待后续办理",
      cls: "",
    },
    {
      label: "异常回传",
      value: stats.exception,
      sub: "需田间管理员补正",
      cls: "danger",
    },
    {
      label: "签收完成",
      value: stats.completed,
      sub: "流程已结束",
      cls: "",
    },
    {
      label: "逾期数量",
      value: stats.overdue,
      sub: "截止日期已过",
      cls: "danger",
    },
    {
      label: "临期单据",
      value: stats.upcoming,
      sub: "7天内到期",
      cls: "accent",
    },
  ];

  return (
    <div>
      <div className="stats-grid">
        {cards.map((c) => (
          <div key={c.label} className={`stat-card ${c.cls}`}>
            <div className="label">{c.label}</div>
            <div className="value">{c.value}</div>
            <div className="sub">{c.sub}</div>
          </div>
        ))}
      </div>
      <div className="card">
        <h3>分布概览</h3>
        <div className="form-grid three">
          <div>
            <div style={{ fontSize: 12, color: "var(--gray-500)", marginBottom: 8 }}>
              按优先级
            </div>
            {Object.entries(stats.by_priority).length === 0 ? (
              <div className="empty">暂无数据</div>
            ) : (
              Object.entries(stats.by_priority).map(([k, v]) => (
                <div key={k} className="summary-item">
                  <span className="k">
                    <span className={`priority-tag ${k}`}>{k}</span> 优先级
                  </span>
                  <span className="v">{v} 单</span>
                </div>
              ))
            )}
          </div>
          <div>
            <div style={{ fontSize: 12, color: "var(--gray-500)", marginBottom: 8 }}>
              按状态
            </div>
            {Object.entries(stats.by_status).map(([k, v]) => (
              <div key={k} className="summary-item">
                <span className="k">
                  <span className={`badge ${STATUS_CLASSES[k] || ""}`}>{k}</span>
                </span>
                <span className="v">{v} 单</span>
              </div>
            ))}
          </div>
          <div>
            <div style={{ fontSize: 12, color: "var(--gray-500)", marginBottom: 8 }}>
              按作物
            </div>
            {Object.entries(stats.by_crop).slice(0, 8).map(([k, v]) => (
              <div key={k} className="summary-item">
                <span className="k">{k}</span>
                <span className="v">{v} 单</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const STATUS_CLASSES: Record<string, string> = {
  待签收: "pending",
  异常回传: "exception",
  签收完成: "done",
};
