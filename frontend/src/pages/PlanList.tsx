import { Component, createSignal, createEffect, For, Show } from 'solid-js';
import { A, useNavigate } from '../router';
import { api, type TreatmentPlan, ROLE_LABEL } from '../api';
import { authStore } from '../store';

const STATUS_OPTIONS = ['', '待接单', '已接单', '待院长复核', '验收通过', '退回补正', '缺料', '超时', '状态冲突'];

const PlanList: Component = () => {
  const nav = useNavigate();
  const user = authStore.user();
  const [plans, setPlans] = createSignal<TreatmentPlan[]>([]);
  const [filter, setFilter] = createSignal('');
  const [loading, setLoading] = createSignal(true);

  const load = async () => {
    setLoading(true);
    try {
      setPlans(await api.listPlans(filter() || undefined));
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    load();
  });

  return (
    <div>
      <div class="breadcrumb">
        <A href="/plans">首页</A> / 治疗计划单列表
      </div>

      <div class="card">
        <div class="toolbar">
          <div class="card-title" style={{ margin: 0 }}>治疗计划单列表</div>
          <div class="filters">
            <select value={filter()} onChange={(e) => setFilter((e.target as HTMLSelectElement).value)}>
              <For each={STATUS_OPTIONS}>{(s) => (
                <option value={s}>{s || '全部状态'}</option>
              )}</For>
            </select>
            <button class="btn" onClick={() => load()}>刷新</button>
            <Show when={user?.role === 'reception'}>
              <button class="btn btn-primary" onClick={() => nav('/plans/create')}>+ 新建治疗计划单</button>
            </Show>
          </div>
        </div>

        <Show when={!loading() && plans().length === 0}>
          <div class="empty">暂无治疗计划单</div>
        </Show>

        <Show when={plans().length > 0}>
          <table>
            <thead>
              <tr>
                <th>计划编号</th>
                <th>患者姓名</th>
                <th>性别/年龄</th>
                <th>诊断</th>
                <th>治疗内容</th>
                <th>预估费用</th>
                <th>状态</th>
                <th>当前处理角色</th>
                <th>创建人</th>
                <th>创建时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <For each={plans()}>{(p) => (
                <tr>
                  <td><span class="link" onClick={() => nav(`/plans/${p.id}`)}>{p.plan_no}</span></td>
                  <td>{p.patient_name}</td>
                  <td>{p.patient_gender} / {p.patient_age}</td>
                  <td>{p.diagnosis}</td>
                  <td style={{ maxWidth: 220 }}>{p.treatment_content}</td>
                  <td>¥{p.estimated_fee.toFixed(2)}</td>
                  <td><span class={`badge status-${p.status}`}>{p.status}</span></td>
                  <td>{p.current_handler_role ? ROLE_LABEL[p.current_handler_role as keyof typeof ROLE_LABEL] : p.status === '状态冲突' ? '已停止队列' : p.status === '验收通过' ? '已完成' : '—'}</td>
                  <td>{p.created_by_name}</td>
                  <td style={{ fontSize: 12 }}>{p.created_at.replace('T', ' ').slice(0, 16)}</td>
                  <td>
                    <span class="link" onClick={() => nav(`/plans/${p.id}`)}>查看详情</span>
                  </td>
                </tr>
              )}</For>
            </tbody>
          </table>
        </Show>
      </div>
    </div>
  );
};

export default PlanList;
