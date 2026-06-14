import type {
  HarvestRecord,
  HarvestStatus,
  ImportBatch,
  ImportRecord,
  DiffRecord,
  StatisticsData,
  RoleStatistics,
  Attachment,
  ProcessingLog,
} from '@/types';

const now = new Date();
const daysAgo = (days: number) => {
  const d = new Date(now);
  d.setDate(d.getDate() - days);
  return d.toISOString();
};

const createAttachments = (count: number): Attachment[] => {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    recordId: 1,
    fileName: `证据照片${i + 1}.jpg`,
    fileType: 'image/jpeg',
    fileSize: 1024 * 1024 * (i + 1),
    fileUrl: `https://example.com/photo-${i + 1}.jpg`,
    uploadedBy: '张三',
    category: 'EVIDENCE' as const,
    createdAt: daysAgo(i + 1),
  }));
};

const createProcessingLogs = (status: HarvestStatus): ProcessingLog[] => {
  const records: ProcessingLog[] = [
    {
      id: 1,
      recordId: 1,
      action: '提交采收记录',
      fromStatus: null,
      toStatus: 'PENDING',
      operatorId: 1,
      operatorName: '张三',
      remark: '',
      evidenceIds: [],
      createdAt: daysAgo(5),
    },
  ];

  if (status !== 'PENDING') {
    records.push({
      id: 2,
      recordId: 1,
      action: '接单',
      fromStatus: 'PENDING',
      toStatus: 'ACCEPTED',
      operatorId: 2,
      operatorName: '李四',
      remark: '',
      evidenceIds: [],
      createdAt: daysAgo(4),
    });
  }

  if (status === 'PASSED' || status === 'REVIEWED' || status === 'ARCHIVED') {
    records.push({
      id: 3,
      recordId: 1,
      action: '验收通过',
      fromStatus: 'ACCEPTED',
      toStatus: 'PASSED',
      operatorId: 2,
      operatorName: '李四',
      remark: '现场核验无误，质量合格',
      evidenceIds: [1, 2],
      createdAt: daysAgo(3),
    });
  }

  if (status === 'REVIEWED' || status === 'ARCHIVED') {
    records.push({
      id: 4,
      recordId: 1,
      action: '复核通过',
      fromStatus: 'PASSED',
      toStatus: 'REVIEWED',
      operatorId: 3,
      operatorName: '王五',
      remark: '资料齐全，同意归档',
      evidenceIds: [],
      createdAt: daysAgo(2),
    });
  }

  if (status === 'ARCHIVED') {
    records.push({
      id: 5,
      recordId: 1,
      action: '归档完成',
      fromStatus: 'REVIEWED',
      toStatus: 'ARCHIVED',
      operatorId: 0,
      operatorName: '系统',
      remark: '',
      evidenceIds: [],
      createdAt: daysAgo(1),
    });
  }

  if (status === 'RETURNED') {
    records.push({
      id: 2,
      recordId: 1,
      action: '退回补正',
      fromStatus: 'ACCEPTED',
      toStatus: 'RETURNED',
      operatorId: 2,
      operatorName: '李四',
      remark: '缺少采收现场照片，请补充',
      evidenceIds: [],
      createdAt: daysAgo(3),
    });
  }

  if (status === 'LACK_OF_MATERIAL') {
    records.push({
      id: 2,
      recordId: 1,
      action: '标记缺材料',
      fromStatus: 'ACCEPTED',
      toStatus: 'LACK_OF_MATERIAL',
      operatorId: 2,
      operatorName: '李四',
      remark: '缺少质量检测报告',
      evidenceIds: [],
      createdAt: daysAgo(3),
    });
  }

  return records;
};

const statuses: HarvestStatus[] = [
  'PENDING',
  'PENDING',
  'ACCEPTED',
  'ACCEPTED',
  'PASSED',
  'PASSED',
  'REVIEWED',
  'ARCHIVED',
  'ARCHIVED',
  'RETURNED',
  'LACK_OF_MATERIAL',
  'OVERDUE',
];

const titles = ['小麦采收', '水稻采收', '玉米采收', '大豆采收', '棉花采收', '花生采收', '油菜采收', '马铃薯采收'];
const cropTypes = ['春小麦', '冬小麦', '早稻', '晚稻', '春玉米', '夏玉米'];
const fieldLocations = ['一号田', '二号田', '三号田', '四号田', '五号田', '六号田'];
const handlers = ['张三', '赵六', '孙七', '周八', '吴九'];

export const mockHarvestList: HarvestRecord[] = Array.from({ length: 20 }, (_, i) => {
  const status = statuses[i % statuses.length];
  return {
    id: i + 1,
    recordNo: `HS${2024001 + i}`,
    title: titles[i % titles.length],
    cropType: cropTypes[i % cropTypes.length],
    quantity: Math.floor(Math.random() * 5000) + 500,
    unit: '公斤',
    harvestDate: daysAgo(i + 1).split('T')[0],
    fieldLocation: fieldLocations[i % fieldLocations.length],
    status,
    currentHandler: handlers[i % handlers.length],
    version: 1,
    createdBy: '张三',
    remark: `${titles[i % titles.length]}记录，长势良好，品质优良。`,
    createdAt: daysAgo(i + 2),
    updatedAt: daysAgo(i + 1),
  };
});

export const mockImportBatches: ImportBatch[] = [
  {
    id: 1,
    batchNo: 'IMP2024001',
    source: '线下台账导入',
    totalCount: 50,
    successCount: 48,
    failCount: 2,
    status: 'completed',
    importedAt: daysAgo(3),
    importedBy: '张三',
    remark: '第一批导入',
  },
  {
    id: 2,
    batchNo: 'IMP2024002',
    source: 'Excel批量导入',
    totalCount: 30,
    successCount: 30,
    failCount: 0,
    status: 'completed',
    importedAt: daysAgo(5),
    importedBy: '李四',
  },
  {
    id: 3,
    batchNo: 'IMP2024003',
    source: 'CSV文件导入',
    totalCount: 100,
    successCount: 0,
    failCount: 0,
    status: 'processing',
    importedAt: daysAgo(0),
    importedBy: '王五',
  },
  {
    id: 4,
    batchNo: 'IMP2024004',
    source: '线下台账导入',
    totalCount: 25,
    successCount: 20,
    failCount: 5,
    status: 'completed',
    importedAt: daysAgo(7),
    importedBy: '张三',
  },
];

export const mockImportRecords: ImportRecord[] = Array.from({ length: 50 }, (_, i) => ({
  id: i + 1,
  batchId: 1,
  lineNo: i + 1,
  data: {
    recordNo: `HS${2024100 + i}`,
    title: titles[i % titles.length],
    cropType: cropTypes[i % cropTypes.length],
    harvestDate: daysAgo(i + 1).split('T')[0],
    quantity: Math.floor(Math.random() * 5000) + 500,
    unit: '公斤',
    fieldLocation: fieldLocations[i % fieldLocations.length],
    currentHandler: handlers[i % handlers.length],
  },
  status: i < 48 ? 'success' : 'fail',
  errorMessage: i >= 48 ? '田间编号不存在，请核对后重试' : undefined,
}));

export const mockDiffRecords: DiffRecord[] = [
  {
    id: 'diff-1',
    fieldName: '采收数量',
    onlineValue: '5000公斤',
    offlineValue: '5200公斤',
    diffType: 'modify',
  },
  {
    id: 'diff-2',
    fieldName: '采收日期',
    onlineValue: '2024-06-15',
    offlineValue: '2024-06-16',
    diffType: 'modify',
  },
  {
    id: 'diff-3',
    fieldName: '处理人',
    onlineValue: '张三',
    offlineValue: '张三',
    diffType: 'modify',
  },
  {
    id: 'diff-4',
    fieldName: '新增记录',
    onlineValue: '-',
    offlineValue: 'HS2024099',
    diffType: 'add',
  },
  {
    id: 'diff-5',
    fieldName: '缺失记录',
    onlineValue: 'HS2024088',
    offlineValue: '-',
    diffType: 'delete',
  },
];

export const mockStatistics: StatisticsData = {
  total: 20,
  pending: 2,
  accepted: 2,
  passed: 2,
  reviewed: 1,
  archived: 2,
  abnormal: 3,
};

export const mockRoleStatistics: RoleStatistics[] = [
  { role: 'FIELD_ADMIN', roleName: '田间管理员', count: 8 },
  { role: 'AGRONOMIST', roleName: '农技员', count: 7 },
  { role: 'DIRECTOR', roleName: '合作社主任', count: 5 },
];

export const abnormalReasons = [
  { value: 'LACK_OF_MATERIAL', label: '缺材料' },
  { value: 'OVERDUE', label: '逾期' },
  { value: 'QUALITY_ISSUE', label: '质量问题' },
  { value: 'WRONG_INFO', label: '信息错误' },
  { value: 'OTHER', label: '其他' },
];
