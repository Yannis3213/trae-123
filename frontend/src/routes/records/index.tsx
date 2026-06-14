import { createSignal, For, Show, onMount, onCleanup } from "solid-js";
import { useNavigate } from "@solidjs/router";
import Layout from "~/components/Layout";
import { apiRequest, useAuth, onRefresh } from "~/api";
import { TransitionModal } from "~/components/TransitionModal";
import { CreateRecordModal } from "~/components/CreateRecordModal";

interface RecordItem {
  id: number;
  record_no: string;
  sample_name: string;
  sample_code: string;
  applicant: string;
  inspection_type: string;
  original_result: string;
  status: string;
  status_label: string;
  current_handler: string;
  handler_name: string;
  deadline: string;
  batch_no: string;
  materials_complete: number;
  missing_materials: string;
  exception_type: string;
  exception_type_label: string;
  exception_reason: string;
  attachment_count: number;
  version: number;
  created_at: string;
}

export default function Records() {
  const auth = useAuth();
  const nav = useNavigate();
  const [records, setRecords] = createSignal<RecordItem[]>([]);
  const [keyword, setKeyword] = createSignal("");
  const [status, setStatus] = createSignal("");
  const [exceptionType, setExceptionType] = createSignal("");
  const [batchNo, setBatchNo] = createSignal("");
  const [selected, setSelected] = createSignal<Set<number>>(new Set());
  const [selectedVersions, setSelectedVersions] = createSignal<Record<number, number>>({});
  const [showTransition, setShowTransition] = createSignal<boolean>(false);
  const [showCreate, setShowCreate] = createSignal<boolean>(false);
  const [bulkMode, setBulkMode] = createSignal<boolean>(false);
  const [transitionTarget, setTransitionTarget] = createSignal<"single" | "bulk">("single");
  const [singleRecord, setSingleRecord] = createSignal<RecordItem | null>(null);
  const [retryItems, setRetryItems] = createSignal<any[]>([]);

  onMount(() => {
    if (!auth.user()) {
      nav("/login");
      return;
    }
    loadRecords();

    const offRefresh = onRefresh("records", () => {
      loadRecords();
    });

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        loadRecords();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    onCleanup(() => {
      offRefresh();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    });
  });

  async function loadRecords() {
    const params = new URLSearchParams();
    if (keyword()) params.set("keyword", keyword());
    if (status()) params.set("status", status());
    if (exceptionType()) params.set("exception_type", exceptionType());
    if (batchNo()) params.set("batch_no", batchNo());
    const res = await apiRequest<RecordItem[]>(`/api/records?${params.toString()}`);
    if (res.success && res.data) {
      setRecords(res.data);
    }
  }

  function toggleSelect(id: number) {
    const rec = records().find((r) => r.id === id);
    const next = new Set(selected());
    const nextVersions = { ...selectedVersions() };
    if (next.has(id)) {
      next.delete(id);
      delete nextVersions[id];
    } else {
      next.add(id);
      if (rec) nextVersions[id] = rec.version;
    }
    setSelected(next);
    setSelectedVersions(nextVersions);
  }

  function toggleSelectAll() {
    if (selected().size === records().length) {
      setSelected(new Set());
      setSelectedVersions({});
    } else {
      const next = new Set(records().map((r) => r.id));
      const nextVersions: Record<number, number> = {};
      records().forEach((r) => { nextVersions[r.id] = r.version; });
      setSelected(next);
      setSelectedVersions(nextVersions);
    }
  }

  function openTransitionSingle(rec: RecordItem) {
    setSingleRecord(rec);
    setTransitionTarget("single");
    setShowTransition(true);
  }

  function openTransitionBulk() {
    if (selected().size === 0) return;
    setTransitionTarget("bulk");
    setShowTransition(true);
  }

  function isOverdue(deadline: string) {
    if (!deadline) return false;
    return new Date(deadline) < new Date();
  }

  function canTransition(rec: RecordItem) {
    const role = auth.user()?.role;
    if (!role) return false;
    if (rec.status === "reviewed") return false;
    if (rec.current_handler && rec.current_handler !== auth.user()?.username) return false;
    return true;
  }

  return (
    <Layout>
      <h2 class="page-title">复检记录</h2>

      <div class="card">
        <div class="filter-bar">
          <input placeholder="搜索样品名/编号/记录号/申请方" value={keyword()} onInput={(e) => setKeyword(e.target.value)} />
          <select value={status()} onChange={(e) => setStatus(e.target.value)}>
            <option value="">全部状态</option>
            <option value="pending">待确认</option>
            <option value="exception">异常</option>
            <option value="reviewed">已复查</option>
          </select>
          <select value={exceptionType()} onChange={(e) => setExceptionType(e.target.value)}>
            <option value="">全部异常类型</option>
            <option value="material">材料问题</option>
            <option value="permission">权限问题</option>
            <option value="timeline">时限问题</option>
            <option value="status">状态问题</option>
          </select>
          <input placeholder="批次号" value={batchNo()} onInput={(e) => setBatchNo(e.target.value)} />
          <button class="primary" onClick={loadRecords}>查询</button>
          <button onClick={() => { setKeyword(""); setStatus(""); setExceptionType(""); setBatchNo(""); loadRecords(); }}>重置</button>
          <div style="flex:1"></div>
          <Show when={auth.user()?.role === "receiver"}>
            <button class="success" onClick={() => setShowCreate(true)}>新建记录</button>
            <button onClick={() => nav("/import")}>批量导入</button>
          </Show>
          <button onClick={() => setBulkMode(!bulkMode())}>
            {bulkMode() ? "退出批量" : "批量处理"}
          </button>
          <Show when={bulkMode() && selected().size > 0}>
            <button class="warn" onClick={openTransitionBulk}>批量流转 ({selected().size})</button>
          </Show>
        </div>

        <table>
          <thead>
            <tr>
              <Show when={bulkMode()}>
                <th class="checkbox-col">
                  <input
                    type="checkbox"
                    checked={selected().size === records().length && records().length > 0}
                    onChange={toggleSelectAll}
                  />
                </th>
              </Show>
              <th>记录编号</th>
              <th>样品名称</th>
              <th>样品编号</th>
              <th>申请方</th>
              <th>检测类型</th>
              <th>原始结果</th>
              <th>状态</th>
              <th>异常</th>
              <th>当前处理人</th>
              <th>截止日期</th>
              <th>附件</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <For each={records()}>
              {(rec) => (
                <tr>
                  <Show when={bulkMode()}>
                    <td class="checkbox-col">
                      <input
                        type="checkbox"
                        checked={selected().has(rec.id)}
                        onChange={() => toggleSelect(rec.id)}
                      />
                    </td>
                  </Show>
                  <td><button class="link-btn" onClick={() => nav(`/records/${rec.id}`)}>{rec.record_no}</button></td>
                  <td>{rec.sample_name}</td>
                  <td>{rec.sample_code}</td>
                  <td>{rec.applicant || "-"}</td>
                  <td>{rec.inspection_type}</td>
                  <td style="max-width:160px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap">{rec.original_result}</td>
                  <td>
                    <span class={`status-tag status-${rec.status}`}>{rec.status_label}</span>
                  </td>
                  <td>
                    <Show when={rec.exception_type}>
                      <span class={`exc-tag exc-${rec.exception_type}`}>{rec.exception_type_label}</span>
                    </Show>
                  </td>
                  <td>{rec.handler_name}</td>
                  <td>
                    {rec.deadline ? new Date(rec.deadline).toLocaleDateString() : "-"}
                    <Show when={rec.status !== "reviewed" && isOverdue(rec.deadline)}>
                      <div class="overdue-mark">已超期</div>
                    </Show>
                  </td>
                  <td>{rec.attachment_count}</td>
                  <td>
                    <button class="link-btn" onClick={() => nav(`/records/${rec.id}`)}>详情</button>
                    <Show when={canTransition(rec)}>
                      <button class="link-btn" onClick={() => openTransitionSingle(rec)}>办理</button>
                    </Show>
                  </td>
                </tr>
              )}
            </For>
          </tbody>
        </table>
        <Show when={records().length === 0}>
          <div class="empty-state">暂无数据</div>
        </Show>
      </div>

      <Show when={showTransition()}>
        <TransitionModal
          mode={transitionTarget()}
          singleRecord={singleRecord()}
          selectedIds={Array.from(selected())}
          selectedVersions={selectedVersions()}
          onClose={() => {
            setShowTransition(false);
            setSingleRecord(null);
            setRetryItems([]);
          }}
          onSuccess={() => {
            setShowTransition(false);
            setSingleRecord(null);
            setSelected(new Set());
            setSelectedVersions({});
            setRetryItems([]);
            loadRecords();
          }}
          onRetryFailed={(failed) => {
            setRetryItems(failed);
            const nextSelected = new Set<number>();
            const nextVersions: Record<number, number> = {};
            failed.forEach((f: any) => {
              nextSelected.add(f.id);
              nextVersions[f.id] = f.version;
            });
            setSelected(nextSelected);
            setSelectedVersions(nextVersions);
            setTransitionTarget("bulk");
          }}
        />
      </Show>

      <Show when={showCreate()}>
        <CreateRecordModal
          onClose={() => setShowCreate(false)}
          onSuccess={() => {
            setShowCreate(false);
            loadRecords();
          }}
        />
      </Show>
    </Layout>
  );
}
