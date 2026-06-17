import { createSignal, onMount, For, Show } from 'solid-js';
import { useSearchParams, A } from '@solidjs/router';
import {
  Box,
  VStack,
  Card,
  CardHeader,
  CardBody,
  Heading,
  HStack,
  Button,
  Text,
  Textarea,
  Badge,
  Alert,
  AlertIcon,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  Select,
  Option,
  FormControl,
  FormLabel,
  Divider,
  Spacer,
  Tag,
  Checkbox,
  SimpleGrid,
} from '@hope-ui/solid';
import { drillAppointmentsApi } from '../../api/modules/drillAppointments';
import { drillPlansApi } from '../../api/modules/drillPlans';
import { drillRecordsApi } from '../../api/modules/drillRecords';
import { useAuth } from '../../stores/auth';
import { emit } from '../../utils/eventBus';
import { formatDisplayDate } from '../../utils/dateUtils';
import type {
  BusinessType,
  Status,
  AnomalyCauseType,
  DrillAppointment,
  DrillPlan,
  DrillRecord,
  BatchResult,
  BatchRequest,
} from '../../types';

const BUSINESS_TYPE_LABELS: Record<BusinessType, string> = {
  appointment: '演练预约',
  plan: '方案审核',
  record: '消防演练单登记',
};

const STATUS_COLORS: Record<Status, string> = {
  '待审核': 'warning',
  '审核通过': 'success',
  '已同步': 'info',
  '已拒绝': 'danger',
  '已归档': 'neutral',
};

const ACTION_OPTIONS: Array<{ value: BatchRequest['action']; label: string }> = [
  { value: 'approve', label: '审核通过' },
  { value: 'sync', label: '标记已同步' },
  { value: 'reject', label: '拒绝' },
];

const ANOMALY_MESSAGES: Record<AnomalyCauseType, string> = {
  '缺证据': '以下条目缺少必填证据材料，请在详情页补正后重试',
  '越权': '您当前身份无权限处理以下条目，请切换身份或联系管理员',
  '旧版本': '以下条目已被他人修改，请刷新列表获取最新版本后重试',
  '状态冲突': '以下条目状态已变更，不再符合批量操作条件，请返回列表确认最新状态',
};

const ANOMALY_COLORS: Record<AnomalyCauseType, 'warning' | 'danger' | 'neutral' | 'accent'> = {
  '缺证据': 'warning',
  '越权': 'danger',
  '旧版本': 'neutral',
  '状态冲突': 'danger',
};

type AnyRow = (DrillAppointment | DrillPlan | DrillRecord) & { overdue?: boolean; approaching?: boolean };

interface FailuresGroup {
  type: AnomalyCauseType;
  items: { id: string; message: string }[];
}

export default function BatchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { state } = useAuth();

  const type = () => (searchParams.type as BusinessType) || 'appointment';
  const idsParam = () => searchParams.ids || '';

  const [loading, setLoading] = createSignal(false);
  const [items, setItems] = createSignal<AnyRow[]>([]);
  const [selected, setSelected] = createSignal<Set<string>>(new Set<string>());
  const [action, setAction] = createSignal<BatchRequest['action']>('approve');
  const [anomalyReason, setAnomalyReason] = createSignal('');
  const [executing, setExecuting] = createSignal(false);
  const [result, setResult] = createSignal<BatchResult | null>(null);
  const [error, setError] = createSignal<string>('');

  async function loadItems() {
    const idsStr = idsParam();
    if (!idsStr) return;
    const ids = idsStr.split(',').filter(Boolean);
    if (ids.length === 0) return;

    setLoading(true);
    setError('');
    setResult(null);

    try {
      let listApi: any;
      if (type() === 'appointment') listApi = drillAppointmentsApi;
      else if (type() === 'plan') listApi = drillPlansApi;
      else listApi = drillRecordsApi;

      const allData = await listApi.list();
      const filtered = (allData as AnyRow[]).filter(r => ids.includes(r.id));

      setItems(filtered);
      setSelected(new Set<string>(filtered.map(r => r.id)));
    } catch (e: any) {
      setError(e.message || '加载失败');
      setItems([]);
      setSelected(new Set<string>());
    } finally {
      setLoading(false);
    }
  }

  onMount(() => {
    loadItems();
  });

  function formatDate(s: string): string {
    return formatDisplayDate(s);
  }

  function toggleItem(id: string) {
    const next = new Set<string>(selected());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  }

  function toggleAll() {
    if (selected().size === items().length) {
      setSelected(new Set<string>());
    } else {
      setSelected(new Set<string>(items().map(i => i.id)));
    }
  }

  function removeIdFromParams(id: string) {
    const currentIds = idsParam().split(',').filter(Boolean);
    const newIds = currentIds.filter(i => i !== id);
    setSearchParams({ type: type(), ids: newIds.join(',') }, { replace: true });
  }

  function removeFromList(id: string) {
    setItems(prev => prev.filter(i => i.id !== id));
    const next = new Set<string>(selected());
    next.delete(id);
    setSelected(next);
    removeIdFromParams(id);
  }

  async function execute() {
    if (selected().size === 0) {
      setError('请至少选择一条记录');
      setTimeout(() => setError(''), 3000);
      return;
    }
    if (action() === 'reject' && !anomalyReason().trim()) {
      setError('拒绝操作必须填写异常原因');
      setTimeout(() => setError(''), 3000);
      return;
    }
    if (!state.user) {
      setError('未登录');
      return;
    }

    setExecuting(true);
    setError('');
    setResult(null);

    try {
      const payload: BatchRequest = {
        ids: Array.from(selected()),
        action: action(),
        operator_id: state.user.id,
      };
      if (action() === 'reject') {
        payload.anomaly_reason = anomalyReason();
      }

      let batchResult: BatchResult;
      if (type() === 'appointment') {
        batchResult = await drillAppointmentsApi.batch(payload);
      } else if (type() === 'plan') {
        batchResult = await drillPlansApi.batch(payload);
      } else {
        batchResult = await drillRecordsApi.batch(payload);
      }
      setResult(batchResult);

      emit({
        type: 'drill:batch:completed',
        businessType: type(),
        ids: batchResult.success_ids,
      });

      const successSet = new Set(batchResult.success_ids);
      const remainingItems = items().filter(i => !successSet.has(i.id));
      setItems(remainingItems);
      const nextSel = new Set<string>(selected());
      batchResult.success_ids.forEach(id => nextSel.delete(id));
      setSelected(nextSel);
      const remainingIds = remainingItems.map(i => i.id);
      setSearchParams({ type: type(), ids: remainingIds.join(',') }, { replace: true });
    } catch (e: any) {
      setError(e.message || '执行失败');
    } finally {
      setExecuting(false);
    }
  }

  function groupFailures(): FailuresGroup[] {
    const r = result();
    if (!r) return [];
    const groups: Record<AnomalyCauseType, FailuresGroup> = {
      '缺证据': { type: '缺证据', items: [] },
      '越权': { type: '越权', items: [] },
      '旧版本': { type: '旧版本', items: [] },
      '状态冲突': { type: '状态冲突', items: [] },
    };
    r.failures.forEach(f => {
      if (groups[f.cause_type]) {
        groups[f.cause_type].items.push({ id: f.id, message: f.message });
      } else {
        groups['状态冲突'].items.push({ id: f.id, message: f.message });
      }
    });
    return (Object.values(groups) as FailuresGroup[]).filter(g => g.items.length > 0);
  }

  return (
    <VStack spacing="4" align="stretch">
      <Card>
        <CardHeader>
          <HStack wrap="wrap" spacing="3">
            <A href="/">
              <Button size="sm" variant="ghost" colorScheme="neutral">← 返回列表</Button>
            </A>
            <Heading size="md">批量处理 - {BUSINESS_TYPE_LABELS[type()]}</Heading>
            <Spacer />
            <Tag colorScheme="danger">{selected().size} / {items().length} 条已选</Tag>
          </HStack>
        </CardHeader>
      </Card>

      <Show when={error()}>
        <Alert status="danger">
          <AlertIcon />
          {error()}
        </Alert>
      </Show>

      <Show when={result() && result()!.success_ids.length > 0}>
        <Alert status="success">
          <AlertIcon />
          <VStack align="stretch" spacing="2" w="100%">
            <HStack spacing="2" wrap="wrap">
              <Text fontWeight="bold">✅ 操作成功</Text>
              <Badge colorScheme="success">{result()!.success_ids.length} 条</Badge>
            </HStack>
            <HStack spacing="1" wrap="wrap">
              <For each={result()!.success_ids}>
                {(id) => (
                  <A href={`/detail/${type()}/${id}`}>
                    <Badge colorScheme="success" variant="outline" cursor="pointer" _hover={{ bg: 'success.50' }}>
                      查看详情: {id.slice(0, 8)}...
                    </Badge>
                  </A>
                )}
              </For>
            </HStack>
          </VStack>
        </Alert>
      </Show>

      <Show when={result() && groupFailures().length > 0}>
        <For each={groupFailures()}>
          {(group) => (
            <Alert status={ANOMALY_COLORS[group.type] === 'warning' ? 'warning' : 'danger'}>
              <AlertIcon />
              <VStack align="stretch" spacing="2" w="100%">
                <HStack spacing="2" wrap="wrap">
                  <Badge colorScheme={ANOMALY_COLORS[group.type]}>
                    {group.type}
                  </Badge>
                  <Text fontWeight="bold">{group.items.length} 条失败</Text>
                </HStack>
                <Text size="sm">{ANOMALY_MESSAGES[group.type]}</Text>
                <SimpleGrid columns={{ '@initial': 1, '@md': 2, '@lg': 3 }} spacing="2" pt="1">
                  <For each={group.items}>
                    {(item) => (
                      <Box
                        p="2"
                        bg="white"
                        rounded="md"
                        borderWidth="1px"
                        borderColor="neutral.200"
                      >
                        <HStack justify="space-between" mb="1">
                          <A href={`/detail/${type()}/${item.id}`}>
                            <Badge colorScheme="danger" variant="outline" cursor="pointer">
                              去处理: {item.id.slice(0, 8)}...
                            </Badge>
                          </A>
                        </HStack>
                        {item.message && item.message !== group.type && (
                          <Text size="xs" color="neutral.600">
                            {item.message}
                          </Text>
                        )}
                      </Box>
                    )}
                  </For>
                </SimpleGrid>
              </VStack>
            </Alert>
          )}
        </For>
      </Show>

      <Card>
        <CardBody>
          <VStack align="stretch" spacing="3">
            <Heading size="sm">待处理记录</Heading>
            {loading() ? (
              <Text py="6" textAlign="center" color="neutral.500">加载中...</Text>
            ) : items().length === 0 ? (
              <Text py="8" textAlign="center" color="neutral.500">
                {result() && result()!.success_ids.length > 0
                  ? '所有选中条目已处理完成 ✅'
                  : '暂无待处理记录'}
              </Text>
            ) : (
              <Box overflowX="auto">
                <Table size="sm">
                  <Thead>
                    <Tr>
                      <Th w="40px">
                        <Checkbox
                          checked={items().length > 0 && selected().size === items().length}
                          onChange={toggleAll}
                        />
                      </Th>
                      <Th w="80px">ID</Th>
                      <Th>标题</Th>
                      <Th w="100px">状态</Th>
                      <Th w="160px">截止日期</Th>
                      <Th w="160px">创建时间</Th>
                      <Th w="80px">操作</Th>
                    </Tr>
                  </Thead>
                  <Tbody>
                    <For each={items()}>
                      {(row) => (
                        <Tr
                          bg={
                            row.overdue ? '#fef2f2' :
                            row.approaching ? '#fff7ed' : ''
                          }
                        >
                          <Td>
                            <Checkbox
                              checked={selected().has(row.id)}
                              onChange={() => toggleItem(row.id)}
                            />
                          </Td>
                          <Td fontSize="xs" color="neutral.500">{row.id.slice(0, 8)}...</Td>
                          <Td fontWeight="medium">{row.title}</Td>
                          <Td>
                            <Badge colorScheme={STATUS_COLORS[row.status]}>
                              {row.status}
                            </Badge>
                          </Td>
                          <Td
                            fontSize="sm"
                            color={
                              row.overdue ? 'danger.600' :
                              row.approaching ? 'warning.600' : 'neutral.700'
                            }
                          >
                            {formatDate(row.deadline_at)}
                            {row.overdue && ' ⚠️'}
                          </Td>
                          <Td fontSize="sm" color="neutral.500">{formatDate(row.created_at)}</Td>
                          <Td>
                            <Button
                              size="xs"
                              variant="ghost"
                              colorScheme="neutral"
                              onClick={() => removeFromList(row.id)}
                            >
                              移除
                            </Button>
                          </Td>
                        </Tr>
                      )}
                    </For>
                  </Tbody>
                </Table>
              </Box>
            )}
          </VStack>
        </CardBody>
      </Card>

      <Card>
        <CardBody>
          <VStack align="stretch" spacing="4">
            <Heading size="sm">操作配置</Heading>
            <FormControl>
              <FormLabel>操作类型</FormLabel>
              <Select
                value={action()}
                onChange={(v: any) => setAction(v as BatchRequest['action'])}
              >
                {ACTION_OPTIONS.map(o => (
                  <Option value={o.value}>{o.label}</Option>
                ))}
              </Select>
            </FormControl>

            <FormControl>
              <FormLabel>操作人 (当前用户自动填充)</FormLabel>
              <Box
                p="3"
                bg="neutral.50"
                rounded="md"
                borderWidth="1px"
                borderColor="neutral.200"
              >
                <Text fontSize="sm">
                  <Text as="span" fontWeight="medium">{state.user?.username || '-'}</Text>
                  <Text as="span" color="neutral.500" ml="2">
                    (ID: {state.user?.id?.slice(0, 12) || '-'})
                  </Text>
                  <Tag size="sm" colorScheme="danger" ml="2">
                    {state.user?.role || '-'}
                  </Tag>
                </Text>
              </Box>
            </FormControl>

            <Show when={action() === 'reject'}>
              <FormControl required>
                <FormLabel>异常原因（拒绝时必填）</FormLabel>
                <Textarea
                  rows={4}
                  placeholder="请详细说明拒绝原因..."
                  value={anomalyReason()}
                  onInput={(e: Event) => setAnomalyReason((e.target as HTMLTextAreaElement).value)}
                />
              </FormControl>
            </Show>

            <Divider />

            <VStack align="start" spacing="1" fontSize="xs" color="neutral.500">
              <Text>💡 <b>审核通过</b>：需「防火监督员」身份，条目状态必须为「待审核」，且已提供证据材料</Text>
              <Text>💡 <b>标记已同步</b>：需「站点负责人」身份，条目状态必须为「审核通过」</Text>
              <Text>💡 <b>拒绝</b>：需「防火监督员」身份，条目状态必须为「待审核」，必填异常原因</Text>
            </VStack>
          </VStack>
        </CardBody>
      </Card>

      <Card>
        <CardBody>
          <HStack justify="flex-end" spacing="2" wrap="wrap">
            <A href="/">
              <Button variant="outline" colorScheme="neutral">
                返回列表
              </Button>
            </A>
            <Button
              colorScheme="danger"
              loading={executing()}
              loadingText="处理中..."
              disabled={selected().size === 0 || (action() === 'reject' && !anomalyReason().trim())}
              onClick={execute}
            >
              {executing() ? '执行中' : `确认执行 (${selected().size}条)`}
            </Button>
          </HStack>
        </CardBody>
      </Card>
    </VStack>
  );
}
