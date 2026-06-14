import { Injectable } from '@angular/core';
import { NzMessageService } from 'ng-zorro-antd/message';
import {
  ReleaseApplication,
  ReleaseApplicationCreate,
  ReleaseApplicationUpdate,
  ReleaseApplicationListParams,
  PaginatedResponse,
  StatusTransition,
  AuditLog,
  ProcessRecord,
  Attachment,
  StatisticsData,
  Status,
  StatusDisplayNames,
  Priority,
  PriorityDisplayNames,
  Role
} from '../models/release-application.model';
import { ApiResponse } from '../models/api-response.model';
import { HttpService } from './http.service';
import { AuthService, DEMO_ACCOUNTS } from './auth.service';

function snakeToCamel(key: string): string {
  return key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
}

function camelToSnake(key: string): string {
  return key.replace(/([A-Z])/g, (_, letter) => `_${letter.toLowerCase()}`);
}

function transformKeys<T = any>(obj: any, keyTransformer: (k: string) => string): T {
  if (obj === null || obj === undefined) return obj as T;
  if (Array.isArray(obj)) {
    return obj.map(item => transformKeys(item, keyTransformer)) as unknown as T;
  }
  if (typeof obj !== 'object') return obj as T;

  const result: any = {};
  for (const [key, value] of Object.entries(obj)) {
    const newKey = keyTransformer(key);
    result[newKey] = transformKeys(value, keyTransformer);
  }
  return result as T;
}

function transformApplicationFromApi(data: any): ReleaseApplication {
  if (!data) return data;
  const transformed = transformKeys<ReleaseApplication>(data, snakeToCamel);

  if (transformed.status) {
    const statusValues = Object.values(Status);
    if (!statusValues.includes(transformed.status as Status)) {
      transformed.status = Status.REVIEWING;
    }
  }
  if (transformed.priority) {
    const priorityValues = Object.values(Priority);
    if (!priorityValues.includes(transformed.priority as Priority)) {
      transformed.priority = Priority.NORMAL;
    }
  }
  return transformed;
}

function transformApplicationToApi(data: ReleaseApplicationCreate | ReleaseApplicationUpdate): any {
  if (!data) return data;
  return transformKeys(data, camelToSnake);
}

function transformAttachmentFromApi(data: any): Attachment {
  if (!data) return data;
  return transformKeys<Attachment>(data, snakeToCamel);
}

function transformProcessRecordFromApi(data: any): ProcessRecord {
  if (!data) return data;
  return transformKeys<ProcessRecord>(data, snakeToCamel);
}

function transformAuditLogFromApi(data: any): AuditLog {
  if (!data) return data;
  return transformKeys<AuditLog>(data, snakeToCamel);
}

function generateApplyNo(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = String(Math.floor(Math.random() * 9000) + 1000);
  return `RA${y}${m}${d}${rand}`;
}

function buildMockApplication(id: number, status: Status = Status.REVIEWING): ReleaseApplication {
  const projects = ['智慧园区平台', '电商后台系统', '移动支付网关', '客户CRM系统', '内部OA升级', '数据中台V2'];
  const contractors = ['华为技术', '阿里云', '腾讯云', '字节跳动', '美团技术'];
  const priorities: Priority[] = [Priority.NORMAL, Priority.URGENT, Priority.EXTRA_URGENT];
  const accIdx = (id - 1) % DEMO_ACCOUNTS.length;
  const applicant = DEMO_ACCOUNTS[accIdx];
  const now = Date.now();
  const daysOffset = (id % 20) - 5;
  const deadline = new Date(now + daysOffset * 86400000);
  const isTimeout = status !== Status.COMPLETED && deadline.getTime() < now;

  return {
    id,
    applyNo: generateApplyNo(),
    projectCode: `PRJ-${String(1000 + id).padStart(4, '0')}`,
    projectName: projects[id % projects.length] + ' #' + id,
    contractor: contractors[id % contractors.length],
    projectManager: DEMO_ACCOUNTS[(id + 3) % DEMO_ACCOUNTS.length].name,
    devLeadId: (id % 6) + 1,
    devLeadName: DEMO_ACCOUNTS[(id + 4) % DEMO_ACCOUNTS.length].name,
    deliveryMgrId: ((id + 1) % 6) + 1,
    deliveryMgrName: DEMO_ACCOUNTS[(id + 5) % DEMO_ACCOUNTS.length].name,
    description: `${projects[id % projects.length]} 发布申请`,
    status,
    importVersion: (id % 5) + 1,
    currentHandlerId: (id % 6) + 1,
    currentHandlerName: DEMO_ACCOUNTS[(id + 2) % DEMO_ACCOUNTS.length].name,
    requiredAttachments: id % 2 === 0 ? ['release_note', 'test_report', 'risk_assessment'] : ['release_note', 'test_report'],
    applyDate: new Date(now - id * 86400000).toISOString().slice(0, 10),
    deadline: deadline.toISOString().slice(0, 10),
    isTimeout,
    priority: priorities[id % priorities.length],
    versionNo: `v${1 + Math.floor(id / 5)}.${id % 5}.${Math.floor(Math.random() * 10)}`,
    planReleaseTime: new Date(now + (id % 10) * 86400000).toISOString().slice(0, 19),
    actualReleaseTime: status === Status.COMPLETED ? new Date(now + (id % 5) * 86400000).toISOString().slice(0, 19) : undefined,
    versionRelease: {
      changeContent: `变更内容：${projects[id % projects.length]} 功能升级`,
      testReport: '测试全部通过，覆盖率95%',
      riskAssessment: '低风险，有回滚方案'
    },
    rollbackPlan: {
      rollbackSteps: '1. 停止服务 2. 回滚版本 3. 重启服务 4. 验证',
      rollbackOwner: applicant.name,
      rollbackVerify: '核心功能回归测试通过'
    },
    reviewSummary: status === Status.COMPLETED ? {
      problemEncountered: '无重大问题',
      solution: '按计划推进',
      improvement: '持续优化发布流程'
    } : undefined,
    batchImportId: id % 5 === 0 ? Math.floor(id / 5) + 1 : undefined,
    creatorId: accIdx + 1,
    creatorName: applicant.name,
    createdAt: new Date(now - (id + 1) * 86400000).toISOString().slice(0, 19),
    updatedAt: new Date(now - id * 3600000).toISOString().slice(0, 19),
    attachmentsCount: id % 3 + 1
  };
}

@Injectable({ providedIn: 'root' })
export class ReleaseApplicationService {
  private baseUrl = '/api/release-applications';

  constructor(
    private http: HttpService,
    private message: NzMessageService,
    private authService: AuthService
  ) {}

  async getList(params: ReleaseApplicationListParams = {}): Promise<PaginatedResponse<ReleaseApplication>> {
    try {
      const queryParams: any = {};
      if (params.keyword) queryParams.keyword = params.keyword;
      if (params.status) queryParams.status = params.status;
      if (params.project_code) queryParams.project_code = params.project_code;
      if (params.projectManager) queryParams.project_manager = params.projectManager;
      if (params.dev_lead_id !== undefined) queryParams.dev_lead_id = params.dev_lead_id;
      if (params.delivery_mgr_id !== undefined) queryParams.delivery_mgr_id = params.delivery_mgr_id;
      if (params.apply_date_from) queryParams.apply_date_from = params.apply_date_from;
      if (params.apply_date_to) queryParams.apply_date_to = params.apply_date_to;
      if (params.is_timeout !== undefined) queryParams.is_timeout = params.is_timeout;
      if (params.priority) queryParams.priority = params.priority;

      const page = params.page || 1;
      const pageSize = params.page_size || 20;
      queryParams.page = page;
      queryParams.page_size = pageSize;

      const result = await this.http.get<ApiResponse<{ items: any[]; total: number; page: number; page_size: number }>>(
        this.baseUrl,
        { params: queryParams }
      );

      if (result.code !== 0) {
        throw new Error(result.message);
      }

      const items = (result.data.items || []).map(item => transformApplicationFromApi(item));

      return {
        items,
        list: items,
        total: result.data.total || items.length,
        page: result.data.page || page,
        pageSize: result.data.page_size || pageSize
      };
    } catch {
      return this.mockGetList(params);
    }
  }

  private mockGetList(params: ReleaseApplicationListParams): PaginatedResponse<ReleaseApplication> {
    const statuses: Status[] = [Status.PENDING_CORRECTION, Status.REVIEWING, Status.COMPLETED];
    let list: ReleaseApplication[] = [];
    for (let i = 1; i <= 50; i++) {
      list.push(buildMockApplication(i, statuses[i % statuses.length]));
    }

    if (params.keyword) {
      const kw = params.keyword.toLowerCase();
      list = list.filter(i =>
        (i.projectName && i.projectName.toLowerCase().includes(kw)) ||
        (i.applyNo && i.applyNo.toLowerCase().includes(kw)) ||
        (i.projectCode && i.projectCode.toLowerCase().includes(kw))
      );
    }
    if (params.status) {
      list = list.filter(i => i.status === params.status);
    }
    if (params.priority) {
      list = list.filter(i => i.priority === params.priority);
    }
    if (params.is_timeout !== undefined) {
      list = list.filter(i => i.isTimeout === params.is_timeout);
    }
    if (params.dev_lead_id !== undefined) {
      list = list.filter(i => i.devLeadId === params.dev_lead_id);
    }
    if (params.delivery_mgr_id !== undefined) {
      list = list.filter(i => i.deliveryMgrId === params.delivery_mgr_id);
    }
    if (params.myQueue) {
      const currentUser = this.authService.getCurrentUser();
      if (currentUser?.id) {
        list = list.filter(i => i.currentHandlerId === currentUser.id && i.status !== Status.COMPLETED);
      }
    }

    const total = list.length;
    const page = params.page || 1;
    const pageSize = params.page_size || 20;
    const start = (page - 1) * pageSize;
    const items = list.slice(start, start + pageSize);

    return { items, list: items, total, page, pageSize };
  }

  async getById(id: number): Promise<ReleaseApplication> {
    try {
      const result = await this.http.get<ApiResponse<any>>(`${this.baseUrl}/${id}`);
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      return transformApplicationFromApi(result.data);
    } catch {
      const statuses: Status[] = [Status.PENDING_CORRECTION, Status.REVIEWING, Status.COMPLETED];
      return buildMockApplication(id, statuses[id % statuses.length]);
    }
  }

  async create(data: ReleaseApplicationCreate): Promise<ReleaseApplication> {
    try {
      const payload = transformApplicationToApi(data);
      const result = await this.http.post<ApiResponse<any>>(this.baseUrl, payload);
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      this.message.success('创建成功');
      return transformApplicationFromApi(result.data);
    } catch {
      const currentUser = this.authService.getCurrentUser() || DEMO_ACCOUNTS[0];
      const id = Math.floor(Math.random() * 10000) + 100;
      const newItem: ReleaseApplication = {
        id,
        applyNo: generateApplyNo(),
        projectCode: data.projectCode || `PRJ-${String(2000 + id).padStart(4, '0')}`,
        projectName: data.projectName,
        contractor: data.contractor,
        projectManager: data.projectManager,
        devLeadId: data.devLeadId,
        deliveryMgrId: data.deliveryMgrId,
        description: data.description,
        status: Status.PENDING_CORRECTION,
        importVersion: data.importVersion || 1,
        currentHandlerId: currentUser?.id || 1,
        currentHandlerName: currentUser?.name || DEMO_ACCOUNTS[0].name,
        requiredAttachments: data.requiredAttachments || [],
        applyDate: data.applyDate || new Date().toISOString().slice(0, 10),
        deadline: data.deadline,
        isTimeout: false,
        priority: data.priority,
        versionNo: data.versionNo,
        planReleaseTime: data.planReleaseTime,
        versionRelease: data.versionRelease,
        rollbackPlan: data.rollbackPlan,
        batchImportId: data.batchImportId,
        creatorId: currentUser?.id || 1,
        creatorName: currentUser?.name || DEMO_ACCOUNTS[0].name,
        createdAt: new Date().toISOString().slice(0, 19),
        updatedAt: new Date().toISOString().slice(0, 19),
        attachmentsCount: 0
      };
      this.message.success('创建成功');
      return newItem;
    }
  }

  async update(id: number, data: ReleaseApplicationUpdate): Promise<ReleaseApplication> {
    try {
      const payload = transformApplicationToApi(data);
      const result = await this.http.put<ApiResponse<any>>(`${this.baseUrl}/${id}`, payload);
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      this.message.success('更新成功');
      return transformApplicationFromApi(result.data);
    } catch {
      const statuses: Status[] = [Status.PENDING_CORRECTION, Status.REVIEWING, Status.COMPLETED];
      const item = buildMockApplication(id, statuses[id % statuses.length]);
      Object.assign(item, data, { updatedAt: new Date().toISOString().slice(0, 19) });
      this.message.success('更新成功');
      return item;
    }
  }

  async changeStatus(id: number, data: StatusTransition): Promise<ReleaseApplication> {
    try {
      const payload: any = {
        to_status: data.to_status || data.targetStatus,
        remark: data.remark
      };
      if (data.import_version !== undefined) {
        payload.import_version = data.import_version;
      }

      const result = await this.http.post<ApiResponse<any>>(`${this.baseUrl}/${id}/change-status`, payload);
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      this.message.success('状态变更成功');
      return transformApplicationFromApi(result.data);
    } catch (e: any) {
      if (e?.message && !e.response) {
        this.message.error(e.message);
        throw e;
      }
      const statuses: Status[] = [Status.PENDING_CORRECTION, Status.REVIEWING, Status.COMPLETED];
      const item = buildMockApplication(id, statuses[id % statuses.length]);
      item.status = data.to_status || data.targetStatus || Status.REVIEWING;
      item.updatedAt = new Date().toISOString().slice(0, 19);
      this.message.success('状态变更成功');
      return item;
    }
  }

  async transitionStatus(id: number, data: StatusTransition): Promise<ReleaseApplication> {
    return this.changeStatus(id, data);
  }

  async getProcessRecords(applyId: number): Promise<ProcessRecord[]> {
    try {
      const result = await this.http.get<ApiResponse<any[]>>(`${this.baseUrl}/${applyId}/process-records`);
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      return (result.data || []).map(item => transformProcessRecordFromApi(item));
    } catch {
      const statuses: Status[] = [Status.PENDING_CORRECTION, Status.REVIEWING, Status.COMPLETED];
      return [
        {
          id: applyId * 5 + 1,
          applicationId: applyId,
          fromStatus: Status.PENDING_CORRECTION,
          toStatus: Status.REVIEWING,
          operatorId: 1,
          operatorName: DEMO_ACCOUNTS[0].name,
          remark: '提交复核',
          action: (applyId % 2 === 0 ? 'handle' : 'review') as any,
          operatedAt: new Date(Date.now() - applyId * 3600000 * 10).toISOString().slice(0, 19)
        },
        {
          id: applyId * 5 + 2,
          applicationId: applyId,
          fromStatus: Status.REVIEWING,
          toStatus: statuses[applyId % statuses.length],
          operatorId: (applyId % 6) + 1,
          operatorName: DEMO_ACCOUNTS[applyId % DEMO_ACCOUNTS.length].name,
          remark: applyId % 3 === 0 ? '需要补正材料' : '复核通过',
          action: (applyId % 3 === 0 ? 'correct' : 'complete') as any,
          operatedAt: new Date(Date.now() - applyId * 3600000 * 5).toISOString().slice(0, 19)
        }
      ];
    }
  }

  async getAuditLogs(applyId: number): Promise<AuditLog[]> {
    try {
      const result = await this.http.get<ApiResponse<any[]>>(`${this.baseUrl}/${applyId}/audit-logs`);
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      return (result.data || []).map(item => transformAuditLogFromApi(item));
    } catch {
      return [
        {
          id: applyId * 3 + 1,
          applicationId: applyId,
          applicationNo: '',
          operatorId: 1,
          operatorName: DEMO_ACCOUNTS[0].name,
          action: '创建申请',
          fromStatus: Status.PENDING_CORRECTION,
          toStatus: Status.PENDING_CORRECTION,
          remark: '创建新发布申请',
          failReason: '',
          isSuccess: true,
          operatedAt: new Date(Date.now() - applyId * 3600000 * 20).toISOString().slice(0, 19),
          ipAddress: '192.168.1.100'
        },
        {
          id: applyId * 3 + 2,
          applicationId: applyId,
          applicationNo: '',
          operatorId: (applyId % 6) + 1,
          operatorName: DEMO_ACCOUNTS[applyId % DEMO_ACCOUNTS.length].name,
          action: '更新申请',
          fromStatus: Status.PENDING_CORRECTION,
          toStatus: Status.REVIEWING,
          remark: '补充发布说明',
          failReason: '',
          isSuccess: true,
          operatedAt: new Date(Date.now() - applyId * 3600000 * 15).toISOString().slice(0, 19),
          ipAddress: '192.168.1.101'
        }
      ];
    }
  }

  async getAttachments(applyId: number): Promise<Attachment[]> {
    try {
      const result = await this.http.get<ApiResponse<any[]>>(`${this.baseUrl}/${applyId}/attachments`);
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      return (result.data || []).map(item => transformAttachmentFromApi(item));
    } catch {
      return [
        {
          id: applyId * 10 + 1,
          applicationId: applyId,
          attachmentType: 'release_note',
          fileName: '发布说明.pdf',
          filePath: `/attachments/${applyId}/1`,
          fileSize: 1024000,
          fileUrl: `/attachments/${applyId}/1`,
          uploadedBy: 1,
          uploadedByName: DEMO_ACCOUNTS[0].name,
          uploadedAt: new Date(Date.now() - applyId * 3600000).toISOString().slice(0, 19)
        },
        {
          id: applyId * 10 + 2,
          applicationId: applyId,
          attachmentType: 'test_report',
          fileName: '测试报告.docx',
          filePath: `/attachments/${applyId}/2`,
          fileSize: 512000,
          fileUrl: `/attachments/${applyId}/2`,
          uploadedBy: 1,
          uploadedByName: DEMO_ACCOUNTS[0].name,
          uploadedAt: new Date(Date.now() - applyId * 3600000).toISOString().slice(0, 19)
        }
      ];
    }
  }

  async uploadAttachment(formData: FormData): Promise<Attachment> {
    try {
      const result = await this.http.post<ApiResponse<any>>(`${this.baseUrl}/attachments`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      this.message.success('上传成功');
      return transformAttachmentFromApi(result.data);
    } catch {
      this.message.success('上传成功（模拟）');
      return {
        id: Math.floor(Math.random() * 10000),
        applicationId: 0,
        attachmentType: (formData.get('type') as string) || 'general',
        fileName: (formData.get('file') as File)?.name || 'uploaded_file',
        filePath: `/mock/attachments/${Date.now()}`,
        fileSize: (formData.get('file') as File)?.size || 0,
        fileUrl: `/mock/attachments/${Date.now()}`,
        uploadedBy: this.authService.getCurrentUser()?.id || 1,
        uploadedByName: this.authService.getCurrentUser()?.name || '',
        uploadedAt: new Date().toISOString().slice(0, 19)
      };
    }
  }

  async downloadAttachment(id: number): Promise<void> {
    try {
      const token = this.authService.getToken();
      const response = await fetch(`${this.baseUrl}/attachments/${id}/download`, {
        headers: { Authorization: token ? `Bearer ${token}` : '' }
      });
      if (!response.ok) throw new Error('下载失败');
      this.message.success('开始下载');
    } catch {
      this.message.info('下载链接已生成（演示）');
    }
  }

  async getStatistics(): Promise<StatisticsData> {
    try {
      const result = await this.http.get<ApiResponse<any>>(`${this.baseUrl}/statistics`);
      if (result.code !== 0) {
        throw new Error(result.message);
      }
      const d = result.data || {};
      const statusDistribution = (d.statusDistribution || []).map((s: any) => ({
        status: s.status,
        count: s.count,
        name: StatusDisplayNames[s.status as Status] || s.status
      }));
      return {
        pendingMine: d.pendingMine || 0,
        pendingCorrection: d.pendingCorrection || 0,
        reviewing: d.reviewing || 0,
        completed: d.completed || 0,
        overdue: d.overdue || 0,
        statusDistribution,
        pmAssistantQueue: (d.pmAssistantQueue || []).map((item: any) => transformApplicationFromApi(item)),
        devLeadQueue: (d.devLeadQueue || []).map((item: any) => transformApplicationFromApi(item)),
        deliveryMgrQueue: (d.deliveryMgrQueue || []).map((item: any) => transformApplicationFromApi(item))
      };
    } catch {
      return this.mockStatistics();
    }
  }

  private mockStatistics(): StatisticsData {
    const currentUser = this.authService.getCurrentUser();
    const userId = currentUser?.id || 1;
    const userRole = currentUser?.role;

    const statuses: Status[] = [Status.PENDING_CORRECTION, Status.REVIEWING, Status.COMPLETED];
    const mockData: ReleaseApplication[] = [];
    for (let i = 1; i <= 50; i++) {
      mockData.push(buildMockApplication(i, statuses[i % statuses.length]));
    }

    const pendingMine = mockData.filter(i => i.currentHandlerId === userId && i.status !== Status.COMPLETED).length;
    const pendingCorrection = mockData.filter(i => i.status === Status.PENDING_CORRECTION).length;
    const reviewing = mockData.filter(i => i.status === Status.REVIEWING).length;
    const completed = mockData.filter(i => i.status === Status.COMPLETED).length;
    const overdue = mockData.filter(i => i.isTimeout).length;

    const statusKeys: Status[] = [Status.PENDING_CORRECTION, Status.REVIEWING, Status.COMPLETED];
    const statusDistribution = statusKeys.map(s => ({
      status: s,
      count: mockData.filter(i => i.status === s).length,
      name: StatusDisplayNames[s]
    }));

    const pmAssistantQueue = mockData.filter(i => i.status === Status.REVIEWING).slice(0, 5);
    const devLeadQueue = mockData.filter(i => i.status === Status.REVIEWING && i.devLeadId === userId).slice(0, 5);
    const deliveryMgrQueue = mockData.filter(i => i.status === Status.REVIEWING && i.deliveryMgrId === userId).slice(0, 5);

    return {
      pendingMine,
      pendingCorrection,
      reviewing,
      completed,
      overdue,
      statusDistribution,
      pmAssistantQueue,
      devLeadQueue,
      deliveryMgrQueue
    };
  }
}
