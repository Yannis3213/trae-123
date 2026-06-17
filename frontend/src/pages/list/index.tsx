import { createSignal, For, onMount, createEffect, onCleanup } from 'solid-js';
import {
  Box,
  Card,
  CardBody,
  CardHeader,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  Tabs,
  TabList,
  Tab,
  TabPanel,
  TabPanels,
  Button,
  HStack,
  Badge,
  Input,
  InputGroup,
  Text,
  VStack,
  Select,
  Option,
  Spacer,
  Alert,
  AlertIcon,
  Heading,
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  ModalCloseButton,
  Textarea,
  FormControl,
  FormLabel,
  Grid,
  GridItem,
} from '@hope-ui/solid';
import { A, useNavigate, useLocation } from '@solidjs/router';
import { drillAppointmentsApi } from '../../api/modules/drillAppointments';
import { drillPlansApi } from '../../api/modules/drillPlans';
import { drillRecordsApi } from '../../api/modules/drillRecords';
import { useAuth } from '../../stores/auth';
import { authApi } from '../../api/modules/auth';
import { on, emit, type DrillEvent } from '../../utils/eventBus';
import { datetimeLocalToBackend, formatDisplayDate } from '../../utils/dateUtils';
import type {
  DrillAppointment,
  DrillPlan,
  DrillRecord,
  Status,
  CreateAppointmentRequest,
  CreatePlanRequest,
  CreateRecordRequest,
  BusinessType,
} from '../../types';

type TabKey = 'appointment' | 'plan' | 'record';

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

const STATUS_FILTERS: { value: string; label: string }[] = [
  { value: '', label: '全部状态' },
  { value: '待审核', label: '待审核' },
  { value: '审核通过', label: '审核通过' },
  { value: '已同步', label: '已同步' },
];

const TAB_LABELS: Record<TabKey, string> = {
  appointment: '演练预约',
  plan: '方案审核',
  record: '消防演练单登记',
};

type AnyRow = (DrillAppointment | DrillPlan | DrillRecord) & { overdue?: boolean; approaching?: boolean };

interface GroupedData {
  overdue: AnyRow[];
  approaching: AnyRow[];
  normal: AnyRow[];
}

export default function ListPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { hasRole, state } = useAuth();

  const [activeTab, setActiveTab] = createSignal<TabKey>('appointment');
  const [keyword, setKeyword] = createSignal('');
  const [statusFilter, setStatusFilter] = createSignal<string>('');
  const [selectedIds, setSelectedIds] = createSignal<Set<string>>(new Set<string>());
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal<string>('');

  const [appointments, setAppointments] = createSignal<AnyRow[]>([]);
  const [plans, setPlans] = createSignal<AnyRow[]>([]);
  const [records, setRecords] = createSignal<AnyRow[]>([]);

  const [createModalOpen, setCreateModalOpen] = createSignal(false);
  const [createLoading, setCreateLoading] = createSignal(false);
  const [createError, setCreateError] = createSignal('');

  const [apptTitle, setApptTitle] = createSignal('');
  const [apptDrillType, setApptDrillType] = createSignal('');
  const [apptLocation, setApptLocation] = createSignal('');
  const [apptScheduledAt, setApptScheduledAt] = createSignal('');
  const [apptDeadlineAt, setApptDeadlineAt] = createSignal('');

  const [planAppointmentId, setPlanAppointmentId] = createSignal('');
  const [planTitle, setPlanTitle] = createSignal('');
  const [planContent, setPlanContent] = createSignal('');
  const [planDeadlineAt, setPlanDeadlineAt] = createSignal('');

  const [recordPlanId, setRecordPlanId] = createSignal('');
  const [recordTitle, setRecordTitle] = createSignal('');
  const [recordContent, setRecordContent] = createSignal('');
  const [recordDeadlineAt, setRecordDeadlineAt] = createSignal('');

  const [appointmentOptions, setAppointmentOptions] = createSignal<Array<{id:string;title:string}>>([]);
  const [planOptions, setPlanOptions] = createSignal<Array<{id:string;title:string}>>([]);

  async function loadData() {
    setLoading(true);
    setError('');
    try {
      const params = {
        status: statusFilter() || undefined,
        keyword: keyword() || undefined,
      };

      if (activeTab() === 'appointment') {
        try {
          const data = await drillAppointmentsApi.list(params);
          setAppointments(data as AnyRow[]);
        } catch (e: any) {
          setError(e.message || '加载失败');
          setAppointments([]);
        }
      } else if (activeTab() === 'plan') {
        try {
          const data = await drillPlansApi.list(params);
          setPlans(data as AnyRow[]);
        } catch (e: any) {
          setError(e.message || '加载失败');
          setPlans([]);
        }
      } else {
        try {
          const data = await drillRecordsApi.list(params);
          setRecords(data as AnyRow[]);
        } catch (e: any) {
          setError(e.message || '加载失败');
          setRecords([]);
        }
      }
    } finally {
      setLoading(false);
    }
  }

  onMount(() => {
    loadData();

    const unsub1 = on('drill:updated', (e: DrillEvent) => {
      if (!e.businessType || e.businessType === activeTab()) {
        loadData();
      }
    });

    const unsub2 = on('drill:batch:completed', (e: DrillEvent) => {
      if (!e.businessType || e.businessType === activeTab()) {
        loadData();
      }
    });

    const unsub3 = on('list:refresh', () => {
      loadData();
    });

    onCleanup(() => {
      unsub1();
      unsub2();
      unsub3();
    });
  });

  createEffect(() => {
    activeTab();
    loadData();
  });

  createEffect(() => {
    if (location.pathname === '/') {
      loadData();
    }
  });

  function getData(): AnyRow[] {
    if (activeTab() === 'appointment') return appointments();
    if (activeTab() === 'plan') return plans();
    return records();
  }

  function getGroupedData(): GroupedData {
    const data = getData();
    const result: GroupedData = {
      overdue: [],
      approaching: [],
      normal: [],
    };
    for (const row of data) {
      if (row.overdue) {
        result.overdue.push(row);
      } else if (row.approaching) {
        result.approaching.push(row);
      } else {
        result.normal.push(row);
      }
    }
    return result;
  }

  function toggleSelect(id: string) {
    const next = new Set<string>(selectedIds());
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedIds(next);
  }

  function toggleSelectAll(rows: AnyRow[]) {
    const all = rows.every(r => selectedIds().has(r.id));
    const next = new Set<string>(selectedIds());
    if (all) {
      rows.forEach(r => next.delete(r.id));
    } else {
      rows.forEach(r => next.add(r.id));
    }
    setSelectedIds(next);
  }

  function goToBatch() {
    if (selectedIds().size === 0) return;
    navigate(`/batch?type=${activeTab()}&ids=${Array.from(selectedIds()).join(',')}`);
  }

  function getRowBg(row: AnyRow): string {
    if (row.overdue) return '#fef2f2';
    if (row.approaching) return '#fff7ed';
    return '';
  }

  function formatDate(s: string): string {
    return formatDisplayDate(s);
  }

  function getExtraLabel(): string {
    return {
      appointment: '演练类型/地点',
      plan: '关联预约ID',
      record: '关联方案ID',
    }[activeTab()];
  }

  function getExtraValue(row: AnyRow): string {
    if (activeTab() === 'appointment') {
      const a = row as DrillAppointment;
      return `${a.drill_type || '-'} / ${a.location || '-'}`;
    }
    if (activeTab() === 'plan') {
      return (row as DrillPlan).appointment_id || '-';
    }
    return (row as DrillRecord).plan_id || '-';
  }

  function getSummary(row: AnyRow): string {
    if (activeTab() === 'appointment') {
      return (row as DrillAppointment).scheduled_at
        ? `预约时间: ${formatDate((row as DrillAppointment).scheduled_at)}`
        : '-';
    }
    if (activeTab() === 'plan') {
      const content = (row as DrillPlan).plan_content || '';
      return content.length > 30 ? content.slice(0, 30) + '...' : (content || '-');
    }
    const content = (row as DrillRecord).record_content || '';
    return content.length > 30 ? content.slice(0, 30) + '...' : (content || '-');
  }

  function canShowAddButton(): boolean {
    return hasRole('消防文员');
  }

  function openCreateModal() {
    setCreateError('');
    setApptTitle(''); setApptDrillType(''); setApptLocation(''); setApptScheduledAt(''); setApptDeadlineAt('');
    setPlanAppointmentId(''); setPlanTitle(''); setPlanContent(''); setPlanDeadlineAt('');
    setRecordPlanId(''); setRecordTitle(''); setRecordContent(''); setRecordDeadlineAt('');
    setCreateModalOpen(true);
    loadParentOptions();
  }

  async function loadParentOptions() {
    try {
      const appts = await drillAppointmentsApi.list();
      setAppointmentOptions(appts.map(a => ({ id: a.id, title: a.title })));
    } catch {}
    try {
      const plans = await drillPlansApi.list();
      setPlanOptions(plans.map(p => ({ id: p.id, title: p.title })));
    } catch {}
  }

  async function handleCreate() {
    const user = state.user;
    if (!user) { setCreateError('未登录'); return; }
    setCreateLoading(true);
    setCreateError('');
    try {
      let newId: string;
      if (activeTab() === 'appointment') {
        if (!apptTitle().trim()) { setCreateError('请填写标题'); setCreateLoading(false); return; }
        const scheduledAtVal = apptScheduledAt()
          ? datetimeLocalToBackend(apptScheduledAt())
          : datetimeLocalToBackend(new Date().toISOString().slice(0, 16));
        const deadlineAtVal = datetimeLocalToBackend(apptDeadlineAt());
        const data = await drillAppointmentsApi.create({
          title: apptTitle(),
          drill_type: apptDrillType(),
          location: apptLocation(),
          scheduled_at: scheduledAtVal,
          applicant_id: user.id,
          deadline_at: deadlineAtVal,
        });
        newId = data.id;
      } else if (activeTab() === 'plan') {
        if (!planTitle().trim()) { setCreateError('请填写标题'); setCreateLoading(false); return; }
        if (!planAppointmentId()) { setCreateError('请选择关联的演练预约'); setCreateLoading(false); return; }
        const deadlineAtVal = datetimeLocalToBackend(planDeadlineAt());
        const data = await drillPlansApi.create({
          appointment_id: planAppointmentId(),
          title: planTitle(),
          plan_content: planContent(),
          deadline_at: deadlineAtVal,
          operator_id: user.id,
        });
        newId = data.id;
      } else {
        if (!recordTitle().trim()) { setCreateError('请填写标题'); setCreateLoading(false); return; }
        if (!recordPlanId()) { setCreateError('请选择关联的演练方案'); setCreateLoading(false); return; }
        const deadlineAtVal = datetimeLocalToBackend(recordDeadlineAt());
        const data = await drillRecordsApi.create({
          plan_id: recordPlanId(),
          title: recordTitle(),
          record_content: recordContent(),
          deadline_at: deadlineAtVal,
          operator_id: user.id,
        });
        newId = data.id;
      }
      setCreateModalOpen(false);
      emit({ type: 'drill:updated', businessType: activeTab() });
      loadData();
      navigate(`/detail/${activeTab()}/${newId}`);
    } catch (e: any) {
      setCreateError(e.message || '创建失败');
    } finally {
      setCreateLoading(false);
    }
  }

  function renderGroupCard(title: string, color: string, rows: AnyRow[], badgeColor: string) {
    if (rows.length === 0) return null;
    const allSelected = rows.length > 0 && rows.every(r => selectedIds().has(r.id));

    return (
      <Card mt="3" borderLeft="4px solid" borderLeftColor={color}>
        <CardHeader pb="2">
          <HStack>
            <Heading size="sm" color={color}>{title}</Heading>
            <Badge colorScheme={badgeColor}>{rows.length}</Badge>
            <Spacer />
            <label style={{ cursor: 'pointer', 'font-size': '14px' }}>
              <input
                type="checkbox"
                checked={allSelected}
                onChange={() => toggleSelectAll(rows)}
                style={{ 'margin-right': '6px' }}
              />
              全选本分组
            </label>
          </HStack>
        </CardHeader>
        <CardBody pt="0">
          <Box overflowX="auto">
            <Table size="sm">
              <Thead>
                <Tr>
                  <Th w="40px"></Th>
                  <Th w="80px">ID</Th>
                  <Th>标题</Th>
                  <Th w="180px">{getExtraLabel()}</Th>
                  <Th w="200px">时间/内容摘要</Th>
                  <Th w="100px">状态</Th>
                  <Th w="160px">截止日期</Th>
                  <Th w="160px">创建时间</Th>
                  <Th w="100px">操作</Th>
                </Tr>
              </Thead>
              <Tbody>
                <For each={rows}>
                  {(row) => (
                    <Tr bg={getRowBg(row)}>
                      <Td>
                        <input
                          type="checkbox"
                          checked={selectedIds().has(row.id)}
                          onChange={() => toggleSelect(row.id)}
                        />
                      </Td>
                      <Td fontSize="xs" color="neutral.500">{row.id.slice(0, 8)}...</Td>
                      <Td fontWeight="medium">{row.title}</Td>
                      <Td fontSize="sm">{getExtraValue(row)}</Td>
                      <Td fontSize="sm" color="neutral.600">{getSummary(row)}</Td>
                      <Td>
                        <Badge colorScheme={STATUS_COLORS[row.status]}>
                          {STATUS_LABELS[row.status]}
                        </Badge>
                      </Td>
                      <Td
                        fontSize="sm"
                        color={row.overdue ? 'danger.600' : row.approaching ? 'warning.600' : 'neutral.700'}
                        fontWeight={row.overdue || row.approaching ? 'bold' : 'normal'}
                      >
                        {formatDate(row.deadline_at)}
                        {row.overdue && <span style={{ 'margin-left': '4px' }}>⚠️逾期</span>}
                        {!row.overdue && row.approaching && <span style={{ 'margin-left': '4px' }}>⏰临期</span>}
                      </Td>
                      <Td fontSize="sm" color="neutral.500">{formatDate(row.created_at)}</Td>
                      <Td>
                        <A href={`/detail/${activeTab()}/${row.id}`}>
                          <Button size="xs" variant="ghost" colorScheme="danger">
                            查看
                          </Button>
                        </A>
                      </Td>
                    </Tr>
                  )}
                </For>
              </Tbody>
            </Table>
          </Box>
        </CardBody>
      </Card>
    );
  }

  return (
    <VStack spacing="4" align="stretch">
      <Card>
        <CardBody>
          <Tabs
            value={activeTab()}
            onChange={(v: any) => {
              setActiveTab(v as TabKey);
              setSelectedIds(new Set<string>());
            }}
            colorScheme="danger"
          >
            <TabList>
              {(Object.keys(TAB_LABELS) as TabKey[]).map((k) => (
                <Tab value={k}>{TAB_LABELS[k]}</Tab>
              ))}
            </TabList>

            <TabPanels>
              {(Object.keys(TAB_LABELS) as TabKey[]).map((k) => (
                <TabPanel value={k}>
                  <VStack spacing="3" align="stretch" pt="3">
                    <HStack>
                      <InputGroup w="320px">
                        <Input
                          placeholder="搜索标题关键词..."
                          value={keyword()}
                          onInput={(e: Event) => setKeyword((e.target as HTMLInputElement).value)}
                        />
                      </InputGroup>
                      <Select
                        w="160px"
                        value={statusFilter()}
                        onChange={(v: any) => setStatusFilter(v as string)}
                      >
                        {STATUS_FILTERS.map((f) => (
                          <Option value={f.value}>{f.label}</Option>
                        ))}
                      </Select>
                      <Button
                        size="sm"
                        variant="outline"
                        colorScheme="neutral"
                        onClick={loadData}
                        loading={loading()}
                      >
                        🔄 刷新
                      </Button>
                      <Spacer />
                      <HStack>
                        {canShowAddButton() && (
                          <Button size="sm" colorScheme="danger" variant="outline" onClick={openCreateModal}>
                            + 新增
                          </Button>
                        )}
                        {selectedIds().size > 0 && (
                          <Button
                            size="sm"
                            colorScheme="danger"
                            onClick={goToBatch}
                          >
                            批量处理 ({selectedIds().size})
                          </Button>
                        )}
                      </HStack>
                    </HStack>

                    {error() && (
                      <Alert status="warning">
                        <AlertIcon />
                        <Text size="sm">{error()}</Text>
                      </Alert>
                    )}

                    {(() => {
                      const grouped = getGroupedData();
                      const total = grouped.overdue.length + grouped.approaching.length + grouped.normal.length;
                      if (total === 0 && !loading()) {
                        return (
                          <Box py="12" textAlign="center">
                            <Text color="neutral.500">暂无数据</Text>
                          </Box>
                        );
                      }
                      return (
                        <>
                          {renderGroupCard('逾期 (红色警示)', 'danger.500', grouped.overdue, 'danger')}
                          {renderGroupCard('临期 (橙色警告)', 'warning.500', grouped.approaching, 'warning')}
                          {renderGroupCard('正常', 'neutral.500', grouped.normal, 'neutral')}
                        </>
                      );
                    })()}

                    <HStack justify="flex-end" spacing="2" pt="2">
                      <Text size="sm" color="neutral.500">
                        共 {getData().length} 条记录
                        {selectedIds().size > 0 && `，已选 ${selectedIds().size} 条`}
                      </Text>
                    </HStack>
                  </VStack>
                </TabPanel>
              ))}
            </TabPanels>
          </Tabs>
        </CardBody>
      </Card>

      <Modal opened={createModalOpen()} onClose={() => setCreateModalOpen(false)} size="lg">
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>新增{TAB_LABELS[activeTab()]}</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            {createError() && (
              <Alert status="warning" mb="$3">
                <AlertIcon />
                <Text size="sm">{createError()}</Text>
              </Alert>
            )}

            {activeTab() === 'appointment' && (
              <VStack spacing="$3" align="stretch">
                <FormControl>
                  <FormLabel>标题</FormLabel>
                  <Input value={apptTitle()} onInput={(e: Event) => setApptTitle((e.target as HTMLInputElement).value)} placeholder="请输入标题" />
                </FormControl>
                <FormControl>
                  <FormLabel>演练类型</FormLabel>
                  <Input value={apptDrillType()} onInput={(e: Event) => setApptDrillType((e.target as HTMLInputElement).value)} placeholder="请输入演练类型" />
                </FormControl>
                <FormControl>
                  <FormLabel>地点</FormLabel>
                  <Input value={apptLocation()} onInput={(e: Event) => setApptLocation((e.target as HTMLInputElement).value)} placeholder="请输入地点" />
                </FormControl>
                <FormControl>
                  <FormLabel>预约时间</FormLabel>
                  <Input type="datetime-local" value={apptScheduledAt()} onInput={(e: Event) => setApptScheduledAt((e.target as HTMLInputElement).value)} />
                </FormControl>
                <FormControl>
                  <FormLabel>截止日期</FormLabel>
                  <Input type="datetime-local" value={apptDeadlineAt()} onInput={(e: Event) => setApptDeadlineAt((e.target as HTMLInputElement).value)} />
                </FormControl>
              </VStack>
            )}

            {activeTab() === 'plan' && (
              <VStack spacing="$3" align="stretch">
                <FormControl>
                  <FormLabel>关联演练预约</FormLabel>
                  <Select value={planAppointmentId()} onChange={(v: any) => setPlanAppointmentId(v as string)} placeholder="请选择关联预约">
                    <Option value="">请选择关联预约</Option>
                    <For each={appointmentOptions()}>
                      {(opt) => <Option value={opt.id}>{opt.title}</Option>}
                    </For>
                  </Select>
                </FormControl>
                <FormControl>
                  <FormLabel>标题</FormLabel>
                  <Input value={planTitle()} onInput={(e: Event) => setPlanTitle((e.target as HTMLInputElement).value)} placeholder="请输入标题" />
                </FormControl>
                <FormControl>
                  <FormLabel>方案内容</FormLabel>
                  <Textarea value={planContent()} onInput={(e: Event) => setPlanContent((e.target as HTMLTextAreaElement).value)} placeholder="请输入方案内容" rows={4} />
                </FormControl>
                <FormControl>
                  <FormLabel>截止日期</FormLabel>
                  <Input type="datetime-local" value={planDeadlineAt()} onInput={(e: Event) => setPlanDeadlineAt((e.target as HTMLInputElement).value)} />
                </FormControl>
              </VStack>
            )}

            {activeTab() === 'record' && (
              <VStack spacing="$3" align="stretch">
                <FormControl>
                  <FormLabel>关联演练方案</FormLabel>
                  <Select value={recordPlanId()} onChange={(v: any) => setRecordPlanId(v as string)} placeholder="请选择关联方案">
                    <Option value="">请选择关联方案</Option>
                    <For each={planOptions()}>
                      {(opt) => <Option value={opt.id}>{opt.title}</Option>}
                    </For>
                  </Select>
                </FormControl>
                <FormControl>
                  <FormLabel>标题</FormLabel>
                  <Input value={recordTitle()} onInput={(e: Event) => setRecordTitle((e.target as HTMLInputElement).value)} placeholder="请输入标题" />
                </FormControl>
                <FormControl>
                  <FormLabel>记录内容</FormLabel>
                  <Textarea value={recordContent()} onInput={(e: Event) => setRecordContent((e.target as HTMLTextAreaElement).value)} placeholder="请输入记录内容" rows={4} />
                </FormControl>
                <FormControl>
                  <FormLabel>截止日期</FormLabel>
                  <Input type="datetime-local" value={recordDeadlineAt()} onInput={(e: Event) => setRecordDeadlineAt((e.target as HTMLInputElement).value)} />
                </FormControl>
              </VStack>
            )}
          </ModalBody>
          <ModalFooter>
            <Button variant="ghost" onClick={() => setCreateModalOpen(false)}>取消</Button>
            <Button colorScheme="danger" ml="$3" onClick={handleCreate} loading={createLoading()}>提交</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </VStack>
  );
}
