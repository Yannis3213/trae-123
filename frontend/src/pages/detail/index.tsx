import { createSignal, onMount, For, Show } from 'solid-js';
import { useParams, A } from '@solidjs/router';
import {
  Box,
  VStack,
  Card,
  CardHeader,
  CardBody,
  Heading,
  HStack,
  Button,
  Badge,
  Text,
  Grid,
  GridItem,
  Divider,
  Tabs,
  TabList,
  Tab,
  TabPanel,
  TabPanels,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  Spacer,
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  ModalCloseButton,
  Textarea,
  Select,
  Option,
  FormControl,
  FormLabel,
  Alert,
  AlertIcon,
  Tag,
  Input,
} from '@hope-ui/solid';
import { drillAppointmentsApi } from '../../api/modules/drillAppointments';
import { drillPlansApi } from '../../api/modules/drillPlans';
import { drillRecordsApi } from '../../api/modules/drillRecords';
import { useAuth } from '../../stores/auth';
import { emit } from '../../utils/eventBus';
import { formatDisplayDate, datetimeLocalToBackend, backendToDatetimeLocal } from '../../utils/dateUtils';
import type {
  Status,
  BusinessType,
  AnomalyCauseType,
  DrillAppointment,
  DrillPlan,
  DrillRecord,
  Attachment,
  ProcessingLog,
  AuditNote,
  AnomalyCause,
  AppointmentDetail,
  PlanDetail,
  RecordDetail,
  UpdateAppointmentRequest,
  UpdatePlanRequest,
  UpdateRecordRequest,
} from '../../types';

const STATUS_COLORS: Record<Status, string> = {
  '待审核': 'warning',
  '审核通过': 'success',
  '已同步': 'info',
  '已拒绝': 'danger',
  '已归档': 'neutral',
};

const STATUS_LABELS: Record<Status, string> = {
  '待审核': '待审核',
  '审核通过': '审核通过',
  '已同步': '已同步',
  '已拒绝': '已拒绝',
  '已归档': '已归档',
};

const BUSINESS_TYPE_LABELS: Record<BusinessType, string> = {
  appointment: '演练预约',
  plan: '方案审核',
  record: '消防演练单登记',
};

const ANOMALY_CAUSE_COLORS: Record<AnomalyCauseType, string> = {
  '缺证据': 'warning',
  '越权': 'accent',
  '旧版本': 'neutral',
  '状态冲突': 'danger',
};

type AnyDetail = AppointmentDetail | PlanDetail | RecordDetail;
type AnyBase = DrillAppointment | DrillPlan | DrillRecord;

export default function DetailPage() {
  const params = useParams();
  const { state } = useAuth();

  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string>('');
  const [detail, setDetail] = createSignal<AnyDetail | null>(null);
  const [activeSubTab, setActiveSubTab] = createSignal('attachments');

  const [evidenceModalOpen, setEvidenceModalOpen] = createSignal(false);
  const [rejectModalOpen, setRejectModalOpen] = createSignal(false);
  const [noteInput, setNoteInput] = createSignal('');
  const [anomalyDesc, setAnomalyDesc] = createSignal('');
  const [anomalyType, setAnomalyType] = createSignal<AnomalyCauseType>('缺证据');
  const [evidenceJson, setEvidenceJson] = createSignal('');
  const [rejectReason, setRejectReason] = createSignal('');
  const [actionLoading, setActionLoading] = createSignal(false);
  const [subActionLoading, setSubActionLoading] = createSignal(false);
  const [actionMsg, setActionMsg] = createSignal<{ type: 'success' | 'error'; text: string } | null>(null);

  const [editModalOpen, setEditModalOpen] = createSignal(false);
  const [editLoading, setEditLoading] = createSignal(false);
  const [editError, setEditError] = createSignal('');
  const [editTitle, setEditTitle] = createSignal('');
  const [editDrillType, setEditDrillType] = createSignal('');
  const [editLocation, setEditLocation] = createSignal('');
  const [editScheduledAt, setEditScheduledAt] = createSignal('');
  const [editDeadlineAt, setEditDeadlineAt] = createSignal('');
  const [editPlanContent, setEditPlanContent] = createSignal('');
  const [editRecordContent, setEditRecordContent] = createSignal('');

  const type = () => params.type as BusinessType;

  async function loadDetail() {
    setLoading(true);
    setError('');
    try {
      let data: AnyDetail;
      if (type() === 'appointment') {
        data = await drillAppointmentsApi.get(params.id);
      } else if (type() === 'plan') {
        data = await drillPlansApi.get(params.id);
      } else {
        data = await drillRecordsApi.get(params.id);
      }
      setDetail(data);
    } catch (e: any) {
      setError(e.message || '加载失败');
    } finally {
      setLoading(false);
    }
  }

  onMount(() => {
    loadDetail();
  });

  function getBase(): AnyBase | null {
    const d = detail();
    if (!d) return null;
    return d.base;
  }

  function formatDate(s: string): string {
    return formatDisplayDate(s);
  }

  function formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function getUser(): { id: string; username: string } | null {
    return state.user ? { id: state.user.id, username: state.user.username } : null;
  }

  function showMsg(type: 'success' | 'error', text: string) {
    setActionMsg({ type, text });
    setTimeout(() => setActionMsg(null), 3000);
  }

  function canShowEvidenceButton(): boolean {
    if (!state.user || !getBase()) return false;
    const b = getBase()!;
    return state.user.role === '消防文员' && b.status === '待审核';
  }

  function canShowApproveButton(): boolean {
    if (!state.user || !getBase()) return false;
    const b = getBase()!;
    return state.user.role === '防火监督员' && b.status === '待审核';
  }

  function canShowRejectButton(): boolean {
    if (!state.user || !getBase()) return false;
    const b = getBase()!;
    return state.user.role === '防火监督员' && b.status === '待审核';
  }

  function canShowSyncButton(): boolean {
    if (!state.user || !getBase()) return false;
    const b = getBase()!;
    return state.user.role === '站点负责人' && b.status === '审核通过';
  }

  async function handleApprove() {
    const user = getUser();
    if (!user) return;
    setActionLoading(true);
    try {
      if (type() === 'appointment') {
        await drillAppointmentsApi.approve(params.id, user.id);
      } else if (type() === 'plan') {
        await drillPlansApi.approve(params.id, user.id);
      } else {
        await drillRecordsApi.approve(params.id, user.id);
      }
      showMsg('success', '审核通过成功');
      emit({ type: 'drill:updated', businessType: type(), id: params.id });
      loadDetail();
    } catch (e: any) {
      showMsg('error', e.message || '操作失败');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleSync() {
    const user = getUser();
    if (!user) return;
    setActionLoading(true);
    try {
      if (type() === 'appointment') {
        await drillAppointmentsApi.sync(params.id, user.id);
      } else if (type() === 'plan') {
        await drillPlansApi.sync(params.id, user.id);
      } else {
        await drillRecordsApi.sync(params.id, user.id);
      }
      showMsg('success', '标记已同步成功');
      emit({ type: 'drill:updated', businessType: type(), id: params.id });
      loadDetail();
    } catch (e: any) {
      showMsg('error', e.message || '操作失败');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleReject() {
    const user = getUser();
    if (!user || !rejectReason().trim()) return;
    setActionLoading(true);
    try {
      const payload = { operator_id: user.id, anomaly_reason: rejectReason() };
      if (type() === 'appointment') {
        await drillAppointmentsApi.reject(params.id, payload);
      } else if (type() === 'plan') {
        await drillPlansApi.reject(params.id, payload);
      } else {
        await drillRecordsApi.reject(params.id, payload);
      }
      setRejectModalOpen(false);
      setRejectReason('');
      showMsg('success', '已拒绝');
      emit({ type: 'drill:updated', businessType: type(), id: params.id });
      loadDetail();
    } catch (e: any) {
      showMsg('error', e.message || '操作失败');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleUpdateEvidence() {
    const user = getUser();
    if (!user || !evidenceJson().trim()) return;
    setActionLoading(true);
    try {
      if (type() === 'appointment') {
        await drillAppointmentsApi.updateEvidence(params.id, evidenceJson(), user.id);
      } else if (type() === 'plan') {
        await drillPlansApi.updateEvidence(params.id, evidenceJson(), user.id);
      } else {
        await drillRecordsApi.updateEvidence(params.id, evidenceJson(), user.id);
      }
      setEvidenceModalOpen(false);
      setEvidenceJson('');
      showMsg('success', '证据补正成功');
      emit({ type: 'drill:updated', businessType: type(), id: params.id });
      loadDetail();
    } catch (e: any) {
      showMsg('error', e.message || '操作失败');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleAddNote() {
    const user = getUser();
    if (!user || !noteInput().trim()) return;
    setSubActionLoading(true);
    try {
      const payload = { note: noteInput(), author_id: user.id };
      if (type() === 'appointment') {
        await drillAppointmentsApi.addAuditNote(params.id, payload);
      } else if (type() === 'plan') {
        await drillPlansApi.addAuditNote(params.id, payload);
      } else {
        await drillRecordsApi.addAuditNote(params.id, payload);
      }
      setNoteInput('');
      showMsg('success', '备注添加成功');
      emit({ type: 'drill:updated', businessType: type(), id: params.id });
      loadDetail();
    } catch (e: any) {
      showMsg('error', e.message || '操作失败');
    } finally {
      setSubActionLoading(false);
    }
  }

  async function handleAddAnomaly() {
    const user = getUser();
    if (!user || !anomalyDesc().trim()) return;
    setSubActionLoading(true);
    try {
      const payload = { cause_type: anomalyType(), description: anomalyDesc(), reporter_id: user.id };
      if (type() === 'appointment') {
        await drillAppointmentsApi.addAnomalyCause(params.id, payload);
      } else if (type() === 'plan') {
        await drillPlansApi.addAnomalyCause(params.id, payload);
      } else {
        await drillRecordsApi.addAnomalyCause(params.id, payload);
      }
      setAnomalyDesc('');
      showMsg('success', '异常原因添加成功');
      emit({ type: 'drill:updated', businessType: type(), id: params.id });
      loadDetail();
    } catch (e: any) {
      showMsg('error', e.message || '操作失败');
    } finally {
      setSubActionLoading(false);
    }
  }

  function buildFields(): Array<{ label: string; value: string }> {
    const d = detail();
    if (!d) return [];
    const b = d.base;
    if (type() === 'appointment') {
      const base = b as DrillAppointment;
      return [
        { label: 'ID', value: base.id },
        { label: '演练类型', value: base.drill_type || '-' },
        { label: '地点', value: base.location || '-' },
        { label: '预约时间', value: formatDate(base.scheduled_at) },
        { label: '申请人ID', value: base.applicant_id || '-' },
        { label: '处理人ID', value: base.handler_id || '-' },
        { label: '截止日期', value: formatDate(base.deadline_at) },
        { label: '版本', value: String(base.version) },
        { label: '创建时间', value: formatDate(base.created_at) },
        { label: '更新时间', value: formatDate(base.updated_at) },
        { label: '异常原因', value: base.anomaly_reason || '-' },
      ];
    }
    if (type() === 'plan') {
      const base = b as DrillPlan;
      return [
        { label: 'ID', value: base.id },
        { label: '关联预约ID', value: base.appointment_id || '-' },
        { label: '方案内容', value: base.plan_content || '-' },
        { label: '审核人ID', value: base.reviewer_id || '-' },
        { label: '截止日期', value: formatDate(base.deadline_at) },
        { label: '版本', value: String(base.version) },
        { label: '创建时间', value: formatDate(base.created_at) },
        { label: '更新时间', value: formatDate(base.updated_at) },
        { label: '异常原因', value: base.anomaly_reason || '-' },
      ];
    }
    const base = b as DrillRecord;
    return [
      { label: 'ID', value: base.id },
      { label: '关联方案ID', value: base.plan_id || '-' },
      { label: '记录内容', value: base.record_content || '-' },
      { label: '最终审核人ID', value: base.final_reviewer_id || '-' },
      { label: '截止日期', value: formatDate(base.deadline_at) },
      { label: '版本', value: String(base.version) },
      { label: '创建时间', value: formatDate(base.created_at) },
      { label: '更新时间', value: formatDate(base.updated_at) },
      { label: '异常原因', value: base.anomaly_reason || '-' },
    ];
  }

  function openEvidenceModal() {
    const base = getBase();
    setEvidenceJson(base?.evidence_json || '');
    setEvidenceModalOpen(true);
  }

  function openEditModal() {
    const d = detail();
    if (!d) return;
    const b = d.base;
    setEditTitle(b.title || '');
    setEditDeadlineAt(backendToDatetimeLocal(b.deadline_at));
    setEditError('');
    if (type() === 'appointment') {
      const base = b as DrillAppointment;
      setEditDrillType(base.drill_type || '');
      setEditLocation(base.location || '');
      setEditScheduledAt(backendToDatetimeLocal(base.scheduled_at));
    } else if (type() === 'plan') {
      const base = b as DrillPlan;
      setEditPlanContent(base.plan_content || '');
    } else {
      const base = b as DrillRecord;
      setEditRecordContent(base.record_content || '');
    }
    setEditModalOpen(true);
  }

  function canShowEditButton(): boolean {
    if (!state.user || !getBase()) return false;
    const b = getBase()!;
    return state.user.role === '消防文员' && b.status === '待审核';
  }

  async function handleEdit() {
    const user = getUser();
    const d = detail();
    if (!user || !d) return;
    setEditLoading(true);
    setEditError('');
    try {
      const version = d.base.version;
      const deadline = datetimeLocalToBackend(editDeadlineAt());
      if (type() === 'appointment') {
        const scheduled = datetimeLocalToBackend(editScheduledAt());
        const payload: UpdateAppointmentRequest = {
          title: editTitle() || undefined,
          drill_type: editDrillType() || undefined,
          location: editLocation() || undefined,
          scheduled_at: scheduled || undefined,
          deadline_at: deadline || undefined,
          version,
          operator_id: user.id,
        };
        await drillAppointmentsApi.update(params.id, payload);
      } else if (type() === 'plan') {
        const payload: UpdatePlanRequest = {
          title: editTitle() || undefined,
          plan_content: editPlanContent() || undefined,
          deadline_at: deadline || undefined,
          version,
          operator_id: user.id,
        };
        await drillPlansApi.update(params.id, payload);
      } else {
        const payload: UpdateRecordRequest = {
          title: editTitle() || undefined,
          record_content: editRecordContent() || undefined,
          deadline_at: deadline || undefined,
          version,
          operator_id: user.id,
        };
        await drillRecordsApi.update(params.id, payload);
      }
      setEditModalOpen(false);
      showMsg('success', '编辑保存成功');
      emit({ type: 'drill:updated', businessType: type(), id: params.id });
      loadDetail();
    } catch (e: any) {
      setEditError(e.message || '编辑失败');
    } finally {
      setEditLoading(false);
    }
  }

  const d = detail();

  return (
    <VStack spacing="4" align="stretch">
      <Show when={actionMsg()}>
        {(msg) => (
          <Alert status={msg().type === 'success' ? 'success' : 'danger'}>
            <AlertIcon />
            {msg().text}
          </Alert>
        )}
      </Show>

      <Card>
        <CardHeader>
          <HStack wrap="wrap" spacing="3">
            <A href="/">
              <Button size="sm" variant="ghost" colorScheme="neutral">← 返回列表</Button>
            </A>
            <Heading size="md">
              {loading() ? '加载中...' : getBase()?.title || '详情'}
            </Heading>
            <Spacer />
            <Show when={!loading() && d}>
              <HStack spacing="2">
                {d!.overdue && <Badge colorScheme="danger">⚠️ 已逾期</Badge>}
                {!d!.overdue && d!.approaching && <Badge colorScheme="warning">⏰ 临期</Badge>}
                <Badge colorScheme={STATUS_COLORS[getBase()!.status]}>
                  {STATUS_LABELS[getBase()!.status]}
                </Badge>
              </HStack>
            </Show>
          </HStack>
        </CardHeader>
      </Card>

      <Show when={error()}>
        <Alert status="danger">
          <AlertIcon />
          {error()}
        </Alert>
      </Show>

      <Show when={!loading() && d} fallback={<Text py="8" textAlign="center">加载中...</Text>}>
        <VStack align="stretch" spacing="4">
          <Card>
            <CardBody>
              <VStack align="stretch" spacing="4">
                <HStack>
                  <Tag colorScheme="danger">{BUSINESS_TYPE_LABELS[type()]}</Tag>
                  <Text size="sm" color="neutral.500">ID: {getBase()!.id}</Text>
                </HStack>
                <Divider />
                <Grid columns={{ '@initial': 1, '@md': 2, '@lg': 3 }} gap="4">
                  <For each={buildFields()}>
                    {(f) => (
                      <GridItem>
                        <Box>
                          <Text size="sm" color="neutral.500" mb="1">{f.label}</Text>
                          <Text fontWeight="medium" fontSize="sm" whiteSpace="pre-wrap" wordBreak="break-all">
                            {f.value || '-'}
                          </Text>
                        </Box>
                      </GridItem>
                    )}
                  </For>
                  <GridItem colSpan={{ '@initial': 1, '@md': 2 }}>
                    <Box>
                      <Text size="sm" color="neutral.500" mb="1">证据材料 (evidence_json)</Text>
                      <Text fontWeight="medium" fontSize="sm" whiteSpace="pre-wrap" wordBreak="break-all" fontFamily="monospace" bg="neutral.50" p="3" rounded="md">
                        {getBase()!.evidence_json || '(空)'}
                      </Text>
                    </Box>
                  </GridItem>
                </Grid>
              </VStack>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <HStack>
                <Heading size="sm">业务操作</Heading>
                <Spacer />
                <HStack spacing="2" wrap="wrap">
                  {canShowEditButton() && (
                    <Button size="sm" colorScheme="neutral" variant="outline" onClick={openEditModal}>
                      ✏️ 编辑
                    </Button>
                  )}
                  {canShowEvidenceButton() && (
                    <Button size="sm" colorScheme="warning" onClick={openEvidenceModal}>
                      📝 补正证据
                    </Button>
                  )}
                  {canShowApproveButton() && (
                    <Button size="sm" colorScheme="success" onClick={handleApprove} loading={actionLoading()}>
                      ✅ 审核通过
                    </Button>
                  )}
                  {canShowRejectButton() && (
                    <Button size="sm" colorScheme="danger" onClick={() => setRejectModalOpen(true)}>
                      ❌ 拒绝
                    </Button>
                  )}
                  {canShowSyncButton() && (
                    <Button size="sm" colorScheme="info" onClick={handleSync} loading={actionLoading()}>
                      🔄 标记已同步
                    </Button>
                  )}
                  {!canShowEditButton() && !canShowEvidenceButton() && !canShowApproveButton() && !canShowRejectButton() && !canShowSyncButton() && (
                    <Text size="sm" color="neutral.500">当前身份/状态无可执行操作</Text>
                  )}
                </HStack>
              </HStack>
            </CardHeader>
          </Card>

          <Card>
            <CardBody>
              <Tabs
                value={activeSubTab()}
                onChange={(v: any) => setActiveSubTab(v as string)}
                colorScheme="danger"
              >
                <TabList>
                  <Tab value="attachments">附件 ({d!.attachments.length})</Tab>
                  <Tab value="logs">审计轨迹 ({d!.processing_logs.length})</Tab>
                  <Tab value="notes">审核备注 ({d!.audit_notes.length})</Tab>
                  <Tab value="anomaly">异常原因 ({d!.anomaly_causes.length})</Tab>
                </TabList>

                <TabPanels>
                  <TabPanel value="attachments">
                    <VStack spacing="3" align="stretch" pt="3">
                      <Box overflowX="auto">
                        <Table size="sm">
                          <Thead>
                            <Tr>
                              <Th>文件名</Th>
                              <Th w="100px">大小</Th>
                              <Th w="180px">上传时间</Th>
                              <Th w="160px">上传人</Th>
                              <Th w="100px">操作</Th>
                            </Tr>
                          </Thead>
                          <Tbody>
                            <For each={d!.attachments} fallback={
                              <Tr>
                                <Td colSpan={5} textAlign="center" py="6" color="neutral.500">暂无附件</Td>
                              </Tr>
                            }>
                              {(a: Attachment) => (
                                <Tr>
                                  <Td color="danger.600" fontWeight="medium">{a.file_name}</Td>
                                  <Td>{formatSize(a.file_size)}</Td>
                                  <Td>{formatDate(a.created_at)}</Td>
                                  <Td>{a.uploaded_by}</Td>
                                  <Td>
                                    <Button size="xs" variant="ghost" colorScheme="danger">下载</Button>
                                  </Td>
                                </Tr>
                              )}
                            </For>
                          </Tbody>
                        </Table>
                      </Box>
                      <HStack justify="flex-end">
                        <Button size="sm" variant="outline" colorScheme="danger">📎 上传附件</Button>
                      </HStack>
                    </VStack>
                  </TabPanel>

                  <TabPanel value="logs">
                    <VStack spacing="2" align="stretch" pt="3">
                      <For each={d!.processing_logs} fallback={
                        <Text textAlign="center" py="6" color="neutral.500">暂无审计记录</Text>
                      }>
                        {(log: ProcessingLog) => (
                          <Box
                            p="3"
                            borderLeft="4px solid"
                            borderLeftColor="danger.400"
                            bg="neutral.50"
                            rounded="md"
                          >
                            <HStack wrap="wrap" spacing="3" mb="1">
                              <Badge colorScheme="info">{log.action}</Badge>
                              {log.old_status && log.new_status && (
                                <HStack spacing="1" fontSize="xs" color="neutral.600">
                                  <Badge colorScheme={STATUS_COLORS[log.old_status]}>{log.old_status}</Badge>
                                  <Text>→</Text>
                                  <Badge colorScheme={STATUS_COLORS[log.new_status]}>{log.new_status}</Badge>
                                </HStack>
                              )}
                              <Spacer />
                              <Text size="xs" color="neutral.500">{formatDate(log.created_at)}</Text>
                            </HStack>
                            <Text size="sm" color="neutral.700">
                              操作人: {log.operator_id}
                            </Text>
                            {log.remark && (
                              <Text size="sm" color="neutral.600" mt="1">
                                备注: {log.remark}
                              </Text>
                            )}
                          </Box>
                        )}
                      </For>
                    </VStack>
                  </TabPanel>

                  <TabPanel value="notes">
                    <VStack spacing="3" align="stretch" pt="3">
                      <Card variant="outline" borderStyle="dashed">
                        <CardBody>
                          <VStack spacing="2" align="stretch">
                            <FormControl>
                              <FormLabel>新增审核备注</FormLabel>
                              <Textarea
                                rows={3}
                                placeholder="请输入备注内容..."
                                value={noteInput()}
                                onInput={(e: Event) => setNoteInput((e.target as HTMLTextAreaElement).value)}
                              />
                            </FormControl>
                            <HStack justify="flex-end">
                              <Button
                                size="sm"
                                colorScheme="danger"
                                onClick={handleAddNote}
                                loading={subActionLoading()}
                                disabled={!noteInput().trim()}
                              >
                                提交备注
                              </Button>
                            </HStack>
                          </VStack>
                        </CardBody>
                      </Card>

                      <For each={d!.audit_notes} fallback={
                        <Text textAlign="center" py="6" color="neutral.500">暂无备注</Text>
                      }>
                        {(note: AuditNote) => (
                          <Box p="4" borderWidth="1px" borderColor="neutral.200" rounded="md">
                            <HStack mb="2" wrap="wrap">
                              <Text fontWeight="medium" size="sm">{note.author_id}</Text>
                              <Tag size="sm" colorScheme="danger">审核备注</Tag>
                              <Text size="xs" color="neutral.500">{formatDate(note.created_at)}</Text>
                            </HStack>
                            <Text fontSize="sm" whiteSpace="pre-wrap">{note.note}</Text>
                          </Box>
                        )}
                      </For>
                    </VStack>
                  </TabPanel>

                  <TabPanel value="anomaly">
                    <VStack spacing="3" align="stretch" pt="3">
                      <Card variant="outline" borderStyle="dashed">
                        <CardBody>
                          <VStack spacing="2" align="stretch">
                            <Grid columns={{ '@initial': 1, '@md': 2 }} gap="3">
                              <FormControl>
                                <FormLabel>异常类型</FormLabel>
                                <Select value={anomalyType()} onChange={(v: any) => setAnomalyType(v as AnomalyCauseType)}>
                                  <Option value="缺证据">缺证据</Option>
                                  <Option value="越权">越权</Option>
                                  <Option value="旧版本">旧版本</Option>
                                  <Option value="状态冲突">状态冲突</Option>
                                </Select>
                              </FormControl>
                            </Grid>
                            <FormControl>
                              <FormLabel>异常描述</FormLabel>
                              <Textarea
                                rows={3}
                                placeholder="请输入异常描述..."
                                value={anomalyDesc()}
                                onInput={(e: Event) => setAnomalyDesc((e.target as HTMLTextAreaElement).value)}
                              />
                            </FormControl>
                            <HStack justify="flex-end">
                              <Button
                                size="sm"
                                colorScheme="danger"
                                onClick={handleAddAnomaly}
                                loading={subActionLoading()}
                                disabled={!anomalyDesc().trim()}
                              >
                                提交异常
                              </Button>
                            </HStack>
                          </VStack>
                        </CardBody>
                      </Card>

                      <For each={d!.anomaly_causes} fallback={
                        <Text textAlign="center" py="6" color="neutral.500">暂无异常记录</Text>
                      }>
                        {(cause: AnomalyCause) => (
                          <Box
                            p="4"
                            borderLeft="4px solid"
                            borderLeftColor={
                              cause.cause_type === '缺证据' ? '#f59e0b' :
                              cause.cause_type === '越权' ? '#8b5cf6' :
                              cause.cause_type === '旧版本' ? '#6b7280' : '#ef4444'
                            }
                            bg="neutral.50"
                            rounded="md"
                          >
                            <HStack mb="2" wrap="wrap">
                              <Badge colorScheme={ANOMALY_CAUSE_COLORS[cause.cause_type]}>
                                {cause.cause_type}
                              </Badge>
                              <Text size="sm" color="neutral.600">
                                上报人: {cause.reporter_id}
                              </Text>
                              <Text size="xs" color="neutral.500">
                                {formatDate(cause.created_at)}
                              </Text>
                            </HStack>
                            <Text fontSize="sm" whiteSpace="pre-wrap">{cause.description}</Text>
                          </Box>
                        )}
                      </For>
                    </VStack>
                  </TabPanel>
                </TabPanels>
              </Tabs>
            </CardBody>
          </Card>
        </VStack>
      </Show>

      <Modal opened={evidenceModalOpen()} onClose={() => setEvidenceModalOpen(false)} size="lg">
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>补正证据材料</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            <VStack spacing="3" align="stretch">
              <Text size="sm" color="neutral.500">
                请输入 JSON 格式的证据信息，例如: {`{"附件清单":["演练预案.pdf"],"现场照片":3}`}
              </Text>
              <Textarea
                rows={8}
                placeholder={`{"证据描述": "补充材料..."}`}
                value={evidenceJson()}
                onInput={(e: Event) => setEvidenceJson((e.target as HTMLTextAreaElement).value)}
                fontFamily="monospace"
              />
            </VStack>
          </ModalBody>
          <ModalFooter>
            <Button variant="ghost" onClick={() => setEvidenceModalOpen(false)}>取消</Button>
            <Button
              colorScheme="danger"
              ml={3}
              onClick={handleUpdateEvidence}
              loading={actionLoading()}
              disabled={!evidenceJson().trim()}
            >
              保存证据
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <Modal opened={rejectModalOpen()} onClose={() => setRejectModalOpen(false)} size="md">
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>拒绝审核</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            <VStack spacing="3" align="stretch">
              <Text size="sm" color="danger.600">
                拒绝后状态将变为「已拒绝」，请填写拒绝原因。
              </Text>
              <FormControl required>
                <FormLabel>异常原因 / 拒绝说明</FormLabel>
                <Textarea
                  rows={5}
                  placeholder="请详细说明拒绝原因..."
                  value={rejectReason()}
                  onInput={(e: Event) => setRejectReason((e.target as HTMLTextAreaElement).value)}
                />
              </FormControl>
            </VStack>
          </ModalBody>
          <ModalFooter>
            <Button variant="ghost" onClick={() => setRejectModalOpen(false)}>取消</Button>
            <Button
              colorScheme="danger"
              ml={3}
              onClick={handleReject}
              loading={actionLoading()}
              disabled={!rejectReason().trim()}
            >
              确认拒绝
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <Modal opened={editModalOpen()} onClose={() => setEditModalOpen(false)} size="lg">
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>编辑{BUSINESS_TYPE_LABELS[type()]}</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            <VStack spacing="$4" align="stretch">
              <FormControl>
                <FormLabel>标题</FormLabel>
                <Input
                  value={editTitle()}
                  onInput={(e: Event) => setEditTitle((e.target as HTMLInputElement).value)}
                />
              </FormControl>

              {type() === 'appointment' && (
                <>
                  <FormControl>
                    <FormLabel>演练类型</FormLabel>
                    <Input
                      value={editDrillType()}
                      onInput={(e: Event) => setEditDrillType((e.target as HTMLInputElement).value)}
                    />
                  </FormControl>
                  <FormControl>
                    <FormLabel>地点</FormLabel>
                    <Input
                      value={editLocation()}
                      onInput={(e: Event) => setEditLocation((e.target as HTMLInputElement).value)}
                    />
                  </FormControl>
                  <FormControl>
                    <FormLabel>预约时间</FormLabel>
                    <Input
                      type="datetime-local"
                      value={editScheduledAt()}
                      onInput={(e: Event) => setEditScheduledAt((e.target as HTMLInputElement).value)}
                    />
                  </FormControl>
                </>
              )}

              {type() === 'plan' && (
                <FormControl>
                  <FormLabel>方案内容</FormLabel>
                  <Textarea
                    rows={5}
                    value={editPlanContent()}
                    onInput={(e: Event) => setEditPlanContent((e.target as HTMLTextAreaElement).value)}
                  />
                </FormControl>
              )}

              {type() === 'record' && (
                <FormControl>
                  <FormLabel>记录内容</FormLabel>
                  <Textarea
                    rows={5}
                    value={editRecordContent()}
                    onInput={(e: Event) => setEditRecordContent((e.target as HTMLTextAreaElement).value)}
                  />
                </FormControl>
              )}

              <FormControl>
                <FormLabel>截止日期</FormLabel>
                <Input
                  type="datetime-local"
                  value={editDeadlineAt()}
                  onInput={(e: Event) => setEditDeadlineAt((e.target as HTMLInputElement).value)}
                />
              </FormControl>

              {editError() && (
                <Alert status="danger">
                  <AlertIcon />
                  {editError()}
                </Alert>
              )}
            </VStack>
          </ModalBody>
          <ModalFooter>
            <Button variant="ghost" onClick={() => setEditModalOpen(false)}>取消</Button>
            <Button
              colorScheme="danger"
              ml={3}
              onClick={handleEdit}
              loading={editLoading()}
            >
              保存修改
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </VStack>
  );
}
