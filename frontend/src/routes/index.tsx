import { createSignal, Show, onMount } from "solid-js";
import { useNavigate } from "@solidjs/router";
import Layout from "~/components/Layout";
import { apiRequest, useAuth } from "~/api";

interface Stats {
  total: number;
  pending: number;
  exception: number;
  reviewed: number;
  material_issues: number;
  timeline_issues: number;
  overdue: number;
  by_handler_role: Record<string, { count: number; label: string }>;
}

export default function Dashboard() {
  const auth = useAuth();
  const nav = useNavigate();
  const [stats, setStats] = createSignal<Stats | null>(null);

  onMount(() => {
    if (!auth.user()) {
      nav("/login");
      return;
    }
    loadStats();
  });

  async function loadStats() {
    const res = await apiRequest<Stats>("/api/statistics");
    if (res.success && res.data) {
      setStats(res.data);
    }
  }

  return (
    <Layout>
      <h2 class="page-title">工作台</h2>
      <div class="stat-grid">
        <div class="stat-card">
          <div class="label">复检记录总数</div>
          <div class="value">{stats()?.total ?? 0}</div>
        </div>
        <div class="stat-card warn">
          <div class="label">待确认</div>
          <div class="value">{stats()?.pending ?? 0}</div>
        </div>
        <div class="stat-card danger">
          <div class="label">异常</div>
          <div class="value">{stats()?.exception ?? 0}</div>
        </div>
        <div class="stat-card success">
          <div class="label">已复查</div>
          <div class="value">{stats()?.reviewed ?? 0}</div>
        </div>
        <div class="stat-card">
          <div class="label">材料缺失</div>
          <div class="value" style="color:#d97706">{stats()?.material_issues ?? 0}</div>
        </div>
        <div class="stat-card">
          <div class="label">超期未处理</div>
          <div class="value" style="color:#dc2626">{stats()?.overdue ?? 0}</div>
        </div>
      </div>

      <div class="card">
        <h3 class="section-title" style="margin-top:0">按角色分工</h3>
        <table>
          <thead>
            <tr>
              <th>角色</th>
              <th>待办数量</th>
              <th>说明</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><span class="exc-tag exc-permission">收样员</span></td>
              <td>{stats()?.by_handler_role?.receiver?.count ?? 0}</td>
              <td>维护入口数据、补充材料、提交检测</td>
            </tr>
            <tr>
              <td><span class="exc-tag exc-material">检测工程师</span></td>
              <td>{stats()?.by_handler_role?.engineer?.count ?? 0}</td>
              <td>结果比对、填写复检结果、提交主任复核</td>
            </tr>
            <tr>
              <td><span class="exc-tag exc-status">实验室主任</span></td>
              <td>{stats()?.by_handler_role?.director?.count ?? 0}</td>
              <td>确认结果、退回补正、标记异常</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="card">
        <h3 class="section-title" style="margin-top:0">快速入口</h3>
        <div style="display:flex; gap:12px; flex-wrap:wrap">
          <button class="btn btn-primary" onClick={() => nav("/records")}>查看复检记录列表</button>
          <button class="btn btn-success" onClick={() => nav("/import")}>批量导入数据</button>
          <button class="btn" onClick={() => nav("/batches")}>查看导入批次</button>
        </div>
      </div>

      <div class="card">
        <h3 class="section-title" style="margin-top:0">异常分类说明</h3>
        <table>
          <thead>
            <tr>
              <th>异常类型</th>
              <th>标识</th>
              <th>说明</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><span class="exc-tag exc-material">材料问题</span></td>
              <td>material</td>
              <td>缺失申请表、原始报告、留样记录、标准依据等</td>
            </tr>
            <tr>
              <td><span class="exc-tag exc-permission">权限问题</span></td>
              <td>permission</td>
              <td>越权操作、非当前处理人尝试推进</td>
            </tr>
            <tr>
              <td><span class="exc-tag exc-timeline">时限问题</span></td>
              <td>timeline</td>
              <td>超过办理截止日期未处理</td>
            </tr>
            <tr>
              <td><span class="exc-tag exc-status">状态问题</span></td>
              <td>status</td>
              <td>状态冲突、版本冲突、重复提交等</td>
            </tr>
          </tbody>
        </table>
      </div>
    </Layout>
  );
}
