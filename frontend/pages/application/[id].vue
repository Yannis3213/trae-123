<template>
  <div v-if="app">
    <div class="actions-bar">
      <NuxtLink to="/" class="btn btn-outline">&larr; 返回列表</NuxtLink>
      <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
        <span :class="statusBadge(app.status)" style="font-size:14px;padding:4px 14px">{{ app.status_display }}</span>
        <span style="color:var(--gray-500);font-size:13px">版本: <b>v{{ app.version }}</b></span>
        <template v-if="app.duty_queue_type">
          <span class="pill pill-blue">队列: {{ queueLabel(app.duty_queue_type) }}</span>
        </template>
        <span v-if="app.is_overdue" class="pill pill-danger">逾期{{ app.overdue_days }}天</span>
        <span v-if="app.has_conflict" class="pill pill-warning">台账冲突</span>
        <span v-if="app.unresolved_exceptions > 0" class="pill pill-material">{{ app.unresolved_exceptions }}个异常</span>
      </div>
    </div>

    <div v-if="deadlineLine" class="card deadline-card" :class="{'deadline-overdue': app.is_overdue}">
      <div class="deadline-line">
        <span v-if="app.status==='pending_correction' && app.deadline_correction">
          📅 补正时限: <b>{{ formatTime(app.deadline_correction) }}</b>
          <span class="deadline-relative">({{ relativeTime(app.deadline_correction) }})</span>
        </span>
        <span v-else-if="app.status==='under_review' && app.deadline_review">
          📅 审核时限: <b>{{ formatTime(app.deadline_review) }}</b>
          <span class="deadline-relative">({{ relativeTime(app.deadline_review) }})</span>
        </span>
        <span v-else-if="app.status==='under_review' && app.deadline_approval">
          📅 复核时限: <b>{{ formatTime(app.deadline_approval) }}</b>
          <span class="deadline-relative">({{ relativeTime(app.deadline_approval) }})</span>
        </span>
        <span v-else-if="app.completed_at">
          ✅ 办结时间: <b>{{ formatTime(app.completed_at) }}</b>
          <span v-if="app.last_approved_by_name" class="deadline-relative">by {{ app.last_approved_by_name }}</span>
        </span>
        <span v-else>⏳ 暂无限时要求</span>
      </div>
    </div>

    <div class="tabs">
      <div class="tab" :class="{ active: activeTab === 'basic' }" @click="activeTab = 'basic'">展期申请</div>
      <div class="tab" :class="{ active: activeTab === 'calc' }" @click="activeTab = 'calc'">还款测算</div>
      <div class="tab" :class="{ active: activeTab === 'approval' }" @click="activeTab = 'approval'">审批操作</div>
      <div class="tab" :class="{ active: activeTab === 'attachments' }" @click="activeTab = 'attachments'">附件材料</div>
      <div class="tab" :class="{ active: activeTab === 'logs' }" @click="activeTab = 'logs'">处理记录</div>
      <div class="tab" :class="{ active: activeTab === 'conflicts' }" @click="loadConflicts(); activeTab='conflicts'">
        冲突 <span v-if="conflictCount > 0" class="badge badge-danger" style="margin-left:4px">{{ conflictCount }}</span>
      </div>
      <div class="tab" :class="{ active: activeTab === 'ledger' }" @click="loadLedgerDiffs(); activeTab='ledger'">
        差异 <span v-if="ledgerDiffCount > 0" class="badge badge-pending" style="margin-left:4px">{{ ledgerDiffCount }}</span>
      </div>
      <div class="tab" :class="{ active: activeTab === 'exceptions' }" @click="activeTab = 'exceptions'">
        异常 <span v-if="app.unresolved_exceptions > 0" class="badge badge-danger" style="margin-left:4px">{{ app.unresolved_exceptions }}</span>
      </div>
    </div>

    <div v-if="activeTab === 'basic'" class="card">
      <h3 style="margin-bottom:16px">展期申请信息</h3>
      <div v-if="editMode">
        <div v-if="editError" class="alert alert-error">{{ editError }}</div>
        <div class="form-row">
          <div class="form-group"><label>借款人名称</label><input v-model="editForm.borrower_name" /></div>
          <div class="form-group"><label>借款人证件号</label><input v-model="editForm.borrower_id_no" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>贷款合同号</label><input v-model="editForm.loan_contract_no" /></div>
          <div class="form-group"><label>原贷款金额</label><input v-model.number="editForm.original_loan_amount" type="number" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>原到期日</label><input v-model="editForm.original_maturity_date" type="date" /></div>
          <div class="form-group"><label>展期月数</label><input v-model.number="editForm.extension_months" type="number" /></div>
        </div>
        <div class="form-group"><label>展期原因</label><textarea v-model="editForm.extension_reason" rows="3"></textarea></div>
        <div class="form-group"><label>还款计划</label><textarea v-model="editForm.repayment_plan" rows="3"></textarea></div>
        <div class="form-group"><label>离线台账引用</label><input v-model="editForm.offline_ledger_ref" /></div>
        <div style="display:flex;gap:12px;margin-top:16px">
          <button class="btn btn-primary" @click="handleSave" :disabled="saveLoading">{{ saveLoading ? '保存中...' : '保存' }}</button>
          <button class="btn btn-outline" @click="editMode = false">取消</button>
        </div>
      </div>
      <div v-else>
        <div class="info-grid">
          <div class="info-item"><span class="info-label">申请编号</span><span class="info-value">{{ app.application_no }}</span></div>
          <div class="info-item"><span class="info-label">借款人</span><span class="info-value">{{ app.borrower_name }}</span></div>
          <div class="info-item"><span class="info-label">证件号</span><span class="info-value">{{ app.borrower_id_no }}</span></div>
          <div class="info-item"><span class="info-label">合同编号</span><span class="info-value">{{ app.loan_contract_no }}</span></div>
          <div class="info-item"><span class="info-label">贷款金额</span><span class="info-value">{{ formatAmount(app.original_loan_amount) }}</span></div>
          <div class="info-item"><span class="info-label">原到期日</span><span class="info-value">{{ app.original_maturity_date || '-' }}</span></div>
          <div class="info-item"><span class="info-label">展期月数</span><span class="info-value">{{ app.extension_months }}个月</span></div>
          <div class="info-item"><span class="info-label">展期原因</span><span class="info-value">{{ app.extension_reason || '-' }}</span></div>
          <div class="info-item"><span class="info-label">还款计划</span><span class="info-value">{{ app.repayment_plan || '-' }}</span></div>
          <div class="info-item"><span class="info-label">离线台账</span><span class="info-value">{{ app.offline_ledger_ref || '-' }}</span></div>
          <div class="info-item"><span class="info-label">导入批次</span><span class="info-value">{{ app.import_batch_no || '手动创建' }}</span></div>
          <div class="info-item"><span class="info-label">创建人</span><span class="info-value">{{ app.created_by_name }}</span></div>
          <div class="info-item"><span class="info-label">当前处理人</span><span class="info-value">{{ app.current_handler_name || '-' }}</span></div>
          <div class="info-item"><span class="info-label">最后通过</span><span class="info-value">{{ app.last_approved_by_name || '-' }}</span></div>
        </div>
        <div v-if="app.offline_ledger_snapshot && Object.keys(app.offline_ledger_snapshot).length" class="info-grid json-grid" style="margin-top:12px">
          <div class="info-item full">
            <span class="info-label">离线台账快照</span>
            <span class="info-value mono">{{ JSON.stringify(app.offline_ledger_snapshot, null, 2) }}</span>
          </div>
        </div>
        <button class="btn btn-outline" style="margin-top:16px" @click="startEdit" v-if="canEdit">编辑</button>
      </div>
    </div>

    <div v-if="activeTab === 'calc'" class="card">
      <h3 style="margin-bottom:16px">还款测算</h3>
      <div class="form-row">
        <div class="form-group"><label>原贷款金额</label><input :value="app.original_loan_amount" disabled /></div>
        <div class="form-group"><label>原到期日</label><input :value="app.original_maturity_date" disabled /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>展期月数</label><input v-model.number="calcMonths" type="number" /></div>
        <div class="form-group"><label>年利率(%)</label><input v-model.number="calcRate" type="number" step="0.1" /></div>
      </div>
      <button class="btn btn-primary" @click="handleCalc" style="margin-top:8px">测算</button>
      <div v-if="calcResult" class="calc-result card" style="margin-top:16px;background:var(--primary-light)">
        <div class="calc-row"><span>原贷款本金</span><span>{{ formatAmount(calcResult.original_principal) }}</span></div>
        <div class="calc-row"><span>展期后到期日</span><span>{{ calcResult.extended_maturity_date }}</span></div>
        <div class="calc-row"><span>展期月数</span><span>{{ calcResult.extension_months }}个月</span></div>
        <div class="calc-row"><span>预估利息</span><span>{{ formatAmount(calcResult.estimated_interest) }}</span></div>
        <div class="calc-row" style="font-weight:700;font-size:16px"><span>预计还款总额</span><span style="color:var(--primary)">{{ formatAmount(calcResult.total_repayment) }}</span></div>
      </div>
    </div>

    <div v-if="activeTab === 'approval'" class="card">
      <h3 style="margin-bottom:16px">审批操作</h3>

      <div v-if="workflowErrorBlock" class="workflow-error">
        <h4><span class="badge badge-danger">操作被拒</span> {{ workflowErrorBlock.detail }}</h4>
        <div v-if="workflowErrorBlock.check && (workflowErrorBlock.check.submitted_version || workflowErrorBlock.check.submitted_status || workflowErrorBlock.check.actual_version || workflowErrorBlock.check.actual_status)" class="snap-bar">
          <span class="snap-label">📸 快照</span>
          <span class="snap-kv" :class="{'snap-diff': workflowErrorBlock.check.submitted_version && workflowErrorBlock.check.actual_version && workflowErrorBlock.check.submitted_version !== workflowErrorBlock.check.actual_version}">
            页面 v{{ workflowErrorBlock.check.submitted_version || '?' }}
            <template v-if="workflowErrorBlock.check.actual_version"> → 实际 v{{ workflowErrorBlock.check.actual_version }}</template>
          </span>
          <span class="snap-kv" :class="{'snap-diff': workflowErrorBlock.check.submitted_status && workflowErrorBlock.check.actual_status && workflowErrorBlock.check.submitted_status !== workflowErrorBlock.check.actual_status}">
            页面「{{ workflowErrorBlock.check.submitted_status || '?' }}」
            <template v-if="workflowErrorBlock.check.actual_status"> → 实际「{{ workflowErrorBlock.check.actual_status }}」</template>
          </span>
          <span v-if="(workflowErrorBlock.check.submitted_version && workflowErrorBlock.check.actual_version && workflowErrorBlock.check.submitted_version !== workflowErrorBlock.check.actual_version) || (workflowErrorBlock.check.submitted_status && workflowErrorBlock.check.actual_status && workflowErrorBlock.check.submitted_status !== workflowErrorBlock.check.actual_status)" class="pill pill-mini pill-danger snap-conflict">⚠️ 版本/状态冲突</span>
        </div>
        <div v-if="(workflowErrorBlock.material_errors || []).length" class="err-group err-material">
          <span class="err-label">材料问题:</span>
          <ul><li v-for="(e, i) in workflowErrorBlock.material_errors" :key="i">{{ e.detail || e }}</li></ul>
        </div>
        <div v-if="(workflowErrorBlock.permission_errors || []).length" class="err-group err-permission">
          <span class="err-label">权限问题:</span>
          <ul><li v-for="(e, i) in workflowErrorBlock.permission_errors" :key="i">{{ e.detail || e }}</li></ul>
        </div>
        <div v-if="(workflowErrorBlock.time_limit_errors || []).length" class="err-group err-timelimit">
          <span class="err-label">时限问题:</span>
          <ul><li v-for="(e, i) in workflowErrorBlock.time_limit_errors" :key="i">{{ e.detail || e }}</li></ul>
        </div>
        <div v-if="(workflowErrorBlock.status_errors || []).length" class="err-group err-status">
          <span class="err-label">状态问题:</span>
          <ul><li v-for="(e, i) in workflowErrorBlock.status_errors" :key="i">{{ e.detail || e }}</li></ul>
        </div>
      </div>

      <div v-if="!backendActions.length" class="alert alert-info">当前角色在当前状态下无可用操作</div>
      <div v-else class="action-buttons">
        <div v-for="act in backendActions" :key="act.action" class="action-card">
          <div class="action-head">
            <div>
              <b>{{ act.label }}</b>
              <div style="font-size:12px;color:#6b7280;margin-top:2px">{{ act.description }}</div>
            </div>
            <div style="display:flex;gap:6px">
              <button class="btn btn-outline btn-sm" @click="runPrecheck(act)">先预检</button>
              <button class="btn btn-primary btn-sm" @click="executeAction(act)">{{ act.label }}</button>
            </div>
          </div>
        </div>
      </div>

      <div class="form-group" style="margin-top:16px">
        <label>审批备注</label>
        <textarea v-model="workflowRemark" rows="3" placeholder="请输入审批意见"></textarea>
      </div>
      <div class="form-group">
        <label>当前提交版本: v{{ app.version }} (务必与后端同步，否则会被版本锁拦截)</label>
      </div>
    </div>

    <div v-if="activeTab === 'attachments'" class="card">
      <h3 style="margin-bottom:16px">附件材料 ({{ attachments.length }})</h3>
      <div style="display:flex;gap:12px;margin-bottom:16px;flex-wrap:wrap" v-if="canEdit">
        <input v-model="newAtt.fileName" placeholder="文件名" style="flex:1;min-width:200px" />
        <select v-model="newAtt.fileType" style="width:100px">
          <option value="pdf">PDF</option>
          <option value="xlsx">Excel</option>
          <option value="docx">Word</option>
          <option value="jpg">图片</option>
          <option value="other">其他</option>
        </select>
        <select v-model="newAtt.evidenceType" style="width:140px">
          <option value="">非证据</option>
          <option value="loan_contract">贷款合同</option>
          <option value="repayment_plan">还款计划</option>
          <option value="borrower_statement">借款人声明</option>
        </select>
        <input v-model="newAtt.description" placeholder="描述" style="flex:1;min-width:200px" />
        <label style="display:flex;align-items:center;gap:4px;font-size:13px">
          <input type="checkbox" v-model="newAtt.isEvidence" /> 证据材料
        </label>
        <button class="btn btn-primary btn-sm" @click="handleAddAttachment">添加</button>
      </div>
      <div v-if="attachments.length > 0" class="attach-grid">
        <div v-for="a in attachments" :key="a.id" class="attach-card">
          <div class="attach-head">
            <span class="attach-icon">{{ fileIcon(a.file_type) }}</span>
            <div class="attach-meta">
              <div class="attach-name">{{ a.file_name }}</div>
              <div class="attach-sub">{{ (a.file_size / 1024).toFixed(1) }}KB · {{ a.uploaded_by_name }} · {{ formatTime(a.uploaded_at) }}</div>
            </div>
          </div>
          <div class="attach-tags">
            <span v-if="a.is_evidence" class="tag tag-evidence">证据</span>
            <span v-if="a.evidence_type" class="tag tag-type">{{ evidenceLabel(a.evidence_type) }}</span>
            <span v-if="a.description" class="tag tag-desc">{{ a.description }}</span>
            <span v-if="a.content_hash" class="tag tag-hash" :title="a.content_hash">#{{ a.content_hash.slice(0, 8) }}</span>
          </div>
          <button v-if="canEdit" class="btn btn-danger btn-xs" style="margin-top:8px" @click="handleDeleteAttachment(a.id)">删除</button>
        </div>
      </div>
      <div v-else class="empty-state">暂无附件</div>
    </div>

    <div v-if="activeTab === 'logs'" class="card">
      <h3 style="margin-bottom:16px">处理记录</h3>
      <div v-if="records.length > 0">
        <div v-for="r in records" :key="r.id" class="log-item log-enhanced">
          <div class="log-row">
            <span class="log-time">{{ formatTime(r.created_at) }}</span>
            <span class="pill pill-mini pill-blue">{{ actionLabel(r.action) || r.action }}</span>
            <span v-if="r.retry_of_id" class="pill pill-mini pill-warning">🔁 重试 #{{ r.retry_of_id }}</span>
            <span class="log-user">{{ r.operator_name }}</span>
            <span style="color:var(--gray-400)">({{ roleLabel(r.operator_role) }})</span>
            <span v-if="r.version_before !== undefined" class="pill pill-mini pill-blue">v{{ r.version_before }}→v{{ r.version_after }}</span>
          </div>
          <div v-if="r.submitted_version || r.submitted_status || r.actual_version || r.actual_status" class="snap-bar" style="margin-top:6px">
            <span class="snap-label">📸 快照</span>
            <span class="snap-kv" :class="{'snap-diff': r.submitted_version && r.actual_version && r.submitted_version !== r.actual_version}">
              页面 v{{ r.submitted_version || '?' }}
              <template v-if="r.actual_version"> → 实际 v{{ r.actual_version }}</template>
            </span>
            <span class="snap-kv" :class="{'snap-diff': r.submitted_status && r.actual_status && r.submitted_status !== r.actual_status}">
              页面「{{ r.submitted_status || '?' }}」
              <template v-if="r.actual_status"> → 实际「{{ r.actual_status }}」</template>
            </span>
            <span v-if="(r.submitted_version && r.actual_version && r.submitted_version !== r.actual_version) || (r.submitted_status && r.actual_status && r.submitted_status !== r.actual_status)" class="pill pill-mini pill-danger snap-conflict">⚠️ 版本/状态冲突</span>
          </div>
          <div v-if="r.from_status" class="log-row log-row-2">
            <span class="badge" :class="statusBadge(r.from_status)" style="font-size:11px">{{ statusLabel(r.from_status) }}</span>
            <span style="color:#9ca3af;margin:0 4px">&rarr;</span>
            <span class="badge" :class="statusBadge(r.to_status)" style="font-size:11px">{{ statusLabel(r.to_status) }}</span>
            <template v-if="r.previous_handler_name || r.next_handler_name">
              <span style="margin-left:12px;color:#6b7280;font-size:12px">
                处理人: {{ r.previous_handler_name || '(无)' }} &rarr; {{ r.next_handler_name || '(无)' }}
              </span>
            </template>
          </div>
          <div v-if="r.remark" class="log-remark">{{ r.remark }}</div>
          <div v-if="(r.check_items_passed && Object.keys(r.check_items_passed).length) || (r.check_items_failed && Object.keys(r.check_items_failed).length)" class="log-checks">
            <span v-if="(r.check_items_passed && Object.keys(r.check_items_passed).length)" class="log-checks-block">
              <b class="text-success">✓通过:</b>
              <span v-for="(v, k) in (r.check_items_passed || {})" :key="'p'+k" class="check-chip ok">
                {{ checkLabel(k as string) }}
              </span>
            </span>
            <span v-if="(r.check_items_failed && Object.keys(r.check_items_failed).length)" class="log-checks-block">
              <b class="text-danger">✗失败:</b>
              <span v-for="(v, k) in (r.check_items_failed || {})" :key="'f'+k" class="check-chip fail" :title="v as string">
                {{ checkLabel(k as string) }}
              </span>
            </span>
          </div>
        </div>
      </div>
      <div v-else class="empty-state">暂无记录</div>

      <h4 style="margin-top:24px;margin-bottom:12px">审计备注</h4>
      <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap">
        <select v-model="newNoteType" style="width:100px">
          <option value="info">信息</option>
          <option value="review">审核</option>
          <option value="approval">审批</option>
          <option value="warning">警告</option>
        </select>
        <input v-model="newNoteContent" placeholder="输入审计备注" style="flex:1;min-width:260px" @keyup.enter="handleAddNote" />
        <button class="btn btn-primary btn-sm" @click="handleAddNote">添加</button>
      </div>
      <div v-if="notes.length > 0">
        <div v-for="n in notes" :key="n.id" class="log-item">
          <span class="log-time">{{ formatTime(n.created_at) }}</span>
          <span :class="n.note_type === 'warning' ? 'badge badge-danger' : 'badge badge-review'" style="font-size:11px">{{ n.note_type }}</span>
          <span v-if="n.action" class="pill pill-mini pill-blue">{{ actionLabel(n.action) || n.action }}</span>
          <span v-if="n.retry_of_id" class="pill pill-mini pill-warning">🔁 重试 #{{ n.retry_of_id }}</span>
          <span v-if="n.version_tag" class="pill pill-mini pill-blue">v{{ n.version_tag }}</span>
          <span class="log-user" style="margin-left:4px">{{ n.author_name }}</span>
          <span style="margin-left:8px">{{ n.content }}</span>
        </div>
      </div>
      <div v-else class="empty-state" style="padding:16px">暂无审计备注</div>
    </div>

    <div v-if="activeTab === 'conflicts'" class="card">
      <h3 style="margin-bottom:16px">线上线下冲突记录 ({{ conflicts.length }})</h3>
      <div v-if="conflicts.length === 0" class="empty-state">暂无冲突记录</div>
      <div v-else class="conflict-list">
        <div v-for="c in conflicts" :key="c.id" class="conflict-card" :class="{'resolved': c.resolved}">
          <div class="conflict-head">
            <span :class="conflictBadge(c.conflict_type)">{{ c.conflict_type_display }}</span>
            <b style="margin-left:8px">{{ c.application_no }}</b>
            <span v-if="c.resolved" class="badge badge-completed" style="margin-left:auto">已解决</span>
            <span v-else class="badge badge-danger" style="margin-left:auto">未解决</span>
          </div>
          <div class="conflict-meta">
            <div>离线台账: <b>{{ c.offline_ledger_ref || '-' }}</b></div>
            <div v-if="c.import_batch_no">批次: {{ c.import_batch_no }}</div>
            <div v-if="c.diff_fields?.length">差异字段: <code>{{ c.diff_fields.join(', ') }}</code></div>
          </div>
          <div v-if="Object.keys(c.offline_snapshot || {}).length" class="conflict-diff">
            <div class="diff-side">
              <div class="diff-title">离线值</div>
              <pre>{{ JSON.stringify(c.offline_snapshot, null, 2) }}</pre>
            </div>
            <div class="diff-arrow">↔</div>
            <div class="diff-side">
              <div class="diff-title">线上值</div>
              <pre>{{ JSON.stringify(c.online_snapshot, null, 2) }}</pre>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="activeTab === 'ledger'" class="card">
      <h3 style="margin-bottom:16px">台账差异明细 ({{ ledgerDiffs.length }})</h3>
      <div v-if="ledgerDiffs.length === 0" class="empty-state">暂无台账差异记录</div>
      <table v-else>
        <thead>
          <tr>
            <th>字段</th>
            <th>离线台账值</th>
            <th>线上系统值</th>
            <th>严重程度</th>
            <th>状态</th>
            <th>时间</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="d in ledgerDiffs" :key="d.id">
            <td><code>{{ d.field_name }}</code></td>
            <td style="background:#fef3c7">{{ d.offline_value }}</td>
            <td style="background:#dbeafe">{{ d.online_value }}</td>
            <td>
              <span :class="d.severity === 'error' ? 'badge badge-danger' : 'badge badge-pending'">
                {{ d.severity === 'error' ? '严重' : '提醒' }}
              </span>
            </td>
            <td>
              <span :class="d.resolved ? 'badge badge-completed' : 'badge badge-review'">
                {{ d.resolved ? '已解决' : '待处理' }}
              </span>
            </td>
            <td>{{ formatTime(d.created_at) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="activeTab === 'exceptions'" class="card">
      <h3 style="margin-bottom:16px">异常记录</h3>
      <div v-if="exceptions.length > 0">
        <div v-for="e in exceptions" :key="e.id" class="exception-card">
          <div class="exception-head">
            <span :class="exceptionBadge(e.exception_type)">{{ e.exception_type_display }}</span>
            <span class="exception-detail">{{ e.detail }}</span>
            <span v-if="e.is_resolved" class="badge badge-completed" style="margin-left:auto">已解决</span>
            <span v-else class="badge badge-danger" style="margin-left:auto">未解决</span>
          </div>
          <div v-if="e.field_name" class="exception-meta">
            异常字段: <code>{{ e.field_name }}</code>
            <span v-if="e.check_value && Object.keys(e.check_value).length" style="margin-left:12px">
              校验上下文: <code>{{ JSON.stringify(e.check_value) }}</code>
            </span>
          </div>
          <div v-if="e.is_resolved" class="exception-meta text-success">
            解决人: {{ e.resolved_by_name }} · {{ formatTime(e.resolved_at) }}
          </div>
          <button v-if="!e.is_resolved && canEdit" class="btn btn-success btn-xs" style="margin-top:8px" @click="handleResolveException(e.id)">标记已解决</button>
        </div>
      </div>
      <div v-else class="empty-state">暂无异常</div>
    </div>

    <div v-if="showPrecheckModal" class="modal-overlay" @click.self="showPrecheckModal = false">
      <div class="modal-content">
        <h3>6 维预检 · {{ precheckAction?.label }} · {{ app.application_no }}</h3>
        <div v-if="precheckResult" class="precheck-modal">
          <div class="precheck-grid">
            <div class="precheck-cell" :class="precheckResult.handler ? 'ok' : 'fail'">
              <div class="precheck-cell-title">处理人</div>
              <div class="precheck-cell-status">{{ precheckResult.handler ? '✅通过' : '❌不通过' }}</div>
              <div v-if="precheckResult.handler_detail" class="precheck-cell-detail">{{ precheckResult.handler_detail }}</div>
            </div>
            <div class="precheck-cell" :class="precheckResult.status ? 'ok' : 'fail'">
              <div class="precheck-cell-title">状态</div>
              <div class="precheck-cell-status">{{ precheckResult.status ? '✅通过' : '❌不通过' }}</div>
              <div v-if="precheckResult.status_detail" class="precheck-cell-detail">{{ precheckResult.status_detail }}</div>
            </div>
            <div class="precheck-cell" :class="precheckResult.version ? 'ok' : 'fail'">
              <div class="precheck-cell-title">版本</div>
              <div class="precheck-cell-status">{{ precheckResult.version ? '✅通过' : '❌不通过' }}</div>
              <div v-if="precheckResult.version_detail" class="precheck-cell-detail">{{ precheckResult.version_detail }}</div>
            </div>
            <div class="precheck-cell" :class="precheckResult.evidence ? 'ok' : 'fail'">
              <div class="precheck-cell-title">证据</div>
              <div class="precheck-cell-status">{{ precheckResult.evidence ? '✅通过' : '❌不通过' }}</div>
              <div v-if="precheckResult.evidence_detail" class="precheck-cell-detail">{{ precheckResult.evidence_detail }}</div>
            </div>
            <div class="precheck-cell" :class="precheckResult.time_limit ? 'ok' : 'fail'">
              <div class="precheck-cell-title">时限</div>
              <div class="precheck-cell-status">{{ precheckResult.time_limit ? '✅通过' : '❌不通过' }}</div>
              <div v-if="precheckResult.time_limit_detail" class="precheck-cell-detail">{{ precheckResult.time_limit_detail }}</div>
            </div>
            <div class="precheck-cell" :class="precheckResult.ledger ? 'ok' : 'fail'">
              <div class="precheck-cell-title">台账冲突</div>
              <div class="precheck-cell-status">{{ precheckResult.ledger ? '✅通过' : '❌不通过' }}</div>
              <div v-if="precheckResult.ledger_detail" class="precheck-cell-detail">{{ precheckResult.ledger_detail }}</div>
            </div>
          </div>
          <div class="precheck-summary">
            <div v-if="allPrecheckPass" class="alert alert-success">✨ 全部6项校验通过，可以安全执行</div>
            <div v-else class="alert alert-error">⚠️ 存在未通过项，执行会被拒绝</div>
          </div>
        </div>
        <div style="display:flex;gap:12px;justify-content:flex-end;margin-top:20px">
          <button class="btn btn-outline" @click="showPrecheckModal = false">关闭</button>
          <button class="btn btn-primary" :disabled="!allPrecheckPass" @click="closeAndExecute">确认执行</button>
        </div>
      </div>
    </div>
  </div>
  <div v-else class="empty-state">
    <p>加载中...</p>
  </div>
</template>

<script setup lang="ts">
const auth = useAuth()
const api = useApi()
const route = useRoute()
const router = useRouter()

const appId = computed(() => Number(route.params.id))
const app = ref<any>(null)
const activeTab = ref('basic')

const editMode = ref(false)
const editForm = reactive<any>({})
const editError = ref('')
const saveLoading = ref(false)

const calcMonths = ref(0)
const calcRate = ref(5.0)
const calcResult = ref<any>(null)

const attachments = ref<any[]>([])
const records = ref<any[]>([])
const notes = ref<any[]>([])
const exceptions = ref<any[]>([])
const conflicts = ref<any[]>([])
const ledgerDiffs = ref<any[]>([])

const conflictCount = ref(0)
const ledgerDiffCount = ref(0)

const newAtt = reactive({ fileName: '', fileType: 'pdf', evidenceType: '', description: '', isEvidence: false })
const newNoteType = ref('info')
const newNoteContent = ref('')

const workflowRemark = ref('')
const workflowErrorBlock = ref<any>(null)

const showPrecheckModal = ref(false)
const precheckAction = ref<any>(null)
const precheckResult = ref<any>(null)
const precheckLoading = ref(false)

const deadlineLine = computed(() =>
  (app.value?.status === 'pending_correction' && app.value?.deadline_correction) ||
  (app.value?.status === 'under_review' && (app.value?.deadline_review || app.value?.deadline_approval)) ||
  app.value?.completed_at
)

const allPrecheckPass = computed(() => {
  const r = precheckResult.value
  if (!r) return false
  return r.handler && r.status && r.version && r.evidence && r.time_limit && r.ledger
})

const canEdit = computed(() => {
  const role = auth.value.user?.role
  return ['credit_officer', 'review_supervisor'].includes(role) && app.value?.status !== 'completed'
})

const backendActions = computed(() => {
  return (app.value?.available_actions || []) as any[]
})

const statusBadge = (status: string) => {
  if (status === 'pending_correction') return 'badge badge-pending'
  if (status === 'under_review') return 'badge badge-review'
  if (status === 'completed') return 'badge badge-completed'
  return 'badge'
}
const conflictBadge = (t: string) => {
  if (t === 'offline_online') return 'badge badge-review'
  if (t === 'duplicate_ledger') return 'badge badge-danger'
  if (t === 'overwrite') return 'badge badge-pending'
  if (t === 'version') return 'badge badge-warning'
  return 'badge'
}
const exceptionBadge = (t: string) => {
  if (t === 'material') return 'badge badge-pending'
  if (t === 'permission') return 'badge badge-danger'
  if (t === 'time_limit') return 'badge badge-review'
  return 'badge badge-warning'
}
const formatAmount = (amount: number) => new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 }).format(amount || 0)
const formatTime = (t: string) => t ? new Date(t).toLocaleString('zh-CN') : '-'
const shortDate = (t: string) => t ? t.slice(0, 10) : ''
const relativeTime = (iso: string) => {
  if (!iso) return '-'
  const diffDay = Math.round((new Date(iso).getTime() - Date.now()) / (24 * 3600 * 1000))
  if (Math.abs(diffDay) === 0) return '今天到期'
  return diffDay > 0 ? `${diffDay}天后到期` : `逾期${Math.abs(diffDay)}天`
}
const queueLabel = (q: string) => ({ my_todo: '我的待办', my_done: '我的已办', role_todo: '岗位队列', overdue: '超时队列' } as any)[q] || q
const actionLabel = (a: string) => {
  const map: Record<string, string> = { submit: '提交', correct: '补正', review: '审核', approve: '复核', reject: '驳回', return_correction: '退回补正' }
  return map[a] || a
}
const roleLabel = (r: string) => ({ credit_officer: '信贷员', review_supervisor: '展期审核主管', review_manager: '小贷公司复核负责人' } as any)[r] || r
const statusLabel = (s: string) => ({ pending_correction: '待补正', under_review: '复核中', completed: '办结' } as any)[s] || s
const checkLabel = (k: string) => ({ handler: '处理人', status: '状态', version: '版本', evidence: '证据', time_limit: '时限', ledger: '台账', create: '创建', submit: '提交审核', correct: '保存补正', review: '审核', approve: '复核通过', reject: '驳回', return_correction: '退回补正' } as any)[k] || k
const evidenceLabel = (t: string) => ({ loan_contract: '贷款合同', repayment_plan: '还款计划', borrower_statement: '借款人声明' } as any)[t] || t
const fileIcon = (t: string) => ({ pdf: '📄', xlsx: '📊', docx: '📝', jpg: '🖼️', png: '🖼️' } as any)[t] || '📎'

const startEdit = () => {
  Object.assign(editForm, {
    borrower_name: app.value.borrower_name,
    borrower_id_no: app.value.borrower_id_no,
    loan_contract_no: app.value.loan_contract_no,
    original_loan_amount: app.value.original_loan_amount,
    original_maturity_date: app.value.original_maturity_date,
    extension_months: app.value.extension_months,
    extension_reason: app.value.extension_reason,
    repayment_plan: app.value.repayment_plan,
    offline_ledger_ref: app.value.offline_ledger_ref,
    version: app.value.version,
  })
  editMode.value = true
}

const handleSave = async () => {
  saveLoading.value = true
  editError.value = ''
  const { data, error } = await api.updateApplication(appId.value, { ...editForm, version: app.value.version })
  saveLoading.value = false
  if (error) { editError.value = error.detail || '保存失败'; return }
  app.value = data
  editMode.value = false
}

const handleCalc = async () => {
  const { data } = await api.calcRepayment({
    original_loan_amount: app.value.original_loan_amount,
    original_maturity_date: app.value.original_maturity_date,
    extension_months: calcMonths.value || app.value.extension_months,
    annual_rate: calcRate.value,
  })
  if (data) calcResult.value = data
}

const runPrecheck = async (act: any) => {
  precheckAction.value = act
  precheckLoading.value = true
  precheckResult.value = null
  showPrecheckModal.value = true
  const { data, error } = await api.precheckWorkflow(appId.value, act.action, app.value.version, app.value.status)
  precheckLoading.value = false
  if (error) { precheckResult.value = { handler: false, handler_detail: error.detail || '预检请求失败' }; return }
  precheckResult.value = data
}

const closeAndExecute = () => {
  const act = precheckAction.value
  showPrecheckModal.value = false
  if (act) executeAction(act)
}

const executeAction = async (act: any) => {
  workflowErrorBlock.value = null
  const { data, error } = await api.workflowAction(appId.value, {
    action: act.action,
    version: app.value.version,
    status: app.value.status,
    remark: workflowRemark.value,
  })
  if (error) {
    workflowErrorBlock.value = error
    workflowRemark.value = ''
    return
  }
  app.value = data
  workflowRemark.value = ''
  await Promise.all([loadRecords(), loadExceptions(), loadNotes()])
}

const handleAddAttachment = async () => {
  if (!newAtt.fileName) return
  await api.createAttachment(appId.value, {
    file_name: newAtt.fileName,
    file_type: newAtt.fileType,
    file_size: 1024,
    is_evidence: newAtt.isEvidence,
    evidence_type: newAtt.isEvidence ? newAtt.evidenceType : '',
    description: newAtt.description,
  })
  Object.assign(newAtt, { fileName: '', description: '', isEvidence: false, evidenceType: '' })
  await loadAttachments()
  await loadApp()
}

const handleDeleteAttachment = async (attId: number) => {
  await api.deleteAttachment(appId.value, attId)
  await loadAttachments()
  await loadApp()
}

const handleAddNote = async () => {
  if (!newNoteContent.value) return
  await api.createAuditNote(appId.value, {
    note_type: newNoteType.value,
    content: newNoteContent.value,
  })
  newNoteContent.value = ''
  await loadNotes()
}

const handleResolveException = async (exId: number) => {
  await api.resolveException(appId.value, exId)
  await loadExceptions()
  await loadApp()
}

const loadApp = async () => {
  const { data } = await api.getApplication(appId.value)
  if (data) {
    app.value = data
    conflictCount.value = data.has_conflict ? 1 : 0
    ledgerDiffCount.value = data.has_conflict ? 2 : 0
    calcMonths.value = data.extension_months
  }
}
const loadAttachments = async () => { const { data } = await api.listAttachments(appId.value); if (data) attachments.value = data }
const loadRecords = async () => { const { data } = await api.listRecords(appId.value); if (data) records.value = data }
const loadNotes = async () => { const { data } = await api.listAuditNotes(appId.value); if (data) notes.value = data }
const loadExceptions = async () => { const { data } = await api.listExceptions(appId.value); if (data) exceptions.value = data }
const loadConflicts = async () => { const { data } = await api.listConflicts(appId.value); if (data) { conflicts.value = data; conflictCount.value = data.length } }
const loadLedgerDiffs = async () => { const { data } = await api.listLedgerDiffs(appId.value); if (data) { ledgerDiffs.value = data; ledgerDiffCount.value = data.length } }

onMounted(async () => {
  if (!auth.value.isLoggedIn) { router.push('/login'); return }
  await loadApp()
  if (app.value) {
    await Promise.all([loadAttachments(), loadRecords(), loadNotes(), loadExceptions()])
  }
})
</script>

<style scoped>
.info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.info-grid.json-grid { grid-template-columns: 1fr; }
.info-item { display: flex; gap: 8px; align-items: flex-start; }
.info-item.full { flex-direction: column; }
.info-label { color: var(--gray-500); min-width: 80px; font-size: 13px; }
.info-value { color: var(--gray-800); font-size: 13px; flex: 1; word-break: break-all; }
.info-value.mono { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 12px; background: #f9fafb; padding: 8px; border-radius: 6px; white-space: pre-wrap; }
.calc-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid rgba(26,86,219,0.1); }
.action-buttons { display: flex; flex-direction: column; gap: 10px; }
.action-card { border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px; }
.action-card:hover { border-color: #c7d2fe; background: #fafbff; }
.action-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }

.pill { padding: 2px 8px; border-radius: 10px; font-size: 11px; font-weight: 500; }
.pill-danger { background: #fee2e2; color: #991b1b; }
.pill-warning { background: #fef3c7; color: #92400e; }
.pill-blue { background: #dbeafe; color: #1e40af; }
.pill-material { background: #e0f2fe; color: #075985; }
.pill-mini { padding: 1px 6px; font-size: 10px; }

.deadline-card { background: linear-gradient(90deg, #eff6ff, #f5f3ff); }
.deadline-card.deadline-overdue { background: linear-gradient(90deg, #fff1f2, #ffe4e6); }
.deadline-line { padding: 12px 16px; font-size: 13px; }
.deadline-relative { font-size: 12px; color: #6b7280; margin-left: 8px; }
.text-danger { color: #dc2626; font-weight: 500; }
.text-success { color: #16a34a; font-weight: 500; }

.attach-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 10px; }
.attach-card { border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px; }
.attach-head { display: flex; gap: 10px; align-items: center; }
.attach-icon { font-size: 28px; }
.attach-meta { flex: 1; min-width: 0; }
.attach-name { font-weight: 500; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.attach-sub { font-size: 11px; color: #6b7280; margin-top: 2px; }
.attach-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 8px; }
.tag { padding: 1px 8px; border-radius: 10px; font-size: 11px; font-weight: 500; }
.tag-evidence { background: #dcfce7; color: #166534; }
.tag-type { background: #e0f2fe; color: #075985; }
.tag-desc { background: #f3f4f6; color: #374151; }
.tag-hash { background: #fafafa; color: #9ca3af; font-family: monospace; }

.log-enhanced { padding: 14px; margin-bottom: 8px; background: #fafbff; border-left: 3px solid #c7d2fe; }
.log-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 13px; }
.log-row-2 { margin-top: 4px; font-size: 12px; }
.log-remark { margin: 6px 0 0 72px; font-size: 13px; background: #fff; padding: 6px 10px; border-radius: 6px; border: 1px solid #f3f4f6; }
.log-checks { margin-top: 8px; display: flex; flex-wrap: wrap; gap: 14px; padding: 8px; background: #fff; border-radius: 6px; font-size: 12px; }
.log-checks-block { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; }
.check-chip { padding: 1px 8px; border-radius: 10px; font-size: 11px; margin-right: 4px; }
.check-chip.ok { background: #dcfce7; color: #166534; }
.check-chip.fail { background: #fee2e2; color: #991b1b; }

.conflict-list { display: flex; flex-direction: column; gap: 12px; }
.conflict-card { border: 1px solid #fecaca; border-radius: 8px; padding: 14px; background: #fff7f7; }
.conflict-card.resolved { border-color: #bbf7d0; background: #f0fdf4; }
.conflict-head { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.conflict-meta { display: flex; flex-wrap: wrap; gap: 18px; margin-top: 8px; font-size: 12px; color: #6b7280; }
.conflict-meta code { background: #fff; padding: 1px 6px; border-radius: 4px; }
.conflict-diff { display: flex; gap: 10px; margin-top: 12px; align-items: stretch; }
.conflict-diff .diff-side { flex: 1; background: #fff; border: 1px solid #f3f4f6; border-radius: 6px; padding: 10px; overflow: hidden; }
.conflict-diff .diff-title { font-weight: 600; font-size: 12px; color: #6b7280; margin-bottom: 6px; }
.conflict-diff pre { font-family: ui-monospace, monospace; font-size: 11px; margin: 0; white-space: pre-wrap; word-break: break-all; }
.conflict-diff .diff-arrow { display: flex; align-items: center; font-size: 20px; color: #9ca3af; }

.exception-card { border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px; margin-bottom: 8px; }
.exception-head { display: flex; align-items: center; gap: 10px; font-size: 13px; flex-wrap: wrap; }
.exception-detail { flex: 1; min-width: 200px; }
.exception-meta { margin-top: 6px; font-size: 12px; color: #6b7280; }
.exception-meta code { background: #f9fafb; padding: 1px 6px; border-radius: 4px; margin: 0 4px; font-size: 11px; }

.workflow-error { background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 14px; margin-bottom: 16px; }
.workflow-error h4 { font-size: 13px; margin: 0 0 10px; }
.err-group { margin-top: 8px; padding: 8px 12px; border-radius: 6px; font-size: 12px; }
.err-group.err-material { background: #f0f9ff; border-left: 3px solid #0284c7; }
.err-group.err-permission { background: #faf5ff; border-left: 3px solid #9333ea; }
.err-group.err-timelimit { background: #fffbeb; border-left: 3px solid #d97706; }
.err-group.err-status { background: #fef2f2; border-left: 3px solid #dc2626; }
.err-label { font-weight: 600; margin-right: 8px; font-size: 12px; }
.err-group ul { margin: 4px 0 0; padding-left: 18px; }
.err-group li { margin-bottom: 2px; color: #374151; }

.precheck-modal .precheck-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; }
.precheck-cell { border: 1px solid #e5e7eb; border-radius: 8px; padding: 14px; text-align: center; }
.precheck-cell.ok { border-color: #bbf7d0; background: #f0fdf4; }
.precheck-cell.fail { border-color: #fecaca; background: #fff7f7; }
.precheck-cell-title { font-size: 13px; font-weight: 600; }
.precheck-cell-status { margin: 6px 0; font-weight: 700; font-size: 14px; }
.precheck-cell.ok .precheck-cell-status { color: #16a34a; }
.precheck-cell.fail .precheck-cell-status { color: #dc2626; }
.precheck-cell-detail { font-size: 11px; color: #6b7280; line-height: 1.4; }
.precheck-summary { margin-top: 14px; }

@media (max-width: 640px) {
  .precheck-modal .precheck-grid { grid-template-columns: 1fr 1fr; }
}

.snap-bar { margin-top: 8px; padding: 6px 10px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; font-size: 12px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.snap-label { font-weight: 600; color: #475569; }
.snap-kv { padding: 2px 8px; background: #fff; border: 1px solid #cbd5e1; border-radius: 4px; color: #334155; }
.snap-kv.snap-diff { border-color: #fca5a5; background: #fef2f2; color: #991b1b; font-weight: 600; }
.snap-conflict { margin-left: auto; }

.err-group { margin-top: 6px; padding: 6px 10px; border-radius: 6px; font-size: 12px; }
.err-group.err-material { background: #f0f9ff; border-left: 3px solid #0284c7; }
.err-group.err-permission { background: #faf5ff; border-left: 3px solid #9333ea; }
.err-group.err-timelimit { background: #fffbeb; border-left: 3px solid #d97706; }
.err-group.err-status { background: #fef2f2; border-left: 3px solid #dc2626; }
.err-label { font-weight: 600; margin-right: 6px; }
.err-group ul { margin: 2px 0 0; padding-left: 16px; }
.err-group li { color: #374151; margin-bottom: 1px; }
</style>
