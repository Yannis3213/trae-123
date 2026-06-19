import { A, useNavigate } from "@solidjs/router";
import { Component, createEffect, createResource, createSignal, For, Show } from "solid-js";
import { Layout } from "../components/Layout";
import { api, FosterApplication, formatDate, getUser, healthStatusDisplay, pickupStatusDisplay, statusColor, statusDisplay } from "../lib/api";

const Dashboard: Component = () => {
  const nav = useNavigate();
  const user = getUser();
  const [tab, setTab] = createSignal<"all" | "pending_sign" | "abnormal_return" | "signed">("all");
  const [keyword, setKeyword] = createSignal("");
  const [overdueOnly, setOverdueOnly] = createSignal(false);
  const [refresh, setRefresh] = createSignal(0);

  const [apps] = createResource(
    () => ({ tab: tab(), keyword: keyword(), overdueOnly: overdueOnly(), refresh: refresh() }),
    async (p) => {
      if (!user) return [];
      const params: Record<string, any> = {};
      if (p.keyword) params.clue_no = p.keyword;
      if (p.tab !== "all") params.status = p.tab;
      if (p.overdueOnly) params.overdue_only = "true";
      if (user.role === "veterinarian") params.handler_id = user.id;
      const res = await api.listApplications(params);
      return res.code === 0 ? (res.data || []) : [];
    }
  );

  const stats = () => {
    const list = apps() || [];
    return {
      total: list.length,
      pending: list.filter((x) => x.status === "pending_sign").length,
      abnormal: list.filter((x) => x.status === "abnormal_return").length,
      signed: list.filter((x) => x.status === "signed").length,
      overdue: list.filter((x) => x.is_overdue === 1).length,
    };
  };

  return (
    <Layout>
      <div class="page-title">🐾 寄养申请登记 / 概览</div>

      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">申请总数</div>
          <div class="stat-value">{stats().total}</div>
        </div>
        <div class="stat-card yellow">
          <div class="stat-label">待签收</div>
          <div class="stat-value">{stats().pending}</div>
        </div>
        <div class="stat-card red">
          <div class="stat-label">异常回传</div>
          <div class="stat-value">{stats().abnormal}</div>
        </div>
        <div class="stat-card green">
          <div class="stat-label">签收完成</div>
          <div class="stat-value">{stats().signed}</div>
        </div>
        <div class="stat-card red">
          <div class="stat-label">⚠️ 已逾期</div>
          <div class="stat-value">{stats().overdue}</div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">寄养申请列表</div>

        <div class="tabs-switch">
          <button class={tab() === "all" ? "active" : ""} onClick={() => setTab("all")}>全部</button>
          <button class={tab() === "pending_sign" ? "active" : ""} onClick={() => setTab("pending_sign")}>待签收</button>
          <button class={tab() === "abnormal_return" ? "active" : ""} onClick={() => setTab("abnormal_return")}>异常回传</button>
          <button class={tab() === "signed" ? "active" : ""} onClick={() => setTab("signed")}>签收完成</button>
        </div>

        <div class="filter-bar">
          <div class="form-item">
            <label>寄养预约线索</label>
            <input placeholder="输入线索编号，如 线索-2026-0001"
              value={keyword()} onInput={(e) => setKeyword(e.target.value)} />
          </div>
          <div class="form-item">
            <label>筛选</label>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <label style={{ fontSize: 13, color: "#374151", fontWeight: "normal" }}>
                <input type="checkbox" checked={overdueOnly()} onChange={(e) => setOverdueOnly(e.target.checked)} style={{ marginRight: 4 }} />
                仅显示已逾期
              </label>
              <button class="btn btn-outline btn-sm" onClick={() => setRefresh(refresh() + 1)}>🔄 刷新</button>
            </div>
          </div>
        </div>

        <div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>线索编号</th>
                <th>寄养主人 / 宠物</th>
                <th>预约时间</th>
                <th>时限 (截止)</th>
                <th>状态</th>
                <th>健康检查</th>
                <th>接回确认</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <For each={apps()}>
                {(a: FosterApplication) => {
                  const hasConflict = !!a.last_conflict_reason && !!a.last_correction_target;
                  const rowCls =
                    hasConflict ? "row-warn"
                      : a.is_overdue === 1 ? "row-alert"
                        : a.status === "abnormal_return" ? "row-warn"
                          : "";
                  return (
                    <tr class={rowCls}>
                      <td style={{ fontWeight: 600 }}>
                        {a.clue_no}
                        <Show when={a.is_overdue === 1}>
                          <span class="tag tag-overdue" style={{ marginLeft: 6 }}>已逾期</span>
                        </Show>
                        <Show when={hasConflict}>
                          <span class="tag tag-conflict" style={{ marginLeft: 6 }}>⚡ 冲突</span>
                        </Show>
                      </td>
                      <td>
                        <div>{a.owner_name} ({a.owner_phone})</div>
                        <div style={{ color: "#6b7280", fontSize: 12, marginTop: 2 }}>
                          {a.pet_name} · {a.pet_type} / {a.pet_breed} · {a.pet_age}岁
                        </div>
                      </td>
                      <td>{formatDate(a.appointment_date)}</td>
                      <td>{formatDate(a.deadline)}</td>
                      <td>
                        <span class="badge" style={{ background: statusColor(a.status) + "22", color: statusColor(a.status) }}>
                          {statusDisplay(a.status)}
                        </span>
                        <Show when={hasConflict}>
                          <div style={{ marginTop: 4, fontSize: 11, color: "#b45309", lineHeight: 1.4 }}>
                            <div>🔒 原值：{a.last_preserved_status ? statusDisplay(a.last_preserved_status) : statusDisplay(a.status)}</div>
                            <div>🎯 补正：{a.last_correction_target}</div>
                          </div>
                        </Show>
                      </td>
                      <td>
                        <span class={`badge ${a.health_check_status === "passed" ? "badge-green" : a.health_check_status === "missing" ? "badge-red" : a.health_check_status === "rejected" ? "badge-red" : "badge-gray"}`}>
                          {healthStatusDisplay(a.health_check_status)}
                        </span>
                      </td>
                      <td>
                        <span class={`badge ${a.pickup_confirm_status === "confirmed" ? "badge-green" : "badge-gray"}`}>
                          {pickupStatusDisplay(a.pickup_confirm_status)}
                        </span>
                      </td>
                      <td>
                        <div class="btn-group">
                          <button class="btn btn-primary btn-sm" onClick={() => nav(`/application/${a.id}`)}>查看 / 办理</button>
                          <button class="btn btn-outline btn-sm" onClick={() => setRefresh(refresh() + 1)}>更新</button>
                        </div>
                      </td>
                    </tr>
                  );
                }}
              </For>
              <Show when={(apps() || []).length === 0}>
                <tr>
                  <td colspan="8">
                    <div class="empty-state">暂无数据，请调整筛选条件或刷新页面</div>
                  </td>
                </tr>
              </Show>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-title">新增寄养申请登记</div>
        <CreateForm user={user!} onCreated={() => setRefresh(refresh() + 1)} />
      </div>
    </Layout>
  );
};

const CreateForm: Component<{ user: any; onCreated: () => void }> = (props) => {
  const [clueNo, setClueNo] = createSignal("线索-2026-" + String(Math.floor(Math.random() * 9000) + 1000));
  const [ownerName, setOwnerName] = createSignal("");
  const [ownerPhone, setOwnerPhone] = createSignal("");
  const [petName, setPetName] = createSignal("");
  const [petType, setPetType] = createSignal("犬");
  const [petBreed, setPetBreed] = createSignal("");
  const [petAge, setPetAge] = createSignal(2);
  const [petGender, setPetGender] = createSignal("公");
  const [appt, setAppt] = createSignal(new Date(Date.now() + 86400000).toISOString().slice(0, 16));
  const [start, setStart] = createSignal(new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 16));
  const [end, setEnd] = createSignal(new Date(Date.now() + 86400000 * 9).toISOString().slice(0, 16));
  const [loading, setLoading] = createSignal(false);
  const [msg, setMsg] = createSignal<{ type: "ok" | "err"; text: string } | null>(null);

  const submit = async () => {
    setLoading(true);
    setMsg(null);
    const body = {
      clue_no: clueNo(),
      owner_name: ownerName(),
      owner_phone: ownerPhone(),
      pet_name: petName(),
      pet_type: petType(),
      pet_breed: petBreed(),
      pet_age: petAge(),
      pet_gender: petGender(),
      appointment_date: new Date(appt()).toISOString(),
      start_date: new Date(start()).toISOString(),
      end_date: new Date(end()).toISOString(),
      handler_id: props.user?.id,
    };
    const res = await api.createApplication(body);
    setLoading(false);
    if (res.code === 0) {
      setMsg({ type: "ok", text: `✅ 登记成功！申请ID：${res.data?.id}，线索：${res.data?.clue_no}` });
      setOwnerName(""); setOwnerPhone(""); setPetName(""); setPetBreed("");
      props.onCreated();
    } else {
      setMsg({ type: "err", text: "❌ " + res.message });
    }
  };

  return (
    <div>
      <div class="form-row">
        <div class="form-item">
          <label>线索编号<span class="required">*</span></label>
          <input value={clueNo()} onInput={(e) => setClueNo(e.target.value)} />
        </div>
        <div class="form-item">
          <label>寄养主人<span class="required">*</span></label>
          <input value={ownerName()} onInput={(e) => setOwnerName(e.target.value)} placeholder="如：张先生" />
        </div>
        <div class="form-item">
          <label>联系电话<span class="required">*</span></label>
          <input value={ownerPhone()} onInput={(e) => setOwnerPhone(e.target.value)} placeholder="11位手机号" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-item">
          <label>宠物名<span class="required">*</span></label>
          <input value={petName()} onInput={(e) => setPetName(e.target.value)} />
        </div>
        <div class="form-item">
          <label>类别</label>
          <select value={petType()} onChange={(e) => setPetType(e.target.value)}>
            <option>犬</option><option>猫</option><option>其他</option>
          </select>
        </div>
        <div class="form-item">
          <label>品种<span class="required">*</span></label>
          <input value={petBreed()} onInput={(e) => setPetBreed(e.target.value)} placeholder="如：金毛" />
        </div>
        <div class="form-item">
          <label>年龄(岁)</label>
          <input type="number" min="1" max="30" value={petAge()} onInput={(e) => setPetAge(Number(e.target.value))} />
        </div>
        <div class="form-item">
          <label>性别</label>
          <select value={petGender()} onChange={(e) => setPetGender(e.target.value)}>
            <option>公</option><option>母</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-item">
          <label>预约到院时间<span class="required">*</span></label>
          <input type="datetime-local" value={appt()} onInput={(e) => setAppt(e.target.value)} />
        </div>
        <div class="form-item">
          <label>寄养开始<span class="required">*</span></label>
          <input type="datetime-local" value={start()} onInput={(e) => setStart(e.target.value)} />
        </div>
        <div class="form-item">
          <label>寄养结束<span class="required">*</span></label>
          <input type="datetime-local" value={end()} onInput={(e) => setEnd(e.target.value)} />
        </div>
      </div>

      <Show when={msg()}>
        <div class={`alert-box ${msg()!.type === "ok" ? "alert-success" : "alert-danger"}`} style={{ marginTop: 4 }}>
          {msg()!.text}
        </div>
      </Show>

      <div class="btn-group" style={{ marginTop: 4 }}>
        <button class="btn btn-primary" onClick={submit} disabled={loading()}>
          {loading() ? "提交中..." : "✅ 提交登记申请"}
        </button>
        <A href="/verification" class="btn btn-outline">前往过程核验 →</A>
      </div>
    </div>
  );
};

export default Dashboard;
