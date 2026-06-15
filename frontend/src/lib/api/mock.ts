import type { ClaimCase, User, Role, ClaimStatus, Priority, BatchResult } from '$lib/types';
import { browser } from '$app/environment';

let mockCases: ClaimCase[] = [];
let currentUser: User | null = null;
let caseCounter = 1000;

function generateId(): string {
  return 'id_' + Math.random().toString(36).substr(2, 9);
}

function generateCaseNo(): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const num = String(caseCounter++).padStart(4, '0');
  return `CL${year}${month}${num}`;
}

function formatDate(date: Date): string {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

function initMockData() {
  if (mockCases.length > 0) return;

  const now = new Date();
  const insuranceTypes = ['重疾险', '医疗险', '意外险', '寿险', '车险', '财产险'];
  const names = ['张三', '李四', '王五', '赵六', '陈七', '刘八', '周九', '吴十', '郑十一', '孙十二'];
  const registrars = ['李明-登记员', '张华-登记员', '王芳-登记员'];
  const auditors = ['陈强-核保员', '刘洋-核保员'];
  const reviewers = ['赵总-业务负责人', '钱总-业务负责人'];

  const statuses: ClaimStatus[] = ['PENDING_SUPPLEMENT', 'UNDER_REVIEW', 'COMPLETED', 'RETURNED'];
  const priorities: Priority[] = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

  for (let i = 0; i < 25; i++) {
    const reportDate = new Date(now);
    reportDate.setDate(reportDate.getDate() - Math.floor(Math.random() * 30));

    const deadline = new Date(now);
    deadline.setDate(deadline.getDate() + Math.floor(Math.random() * 20) - 5);

    const status = statuses[Math.floor(Math.random() * statuses.length)];
    const priority = priorities[Math.floor(Math.random() * priorities.length)];

    const claimAmount = Math.floor(Math.random() * 500000) + 1000;

    const caseItem: ClaimCase = {
      id: generateId(),
      caseNo: generateCaseNo(),
      customerName: names[Math.floor(Math.random() * names.length)],
      insuranceType: insuranceTypes[Math.floor(Math.random() * insuranceTypes.length)],
      claimAmount,
      reportTime: formatDate(reportDate),
      reportContent: `${names[Math.floor(Math.random() * names.length)]}因${['意外受伤', '重大疾病', '住院治疗', '车辆事故', '财产损失'][Math.floor(Math.random() * 5)]}申请理赔，相关材料已初步提交，请审核。`,
      status,
      priority,
      deadline: formatDate(deadline),
      registrar: registrars[Math.floor(Math.random() * registrars.length)],
      auditor: status !== 'PENDING_SUPPLEMENT' ? auditors[Math.floor(Math.random() * auditors.length)] : undefined,
      reviewer: status === 'COMPLETED' || status === 'RETURNED' ? reviewers[Math.floor(Math.random() * reviewers.length)] : undefined,
      supplementNote: status !== 'PENDING_SUPPLEMENT' ? '已补正相关材料，包括诊断证明、费用清单、身份证复印件等。' : undefined,
      supplementAttachment: status !== 'PENDING_SUPPLEMENT' ? '补正材料_20240115.pdf' : undefined,
      payoutAmount: status === 'COMPLETED' ? Math.floor(claimAmount * (0.6 + Math.random() * 0.35)) : undefined,
      payoutTime: status === 'COMPLETED' ? formatDate(new Date(deadline.getTime() - 86400000 * 2)) : undefined,
      reviewNote: status === 'COMPLETED' ? '经复核，案件材料齐全，赔付合理，予以归档。' : status === 'RETURNED' ? '案件存在疑点，退回重新核实。' : undefined,
      createdAt: formatDate(reportDate),
      updatedAt: formatDate(new Date(reportDate.getTime() + 86400000 * 3))
    };

    mockCases.push(caseItem);
  }

  mockCases.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

interface RequestOptions extends RequestInit {
  params?: Record<string, string | undefined>;
}

export const mockApi = {
  async handle<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
    await new Promise(resolve => setTimeout(resolve, 200 + Math.random() * 300));

    initMockData();

    const method = options.method || 'GET';
    const url = new URL(endpoint, 'http://localhost');
    const params = options.params || {};
    
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.append(key, value);
      }
    });

    let body: any = null;
    if (options.body) {
      body = JSON.parse(options.body as string);
    }

    const pathname = url.pathname;

    if (pathname === '/api/auth/login') {
      const role: Role = (body?.role || 'REGISTRAR') as Role;
      const roleNames: Record<Role, string> = {
        REGISTRAR: '王登记',
        AUDITOR: '李核保',
        REVIEWER: '张复核'
      };
      
      currentUser = {
        id: generateId(),
        name: roleNames[role],
        role,
        avatar: ''
      };

      if (browser) {
        localStorage.setItem('token', 'mock-token-' + role);
        localStorage.setItem('user', JSON.stringify(currentUser));
      }

      return { token: 'mock-token-' + role, user: currentUser } as T;
    }

    if (pathname === '/api/auth/logout') {
      currentUser = null;
      if (browser) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
      }
      return undefined as T;
    }

    if (pathname === '/api/auth/me') {
      if (browser && !currentUser) {
        const userStr = localStorage.getItem('user');
        if (userStr) {
          currentUser = JSON.parse(userStr);
        }
      }
      if (!currentUser) {
        throw new Error('未登录');
      }
      return currentUser as T;
    }

    if (pathname === '/api/cases' && method === 'GET') {
      let filtered = [...mockCases];

      const status = url.searchParams.get('status') as ClaimStatus | null;
      if (status) {
        filtered = filtered.filter(c => c.status === status);
      }

      const priority = url.searchParams.get('priority') as Priority | null;
      if (priority) {
        filtered = filtered.filter(c => c.priority === priority);
      }

      const registrar = url.searchParams.get('registrar');
      if (registrar) {
        filtered = filtered.filter(c => c.registrar.includes(registrar));
      }

      return { list: filtered, total: filtered.length } as T;
    }

    if (pathname === '/api/cases' && method === 'POST') {
      const newCase: ClaimCase = {
        id: generateId(),
        caseNo: generateCaseNo(),
        customerName: body.customerName,
        insuranceType: body.insuranceType,
        claimAmount: Number(body.claimAmount),
        reportTime: formatDate(new Date()),
        reportContent: body.reportContent,
        status: 'PENDING_SUPPLEMENT',
        priority: body.priority,
        deadline: body.deadline,
        registrar: currentUser?.name || '当前登记员',
        createdAt: formatDate(new Date()),
        updatedAt: formatDate(new Date())
      };
      mockCases.unshift(newCase);
      return newCase as T;
    }

    const caseDetailMatch = pathname.match(/^\/api\/cases\/([^/]+)$/);
    if (caseDetailMatch && method === 'GET') {
      const id = caseDetailMatch[1];
      const caseItem = mockCases.find(c => c.id === id);
      if (!caseItem) {
        throw new Error('案件不存在');
      }
      return caseItem as T;
    }

    if (caseDetailMatch && method === 'PUT') {
      const id = caseDetailMatch[1];
      const index = mockCases.findIndex(c => c.id === id);
      if (index === -1) {
        throw new Error('案件不存在');
      }
      mockCases[index] = { ...mockCases[index], ...body, updatedAt: formatDate(new Date()) };
      return mockCases[index] as T;
    }

    const supplementMatch = pathname.match(/^\/api\/cases\/([^/]+)\/supplement$/);
    if (supplementMatch && method === 'POST') {
      const id = supplementMatch[1];
      const index = mockCases.findIndex(c => c.id === id);
      if (index === -1) {
        throw new Error('案件不存在');
      }
      mockCases[index] = {
        ...mockCases[index],
        supplementNote: body.supplementNote,
        supplementAttachment: body.supplementAttachment,
        status: 'UNDER_REVIEW',
        updatedAt: formatDate(new Date())
      };
      return mockCases[index] as T;
    }

    const auditMatch = pathname.match(/^\/api\/cases\/([^/]+)\/audit$/);
    if (auditMatch && method === 'POST') {
      const id = auditMatch[1];
      const index = mockCases.findIndex(c => c.id === id);
      if (index === -1) {
        throw new Error('案件不存在');
      }
      
      if (body.passed) {
        mockCases[index] = {
          ...mockCases[index],
          status: 'UNDER_REVIEW',
          payoutAmount: body.payoutAmount ? Number(body.payoutAmount) : mockCases[index].claimAmount,
          auditor: currentUser?.name || '核保员',
          updatedAt: formatDate(new Date())
        };
      } else {
        mockCases[index] = {
          ...mockCases[index],
          status: 'RETURNED',
          auditor: currentUser?.name || '核保员',
          reviewNote: body.note,
          updatedAt: formatDate(new Date())
        };
      }
      return mockCases[index] as T;
    }

    const reviewMatch = pathname.match(/^\/api\/cases\/([^/]+)\/review$/);
    if (reviewMatch && method === 'POST') {
      const id = reviewMatch[1];
      const index = mockCases.findIndex(c => c.id === id);
      if (index === -1) {
        throw new Error('案件不存在');
      }
      
      if (body.passed) {
        mockCases[index] = {
          ...mockCases[index],
          status: 'COMPLETED',
          reviewer: currentUser?.name || '复核员',
          payoutTime: formatDate(new Date()),
          reviewNote: body.note,
          updatedAt: formatDate(new Date())
        };
      } else {
        mockCases[index] = {
          ...mockCases[index],
          status: 'RETURNED',
          reviewer: currentUser?.name || '复核员',
          reviewNote: body.note,
          updatedAt: formatDate(new Date())
        };
      }
      return mockCases[index] as T;
    }

    if (pathname === '/api/cases/warning-queue' && method === 'GET') {
      const now = new Date();
      const threeDaysLater = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

      const normal: ClaimCase[] = [];
      const approaching: ClaimCase[] = [];
      const overdue: ClaimCase[] = [];

      mockCases.forEach(c => {
        if (c.status === 'COMPLETED') return;
        
        const deadline = new Date(c.deadline);
        if (deadline < now) {
          overdue.push(c);
        } else if (deadline <= threeDaysLater) {
          approaching.push(c);
        } else {
          normal.push(c);
        }
      });

      return { normal, approaching, overdue } as T;
    }

    if (pathname === '/api/cases/batch-advance-overdue' && method === 'POST') {
      const now = new Date();
      const overdue = mockCases.filter(c => {
        if (c.status === 'COMPLETED') return false;
        return new Date(c.deadline) < now;
      });

      const results: BatchResult[] = overdue.map(c => {
        if (c.status === 'PENDING_SUPPLEMENT') {
          return {
            id: c.id,
            caseNo: c.caseNo,
            success: false,
            message: '案件处于待补正状态，无法自动推进，请先补正材料'
          };
        }
        if (c.status === 'UNDER_REVIEW') {
          const index = mockCases.findIndex(item => item.id === c.id);
          if (index !== -1) {
            mockCases[index] = {
              ...mockCases[index],
              status: 'COMPLETED',
              updatedAt: formatDate(new Date())
            };
          }
          return {
            id: c.id,
            caseNo: c.caseNo,
            success: true,
            message: '案件已自动复核归档'
          };
        }
        return {
          id: c.id,
          caseNo: c.caseNo,
          success: false,
          message: '未知状态，无法处理'
        };
      });

      return results as T;
    }

    if (pathname === '/api/cases/batch-audit' && method === 'POST') {
      const ids: string[] = body.ids || [];
      const passed = body.passed;
      const note = body.note;

      const results: BatchResult[] = ids.map(id => {
        const index = mockCases.findIndex(c => c.id === id);
        if (index === -1) {
          return { id, caseNo: '未知', success: false, message: '案件不存在' };
        }

        if (mockCases[index].status !== 'PENDING_SUPPLEMENT') {
          return {
            id,
            caseNo: mockCases[index].caseNo,
            success: false,
            message: '案件状态不是待补正，无法核验'
          };
        }

        if (passed) {
          mockCases[index] = {
            ...mockCases[index],
            status: 'UNDER_REVIEW',
            auditor: currentUser?.name || '核保员',
            updatedAt: formatDate(new Date())
          };
        } else {
          mockCases[index] = {
            ...mockCases[index],
            status: 'RETURNED',
            auditor: currentUser?.name || '核保员',
            reviewNote: note,
            updatedAt: formatDate(new Date())
          };
        }

        return {
          id,
          caseNo: mockCases[index].caseNo,
          success: true,
          message: passed ? '核验通过' : '已退回'
        };
      });

      return results as T;
    }

    throw new Error(`未知接口: ${method} ${pathname}`);
  }
};
