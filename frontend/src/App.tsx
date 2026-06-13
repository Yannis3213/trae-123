import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { api } from './api';
import {
  STATUS_MAP, ROLE_MAP, ATTCH_CAT,
  type User, type RoleInfo, type StatsResult,
  type RecordListItem, type RecordDetail,
  statusColor, warnColor, fmtDate,
  type BatchResultItem,
} from './types';
import { Header, StatsPanel, RecordsView, WarningsView, WarnTag } from './components/Layout';
import DetailModal from './components/DetailModal';
import CreateModal from './components/CreateModal';
import BatchModal from './components/BatchModal';
import OverduePushModal from './components/OverduePushModal';
import BatchResultsModal from './components/BatchResultsModal';

type TabKey = 'records' | 'warnings';

export default function App() {
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<RoleInfo[]>([]);
  const [curUserId, setCurUserId] = useState<string>('u_reg_01');
  const [tab, setTab] = useState<TabKey>('records');

  const [stats, setStats] = useState<StatsResult | null>(null);
  const [records, setRecords] = useState<RecordListItem[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [warnings, setWarnings] = useState<any[]>([]);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<RecordDetail | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showBatch, setShowBatch] = useState(false);
  const [showOverdueBatch, setShowOverdueBatch] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [filterKeyword, setFilterKeyword] = useState<string>('');
  const [filterWarn, setFilterWarn] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const [batchResults, setBatchResults] = useState<BatchResultItem[] | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    api.users().then((r) => r.data && setUsers(r.data));
    api.roles().then((r) => r.data && setRoles(r.data));
  }, []);

  const curRole = useMemo(
    () => users.find((x) => x.id === curUserId)?.role ?? '',
    [curUserId, users]
  );
  const curUser = useMemo(
    () => users.find((x) => x.id === curUserId),
    [curUserId, users]
  );

  const refresh = useCallback(() => {
    if (!curUserId || !curRole) return;
    setLoading(true);
    Promise.all([
      api.stats({ role: curRole, user_id: curUserId }),
      api.records({
        role: curRole, user_id: curUserId,
        status: filterStatus || undefined,
        keyword: filterKeyword || undefined,
        warn_level: filterWarn || undefined,
        page: 1, page_size: 100,
      }),
      api.warnings({ warn_level: filterWarn || undefined }),
    ]).then(([s, r, w]) => {
      if (s.data) setStats(s.data as StatsResult);
      if (r.data) {
        setRecords((r.data as any).items ?? []);
        setTotal((r.data as any).total ?? 0);
      }
      if (w.data) setWarnings(w.data as any[]);
    }).finally(() => setLoading(false));
  }, [curUserId, curRole, filterStatus, filterKeyword, filterWarn]);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    const t = setInterval(refresh, 60000);
    return () => clearInterval(t);
  }, [refresh]);

  useEffect(() => {
    if (!detailId) { setDetail(null); return; }
    api.recordDetail(detailId, { role: curRole, user_id: curUserId }).then((r) => {
      if (r.data) {
        setDetail(r.data as RecordDetail);
        const perm = (r.data as RecordDetail).permission;
        if (perm && !perm.can_view && perm.denied_reason) {
          showToast(perm.denied_reason, false);
        }
      } else if (r.code !== 0) {
        showToast(r.message || '记录不存在或无权查看', false);
      }
    });
  }, [detailId, refreshTick, curRole, curUserId]);

  const showToast = (msg: string, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3500);
  };

  const doAction = async (id: string, action: string, comment?: string, attachments?: any[]) => {
    if (!detail) return;
    const r = await api.doAction(id, {
      action,
      operator_id: curUserId,
      expected_version: detail.record.version,
      comment: comment || undefined,
      attachments: attachments && attachments.length ? attachments : undefined,
    });
    if (r.code === 0 && r.data) {
      showToast(`${action} 成功 → ${(r.data as any).new_status || ''}`);
      setDetailId(null);
      setRefreshTick((x) => x + 1);
      setTimeout(refresh, 100);
    } else {
      showToast(r.message || '操作失败', false);
      setTimeout(() => {
        api.recordDetail(id, { role: curRole, user_id: curUserId }).then((rd) => rd.data && setDetail(rd.data as RecordDetail));
      }, 200);
    }
  };

  const batchAction = async (action: string, comment?: string) => {
    if (selectedIds.size === 0) { showToast('请先选择记录', false); return; }
    const r = await api.batchAction({
      operator_id: curUserId,
      record_ids: Array.from(selectedIds), action,
      comment: comment || undefined,
    });
    if (r.data) {
      setBatchResults((r.data as any).results);
      setShowBatch(false);
      setSelectedIds(new Set());
      setTimeout(() => { setRefreshTick((x) => x + 1); refresh(); }, 200);
    } else {
      showToast(r.message || '批量操作失败', false);
    }
  };

  const batchOverduePush = async () => {
    const odIds = records.filter((x) => x.record.status === 'OVERDUE').map((x) => x.record.id);
    if (odIds.length === 0) { showToast('没有逾期记录可推进', false); return; }
    const r = await api.batchOverduePush({ operator_id: curUserId, record_ids: odIds });
    if (r.data) {
      setBatchResults((r.data as any).results);
      setShowOverdueBatch(false);
      setTimeout(() => { setRefreshTick((x) => x + 1); refresh(); }, 200);
    }
  };

  const toggleSel = (id: string) => {
    setSelectedIds((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };

  const toggleAll = () => {
    const all = records.filter((r) => {
      const s = r.record.status;
      return (
        s === 'DRAFT' || s === 'RETURNED' ||
        s === 'PENDING_REVIEW' || s === 'RESUBMITTED' ||
        s === 'PENDING_APPROVAL' || s === 'OVERDUE'
      );
    }).map((x) => x.record.id);
    const allSelected = all.every((i) => selectedIds.has(i));
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(all));
  };

  return (
    <div style={{
      minHeight: '100vh', background: '#f3f4f6',
      fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif',
    }}>
      <Header
        curUserId={curUserId} users={users} roles={roles}
        onUser={setCurUserId} tab={tab} onTab={setTab} curUser={curUser}
      />
      <div style={{ padding: '16px 24px' }}>
        <StatsPanel stats={stats} role={curRole} />
        {tab === 'records' ? (
          <RecordsView
            records={records} total={total} warnings={warnings}
            loading={loading} curRole={curRole} curUserId={curUserId}
            onOpen={(id: string) => setDetailId(id)}
            selectedIds={selectedIds} toggleSel={toggleSel} toggleAll={toggleAll}
            filterStatus={filterStatus} setFilterStatus={setFilterStatus}
            filterKeyword={filterKeyword} setFilterKeyword={setFilterKeyword}
            filterWarn={filterWarn} setFilterWarn={setFilterWarn}
            onRefresh={refresh}
            onOpenBatch={() => setShowBatch(true)}
            onOpenCreate={() => setShowCreate(true)}
            onOpenOverdue={() => setShowOverdueBatch(true)}
          />
        ) : (
          <WarningsView warnings={warnings} onOpen={(id: string) => setDetailId(id)} />
        )}
      </div>
      {detail && (
        <DetailModal
          detail={detail} onClose={() => setDetailId(null)}
          curRole={curRole} curUserId={curUserId} curUser={curUser}
          onAction={doAction}
        />
      )}
      {showCreate && (
        <CreateModal
          onClose={() => setShowCreate(false)} curUserId={curUserId}
          onCreated={() => { setShowCreate(false); refresh(); }}
          showToast={showToast}
        />
      )}
      {showBatch && (
        <BatchModal
          selectedIds={selectedIds} records={records} curRole={curRole}
          onClose={() => setShowBatch(false)} onRun={batchAction}
        />
      )}
      {showOverdueBatch && (
        <OverduePushModal
          records={records} onClose={() => setShowOverdueBatch(false)}
          onRun={batchOverduePush} curRole={curRole}
        />
      )}
      {batchResults && (
        <BatchResultsModal
          results={batchResults} onClose={() => setBatchResults(null)}
        />
      )}
      {toast && (
        <div style={{
          position: 'fixed', top: 20, right: 20, padding: '12px 20px',
          background: toast.ok ? '#10b981' : '#dc2626', color: '#fff',
          borderRadius: 6, boxShadow: '0 4px 12px rgba(0,0,0,.15)', zIndex: 9999,
          fontSize: 13, fontWeight: 500,
        }}>{toast.msg}</div>
      )}
    </div>
  );
}
