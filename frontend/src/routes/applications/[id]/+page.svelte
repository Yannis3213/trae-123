<script>
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { user, toast } from '$lib/stores';
  import { api, formatDate, formatDateTime, formatAmount } from '$lib/api';
  import { onMount } from 'svelte';

  let app = null;
  let loading = true;
  let activeTab = 'info';
  let remark = '';
  let showActionModal = false;
  let currentAction = '';
  let actionRemark = '';

  let supplierData = {
    supplier_contact: '',
    supplier_phone: '',
    bank_name: '',
    bank_account: '',
    contract_no: '',
    settlement_items: '',
  };
  let supplierEditing = false;

  let invoiceData = {
    invoice_no: '',
    invoice_amount: null,
    invoice_date: null,
    invoice_type: '',
    mismatch_reason: '',
  };
  let invoiceEditing = false;

  let paymentData = {
    request_no: '',
    payee_name: '',
    payment_amount: null,
    payment_method: '',
    payment_date: null,
    evidence_complete: false,
  };
  let paymentEditing = false;

  $: appId = $page.params.id;

  onMount(() => {
    loadAll();
  });

  async function loadDetail() {
    loading = true;
    try {
      app = await api.get(`/applications/${appId}`);
      if (app.supplier_settlement) {
        supplierData = { ...app.supplier_settlement };
      }
      if (app.invoice_verification) {
        invoiceData = { ...app.invoice_verification };
      }
      if (app.payment_request) {
        paymentData = { ...app.payment_request };
      }
    } catch (err) {
      toast.error(err.message || '加载失败');
    } finally {
      loading = false;
    }
  }

  function openAction(action) {
    currentAction = action;
    if (action === 'process_complete') {
      actionRemark = '材料完整，办理结束，提交复核';
    } else if (action === 'accept') {
      actionRemark = '已接单，开始处理';
    } else if (action === 'approve') {
      actionRemark = '证据齐全，符合结算要求';
    } else {
      actionRemark = '';
    }
    showActionModal = true;
  }

  function closeAction() {
    showActionModal = false;
    currentAction = '';
    actionRemark = '';
  }

  async function confirmAction() {
    let status = '';
    if (currentAction === 'accept') status = 'accepted';
    else if (currentAction === 'process_complete') status = 'processed';
    else if (currentAction === 'approve') status = 'approved';
    else if (currentAction === 'material_missing') status = 'material_missing';
    else if (currentAction === 'return') status = 'returned';
    else if (currentAction === 'supplement') status = 'pending';

    if (!status) {
      closeAction();
      return;
    }

    try {
      const result = await api.put(`/applications/${appId}/status`, {
        status,
        remark: actionRemark,
        version: app.version,
      });
      toast.success('操作成功');
      app = result;
      closeAction();
      await loadAll();
    } catch (err) {
      if (err.status === 409) {
        toast.error('并发冲突：数据已被他人修改，请刷新后重试');
      } else {
        let detail = err.message || '操作失败';
        if (err.data?.missing_items?.length) {
          detail = `${detail}\n缺失项：${err.data.missing_items.join('、')}`;
        }
        if (err.data?.error) {
          detail = err.data.error + (err.data.missing_items?.length ? '\n缺失项：' + err.data.missing_items.join('、') : '');
        }
        toast.error(detail);
      }
      await loadAll();
    }
  }

  async function saveSupplier() {
    try {
      await api.put(`/supplier/${appId}`, supplierData);
      toast.success('供应商结算信息已保存');
      supplierEditing = false;
      await loadAll();
    } catch (err) {
      toast.error(err.message || '保存失败');
    }
  }

  async function verifySupplier() {
    try {
      await api.post(`/supplier/${appId}/verify`);
      toast.success('核对成功');
      await loadAll();
    } catch (err) {
      toast.error(err.message || '核对失败');
    }
  }

  async function saveInvoice() {
    try {
      await api.put(`/invoice/${appId}`, invoiceData);
      toast.success('发票核对信息已保存');
      invoiceEditing = false;
      await loadAll();
    } catch (err) {
      toast.error(err.message || '保存失败');
    }
  }

  async function verifyInvoice() {
    try {
      await api.post(`/invoice/${appId}/verify`, { remark: invoiceData.mismatch_reason });
      toast.success('发票核对成功');
      await loadAll();
    } catch (err) {
      toast.error(err.message || '核对失败');
    }
  }

  async function savePayment() {
    try {
      await api.put(`/payment/${appId}`, paymentData);
      toast.success('付款申请信息已保存');
      paymentEditing = false;
      await loadAll();
    } catch (err) {
      toast.error(err.message || '保存失败');
    }
  }

  async function approvePayment() {
    try {
      await api.post(`/payment/${appId}/approve`);
      toast.success('付款审批通过');
      await loadAll();
    } catch (err) {
      toast.error(err.message || '审批失败');
    }
  }

  function getStatusClass(status) {
    return `badge badge-${status}`;
  }

  const actionLabels = {
    accept: '接单',
    process_complete: '办理完成',
    approve: '验收通过',
    material_missing: '标记缺材料',
    return: '退回',
    supplement: '补正材料',
  };

  $: canAccept = $user?.role === 'guide_supervisor' && app?.status === 'pending';
  $: canProcess = $user?.role === 'guide_supervisor' && app?.status === 'accepted';
  $: canProcessComplete = $user?.role === 'guide_supervisor' && app?.status === 'accepted';
  $: canMarkMissing = $user?.role === 'guide_supervisor' && ['pending', 'accepted'].includes(app?.status);
  $: canReturn = $user?.role === 'guide_supervisor' && app?.status !== 'approved';
  $: canApprove = $user?.role === 'operation_head' && ['accepted', 'processed'].includes(app?.status);
  $: canSupplement = ($user?.role === 'guide_supervisor' || $user?.role === 'operation_specialist') && app?.status === 'material_missing';
  $: canSupplierEdit = ['supplier_settlement', 'operation_specialist', 'guide_supervisor'].includes($user?.role);
  $: canSupplierVerify = ['supplier_settlement', 'operation_head'].includes($user?.role);
  $: canInvoiceEdit = ['invoice_verification', 'operation_specialist', 'guide_supervisor'].includes($user?.role);
  $: canInvoiceVerify = ['invoice_verification', 'operation_head'].includes($user?.role);
  $: canPaymentEdit = ['payment_application', 'operation_specialist', 'guide_supervisor'].includes($user?.role);
  $: canPaymentApprove = ['payment_application', 'operation_head'].includes($user?.role);
  $: canUploadAttachment = app?.status !== 'approved';

  let attachments = [];
  let uploading = false;
  let fileInput = null;

  const tabs = [
    { id: 'info', label: '基本信息', icon: '📋' },
    { id: 'supplier', label: '供应商结算', icon: '🏢' },
    { id: 'invoice', label: '发票核对', icon: '🧾' },
    { id: 'payment', label: '付款申请', icon: '💰' },
    { id: 'attachments', label: '附件', icon: '📎' },
    { id: 'import', label: '导入批次', icon: '📥' },
    { id: 'logs', label: '处理轨迹', icon: '📜' },
  ];

  async function loadAttachments() {
    try {
      attachments = await api.get(`/applications/${appId}/attachments`);
    } catch (e) {
      attachments = [];
    }
  }

  function triggerUpload() {
    fileInput?.click();
  }

  async function handleFileChange(e) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    uploading = true;
    try {
      const formData = new FormData();
      formData.append('file', files[0]);
      await api.upload(`/applications/${appId}/attachments`, formData);
      toast.success('附件上传成功');
      fileInput.value = '';
      await loadAttachments();
      await loadDetail();
    } catch (err) {
      toast.error(err.message || '上传失败');
    } finally {
      uploading = false;
    }
  }

  async function deleteAttachment(attId) {
    if (!confirm('确定要删除该附件吗？')) return;
    try {
      await api.del(`/applications/${appId}/attachments/${attId}`);
      toast.success('删除成功');
      await loadAttachments();
      await loadDetail();
    } catch (err) {
      toast.error(err.message || '删除失败');
    }
  }

  async function loadAll() {
    await loadDetail();
    await loadAttachments();
  }
</script>

<div class="page-header">
  <div style="display: flex; align-items: center; gap: 12px;">
    <button on:click={() => goto('/applications')}>← 返回</button>
    <div>
      <h1 style="display: flex; align-items: center; gap: 12px;">
        {app?.application_no}
        {#if app}
          <span class={getStatusClass(app.status)}>{app.status_display}</span>
        {/if}
      </h1>
      {#if app?.audit_remark}
        <p style="color: var(--danger); font-size: 12px; margin-top: 4px;">
          ⚠️ 审计备注：{app.audit_remark}
        </p>
      {/if}
    </div>
  </div>

  <div style="display: flex; gap: 8px;">
    {#if canAccept}
      <button class="primary" on:click={() => openAction('accept')}>接单</button>
    {/if}
    {#if canProcessComplete}
      <button style="background: #7c3aed; color: white;" on:click={() => openAction('process_complete')}>办理完成</button>
    {/if}
    {#if canMarkMissing}
      <button class="warning" on:click={() => openAction('material_missing')}>标记缺材料</button>
    {/if}
    {#if canReturn}
      <button class="danger" on:click={() => openAction('return')}>退回</button>
    {/if}
    {#if canSupplement}
      <button class="warning" on:click={() => openAction('supplement')}>补正材料</button>
    {/if}
    {#if canApprove}
      <button class="success" on:click={() => openAction('approve')}>验收通过</button>
    {/if}
  </div>
</div>

{#if app?.is_overdue}
  <div class="supplement-banner" style="background: linear-gradient(135deg, #fce7f3 0%, #fbcfe8 100%); border-color: #ec4899;">
    <span class="text" style="color: #9d174d;">
      ⏰ 该申请单已超过截止日期（{formatDate(app.due_date)}），请尽快处理
    </span>
  </div>
{/if}

{#if app?.status === 'material_missing'}
  <div class="supplement-banner">
    <span class="text">
      📝 该申请单材料不齐全，<strong>补正入口已开启</strong>，补正后将返回待接单状态
    </span>
    {#if canSupplement}
      <button class="warning" on:click={() => openAction('supplement')}>立即补正</button>
    {/if}
  </div>
{/if}

{#if app?.has_concurrency_conflict}
  <div class="supplement-banner" style="background: linear-gradient(135deg, #fee2e2 0%, #fecaca 100%); border-color: #ef4444;">
    <span class="text" style="color: #991b1b;">
      ⚠️ 检测到并发冲突，数据可能已被修改，请刷新页面后再操作
    </span>
    <button class="danger" on:click={loadDetail}>刷新数据</button>
  </div>
{/if}

{#if loading}
  <div class="card" style="text-align: center; padding: 60px;">加载中...</div>
{:else if app}

  <div class="tabs">
    {#each tabs as tab}
      <div class="tab {activeTab === tab.id ? 'active' : ''}" on:click={() => activeTab = tab.id}>
        {tab.icon} {tab.label}
      </div>
    {/each}
  </div>

  {#if activeTab === 'info'}
    <div class="card">
      <div class="detail-section">
        <h3>基本信息</h3>
        <div class="info-grid">
          <div class="info-item">
            <span class="label">申请单号</span>
            <span class="value">{app.application_no}</span>
          </div>
          <div class="info-item">
            <span class="label">供应商名称</span>
            <span class="value">{app.supplier_name}</span>
          </div>
          <div class="info-item">
            <span class="label">团号</span>
            <span class="value">{app.travel_group_no || '-'}</span>
          </div>
          <div class="info-item">
            <span class="label">结算类型</span>
            <span class="value">{app.settlement_type}</span>
          </div>
          <div class="info-item">
            <span class="label">结算金额</span>
            <span class="value" style="color: var(--danger); font-size: 18px;">
              {app.currency} {formatAmount(app.total_amount)}
            </span>
          </div>
          <div class="info-item">
            <span class="label">当前状态</span>
            <span class="value">
              <span class={getStatusClass(app.status)}>{app.status_display}</span>
            </span>
          </div>
          <div class="info-item">
            <span class="label">截止日期</span>
            <span class="value">
              {formatDate(app.due_date)}
              {#if app.is_overdue}
                <span class="badge badge-overdue" style="margin-left: 6px;">已逾期</span>
              {/if}
            </span>
          </div>
          <div class="info-item">
            <span class="label">版本号</span>
            <span class="value">v{app.version}</span>
          </div>
        </div>
      </div>

      <div class="detail-section">
        <h3>责任追溯</h3>
        <div class="info-grid">
          <div class="info-item">
            <span class="label">初始队列 · 计调专员</span>
            <span class="value">{app.created_by || '-'}</span>
          </div>
          <div class="info-item">
            <span class="label">处理中段 · 导游主管</span>
            <span class="value">{app.guide_supervisor || '-'}</span>
          </div>
          <div class="info-item">
            <span class="label">最终意见 · 运营负责人</span>
            <span class="value">{app.operation_head || '-'}</span>
          </div>
          <div class="info-item">
            <span class="label">创建时间</span>
            <span class="value">{formatDateTime(app.created_at)}</span>
          </div>
        </div>
      </div>

      <div class="detail-section">
        <h3>备注</h3>
        <p style="color: var(--gray-700); line-height: 1.6;">
          {app.remark || '暂无备注'}
        </p>
      </div>

      {#if app.evidence_status}
        <div class="detail-section">
          <h3>
            证据完整性状态
            {#if app.evidence_status.complete}
              <span class="badge badge-approved" style="margin-left: 8px;">✅ 齐全</span>
            {:else}
              <span class="badge badge-material_missing" style="margin-left: 8px;">⚠️ 不齐全</span>
            {/if}
          </h3>
          <div class="info-grid">
            <div class="info-item">
              <span class="label">导游主管办理完成</span>
              <span class="value">
                {#if app.evidence_status.details?.process_complete}
                  <span style="color: var(--success);">✅ 已办理完成（责任人：{app.guide_supervisor || '-'}）</span>
                {:else}
                  <span style="color: var(--danger);">❌ 未办理完成</span>
                {/if}
              </span>
            </div>
            <div class="info-item">
              <span class="label">供应商结算核对</span>
              <span class="value">
                {#if app.evidence_status.details?.supplier_verified}
                  <span style="color: var(--success);">✅ 已核对（供应商结算岗）</span>
                {:else}
                  <span style="color: var(--danger);">❌ 未核对</span>
                {/if}
              </span>
            </div>
            <div class="info-item">
              <span class="label">发票核对</span>
              <span class="value">
                {#if app.evidence_status.details?.invoice_verified}
                  <span style="color: var(--success);">✅ 已核对（发票核对岗）</span>
                {:else}
                  <span style="color: var(--danger);">❌ 未核对</span>
                {/if}
              </span>
            </div>
            <div class="info-item">
              <span class="label">付款证据齐全</span>
              <span class="value">
                {#if app.evidence_status.details?.payment_evidence_complete}
                  <span style="color: var(--success);">✅ 齐全（付款申请岗确认）</span>
                {:else}
                  <span style="color: var(--danger);">❌ 不齐全</span>
                {/if}
              </span>
            </div>
            <div class="info-item">
              <span class="label">付款申请审批</span>
              <span class="value">
                {#if app.evidence_status.details?.payment_approved}
                  <span style="color: var(--success);">✅ 已审批（付款申请岗）</span>
                {:else}
                  <span style="color: var(--danger);">❌ 未审批</span>
                {/if}
              </span>
            </div>
          </div>
          {#if !app.evidence_status.complete && app.evidence_status.missing_items?.length > 0}
            <div style="margin-top: 12px; background: #fef3c7; padding: 10px 14px; border-radius: 6px; color: #92400e;">
              <strong>缺失项：</strong>
              <ul style="margin: 4px 0 0 20px;">
                {#each app.evidence_status.missing_items as item}
                  <li>{item}</li>
                {/each}
              </ul>
            </div>
          {/if}
        </div>
      {/if}
    </div>
  {/if}

  {#if activeTab === 'supplier'}
    <div class="card">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
        <h3 style="margin: 0;">供应商结算信息</h3>
        <div style="display: flex; gap: 8px;">
          {#if supplierEditing}
            <button on:click={() => { supplierEditing = false; supplierData = { ...app.supplier_settlement }; }}>
              取消
            </button>
            <button class="primary" on:click={saveSupplier}>保存</button>
          {:else if canSupplierEdit}
            <button on:click={() => supplierEditing = true}>编辑</button>
          {/if}
          {#if canSupplierVerify && !app.supplier_settlement?.verified}
            <button class="success" on:click={verifySupplier}>核对</button>
          {/if}
        </div>
      </div>

      {#if app.supplier_settlement?.verified}
        <div style="background: #d1fae5; color: #065f46; padding: 8px 12px; border-radius: 6px; margin-bottom: 16px;">
          ✅ 已核对 by {app.supplier_settlement.verified_by}
          （{formatDateTime(app.supplier_settlement.verified_at)}）
        </div>
      {/if}

      <div class="info-grid">
        <div class="info-item">
          <span class="label">供应商联系人</span>
          {#if supplierEditing}
            <input bind:value={supplierData.supplier_contact} />
          {:else}
            <span class="value">{app.supplier_settlement?.supplier_contact || '-'}</span>
          {/if}
        </div>
        <div class="info-item">
          <span class="label">联系电话</span>
          {#if supplierEditing}
            <input bind:value={supplierData.supplier_phone} />
          {:else}
            <span class="value">{app.supplier_settlement?.supplier_phone || '-'}</span>
          {/if}
        </div>
        <div class="info-item">
          <span class="label">开户银行</span>
          {#if supplierEditing}
            <input bind:value={supplierData.bank_name} />
          {:else}
            <span class="value">{app.supplier_settlement?.bank_name || '-'}</span>
          {/if}
        </div>
        <div class="info-item">
          <span class="label">银行账号</span>
          {#if supplierEditing}
            <input bind:value={supplierData.bank_account} />
          {:else}
            <span class="value">{app.supplier_settlement?.bank_account || '-'}</span>
          {/if}
        </div>
        <div class="info-item">
          <span class="label">合同编号</span>
          {#if supplierEditing}
            <input bind:value={supplierData.contract_no} />
          {:else}
            <span class="value">{app.supplier_settlement?.contract_no || '-'}</span>
          {/if}
        </div>
      </div>

      <div class="detail-section" style="margin-top: 16px;">
        <h3>结算明细</h3>
        {#if supplierEditing}
          <textarea bind:value={supplierData.settlement_items} rows="4" style="width: 100%;"></textarea>
        {:else}
          <pre style="white-space: pre-wrap; color: var(--gray-700); font-family: inherit;">
{app.supplier_settlement?.settlement_items || '暂无明细'}
          </pre>
        {/if}
      </div>
    </div>
  {/if}

  {#if activeTab === 'invoice'}
    <div class="card">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
        <h3 style="margin: 0;">发票核对信息</h3>
        <div style="display: flex; gap: 8px;">
          {#if invoiceEditing}
            <button on:click={() => { invoiceEditing = false; invoiceData = { ...app.invoice_verification }; }}>
              取消
            </button>
            <button class="primary" on:click={saveInvoice}>保存</button>
          {:else if canInvoiceEdit}
            <button on:click={() => invoiceEditing = true}>编辑</button>
          {/if}
          {#if canInvoiceVerify && !app.invoice_verification?.verified}
            <button class="success" on:click={verifyInvoice}>核对</button>
          {/if}
        </div>
      </div>

      {#if app.invoice_verification?.verified}
        <div style="background: #d1fae5; color: #065f46; padding: 8px 12px; border-radius: 6px; margin-bottom: 16px;">
          ✅ 已核对 by {app.invoice_verification.verified_by}
          （{formatDateTime(app.invoice_verification.verified_at)}）
        </div>
      {/if}

      <div class="info-grid">
        <div class="info-item">
          <span class="label">发票号码</span>
          {#if invoiceEditing}
            <input bind:value={invoiceData.invoice_no} />
          {:else}
            <span class="value">{app.invoice_verification?.invoice_no || '-'}</span>
          {/if}
        </div>
        <div class="info-item">
          <span class="label">发票金额</span>
          {#if invoiceEditing}
            <input type="number" bind:value={invoiceData.invoice_amount} />
          {:else}
            <span class="value">
              {app.invoice_verification?.invoice_amount ? '¥' + formatAmount(app.invoice_verification.invoice_amount) : '-'}
            </span>
          {/if}
        </div>
        <div class="info-item">
          <span class="label">开票日期</span>
          {#if invoiceEditing}
            <input type="date" bind:value={invoiceData.invoice_date} />
          {:else}
            <span class="value">{formatDate(app.invoice_verification?.invoice_date)}</span>
          {/if}
        </div>
        <div class="info-item">
          <span class="label">发票类型</span>
          {#if invoiceEditing}
            <input bind:value={invoiceData.invoice_type} placeholder="增值税专用发票" />
          {:else}
            <span class="value">{app.invoice_verification?.invoice_type || '-'}</span>
          {/if}
        </div>
      </div>

      <div class="detail-section" style="margin-top: 16px;">
        <h3>核对说明</h3>
        {#if invoiceEditing}
          <textarea bind:value={invoiceData.mismatch_reason} rows="3" style="width: 100%;" placeholder="如金额不符，请填写原因"></textarea>
        {:else}
          <p style="color: var(--gray-700);">
            {app.invoice_verification?.mismatch_reason || '暂无核对说明'}
          </p>
        {/if}
      </div>
    </div>
  {/if}

  {#if activeTab === 'payment'}
    <div class="card">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
        <h3 style="margin: 0;">付款申请信息</h3>
        <div style="display: flex; gap: 8px;">
          {#if paymentEditing}
            <button on:click={() => { paymentEditing = false; paymentData = { ...app.payment_request }; }}>
              取消
            </button>
            <button class="primary" on:click={savePayment}>保存</button>
          {:else if canPaymentEdit}
            <button on:click={() => paymentEditing = true}>编辑</button>
          {/if}
          {#if canPaymentApprove && app.payment_request?.status !== 'approved'}
            <button class="success" on:click={approvePayment}>审批通过</button>
          {/if}
        </div>
      </div>

      {#if app.payment_request?.status === 'approved'}
        <div style="background: #d1fae5; color: #065f46; padding: 8px 12px; border-radius: 6px; margin-bottom: 16px;">
          ✅ 已审批 by {app.payment_request.approved_by}
          （{formatDateTime(app.payment_request.approved_at)}）
        </div>
      {/if}

      <div class="info-grid">
        <div class="info-item">
          <span class="label">付款申请单号</span>
          {#if paymentEditing}
            <input bind:value={paymentData.request_no} />
          {:else}
            <span class="value">{app.payment_request?.request_no || '-'}</span>
          {/if}
        </div>
        <div class="info-item">
          <span class="label">收款方</span>
          {#if paymentEditing}
            <input bind:value={paymentData.payee_name} />
          {:else}
            <span class="value">{app.payment_request?.payee_name || '-'}</span>
          {/if}
        </div>
        <div class="info-item">
          <span class="label">付款金额</span>
          {#if paymentEditing}
            <input type="number" bind:value={paymentData.payment_amount} />
          {:else}
            <span class="value" style="color: var(--danger);">
              {app.payment_request?.payment_amount ? '¥' + formatAmount(app.payment_request.payment_amount) : '-'}
            </span>
          {/if}
        </div>
        <div class="info-item">
          <span class="label">付款方式</span>
          {#if paymentEditing}
            <input bind:value={paymentData.payment_method} placeholder="银行转账" />
          {:else}
            <span class="value">{app.payment_request?.payment_method || '-'}</span>
          {/if}
        </div>
        <div class="info-item">
          <span class="label">计划付款日期</span>
          {#if paymentEditing}
            <input type="date" bind:value={paymentData.payment_date} />
          {:else}
            <span class="value">{formatDate(app.payment_request?.payment_date)}</span>
          {/if}
        </div>
        <div class="info-item">
          <span class="label">证据齐全</span>
          {#if paymentEditing}
            <input type="checkbox" bind:checked={paymentData.evidence_complete} />
          {:else}
            <span class="value">
              {app.payment_request?.evidence_complete ? '✅ 是' : '❌ 否'}
            </span>
          {/if}
        </div>
      </div>
    </div>
  {/if}

  {#if activeTab === 'attachments'}
    <div class="card">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
        <h3 style="margin: 0;">附件列表</h3>
        <div style="display: flex; gap: 8px; align-items: center;">
          {#if canUploadAttachment}
            <input
              type="file"
              bind:this={fileInput}
              on:change={handleFileChange}
              style="display: none;"
            />
            <button class="primary" on:click={triggerUpload} disabled={uploading}>
              {uploading ? '上传中...' : '📤 上传附件'}
            </button>
          {/if}
        </div>
      </div>
      {#if attachments.length > 0}
        <table>
          <thead>
            <tr>
              <th>文件名</th>
              <th>类型</th>
              <th>大小</th>
              <th>上传人</th>
              <th>上传时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {#each attachments as att}
              <tr>
                <td>📎 {att.file_name}</td>
                <td>{att.file_type || '-'}</td>
                <td>{Math.round(att.file_size / 1024)} KB</td>
                <td>{att.uploaded_by || '-'}</td>
                <td>{formatDateTime(att.created_at)}</td>
                <td>
                  {#if canUploadAttachment}
                    <button
                      class="danger"
                      style="padding: 4px 10px; font-size: 12px;"
                      on:click={() => deleteAttachment(att.id)}
                    >
                      删除
                    </button>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {:else}
        <p style="text-align: center; color: var(--gray-500); padding: 40px;">
          暂无附件
        </p>
      {/if}
    </div>
  {/if}

  {#if activeTab === 'import'}
    <div class="card">
      <h3 style="margin-bottom: 16px;">导入批次信息</h3>
      {#if app.import_info}
        <div class="info-grid">
          <div class="info-item">
            <span class="label">导入批次号</span>
            <span class="value">
              <strong>{app.import_info.import_no}</strong>
            </span>
          </div>
          <div class="info-item">
            <span class="label">文件名</span>
            <span class="value">{app.import_info.file_name}</span>
          </div>
          <div class="info-item">
            <span class="label">导入人</span>
            <span class="value">{app.import_info.imported_by}</span>
          </div>
          <div class="info-item">
            <span class="label">导入时间</span>
            <span class="value">{formatDateTime(app.import_info.created_at)}</span>
          </div>
          <div class="info-item">
            <span class="label">批次状态</span>
            <span class="value">
              <span class="badge badge-approved">{app.import_info.status}</span>
            </span>
          </div>
          <div class="info-item">
            <span class="label">批次统计</span>
            <span class="value">
              共 {app.import_info.total_count} 条
              <span style="color: var(--success);">成功 {app.import_info.success_count}</span>
              <span style="color: var(--danger); margin-left: 8px;">失败 {app.import_info.fail_count}</span>
            </span>
          </div>
        </div>
        {#if app.import_info.remark}
          <div style="margin-top: 16px;">
            <h4>批次备注</h4>
            <p style="color: var(--gray-700);">{app.import_info.remark}</p>
          </div>
        {/if}
        {#if app.import_info.fail_details?.length > 0}
          <div style="margin-top: 16px;">
            <h4>该批次失败记录</h4>
            <table>
              <thead>
                <tr>
                  <th style="width: 60px;">行号</th>
                  <th>申请单号</th>
                  <th>失败原因</th>
                </tr>
              </thead>
              <tbody>
                {#each app.import_info.fail_details as d}
                  <tr>
                    <td>{d.row_number}</td>
                    <td>{d.application_no || '-'}</td>
                    <td style="color: var(--danger);">{d.fail_reason}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {/if}
      {:else}
        <p style="text-align: center; color: var(--gray-500); padding: 40px;">
          该申请单非批量导入创建
        </p>
      {/if}
    </div>
  {/if}

  {#if activeTab === 'logs'}
    <div class="card">
      <h3 style="margin-bottom: 16px;">处理轨迹</h3>
      {#if app.operation_logs?.length > 0}
        <div class="timeline">
          {#each app.operation_logs as log}
            <div
              class="timeline-item"
              style={
                ['review_blocked', 'batch_review', 'return'].includes(log.action)
                  ? 'border-left: 3px solid var(--danger); background: #fef2f2;'
                  : ['material_missing', 'overdue', 'concurrency_conflict'].includes(log.action)
                    ? 'border-left: 3px solid #f59e0b; background: #fffbeb;'
                    : ''
              }
            >
              <div class="timeline-time">{formatDateTime(log.created_at)}</div>
              <div class="timeline-content">
                <strong>
                  {#if ['review_blocked', 'batch_review', 'material_missing', 'return', 'overdue', 'concurrency_conflict'].includes(log.action)}⚠️ {/if}
                  {log.action_display}
                </strong>
                {#if log.operator}
                  <span style="color: var(--gray-500); margin: 0 8px;">
                    由 <span style="font-weight: 600; color: var(--gray-800);">{log.operator}</span>
                    （<span class="badge" style="font-size: 10px; padding: 1px 6px;">
                      {log.operator_role_display || log.operator_role || '系统'}
                    </span>）
                  </span>
                {:else}
                  <span style="color: var(--gray-500); margin: 0 8px;">（系统自动操作）</span>
                {/if}
                {#if log.old_status || log.new_status}
                  <span style="color: var(--gray-500);">
                    {#if log.old_status}[{log.old_status}]{/if}
                    {#if log.old_status && log.new_status} → {/if}
                    {#if log.new_status}[{log.new_status}]{/if}
                  </span>
                {/if}
                {#if log.remark}
                  <p
                    style="margin-top: 4px; color: {
                      ['review_blocked', 'batch_review', 'return'].includes(log.action)
                        ? 'var(--danger)'
                        : ['material_missing', 'overdue', 'concurrency_conflict'].includes(log.action)
                          ? '#92400e'
                          : 'var(--gray-600)'
                    };"
                  >{log.remark}</p>
                {/if}
              </div>
            </div>
          {/each}
        </div>
      {:else}
        <p style="text-align: center; color: var(--gray-500); padding: 40px;">
          暂无操作记录
        </p>
      {/if}
    </div>
  {/if}
{/if}

{#if showActionModal}
  <div class="modal-overlay" on:click|self={closeAction}>
    <div class="modal" style="max-width: 480px;">
      <div class="modal-header">
        <h3>确认{actionLabels[currentAction] || '操作'}</h3>
        <button class="close-btn" on:click={closeAction}>×</button>
      </div>
      <div class="modal-body">
        <p style="margin-bottom: 12px;">
          确定要对申请单 <strong>{app?.application_no}</strong> 执行
          <strong>{actionLabels[currentAction]}</strong> 操作吗？
        </p>
        <div class="form-group">
          <label>备注</label>
          <textarea
            bind:value={actionRemark}
            rows="3"
            placeholder="请输入操作备注（可选）"
          ></textarea>
        </div>
      </div>
      <div class="modal-footer">
        <button on:click={closeAction}>取消</button>
        <button
          class="{currentAction === 'approve' ? 'success' : currentAction === 'return' ? 'danger' : 'primary'}"
          on:click={confirmAction}
        >
          确认
        </button>
      </div>
    </div>
  </div>
{/if}
