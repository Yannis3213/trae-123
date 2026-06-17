import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { join } from 'path';
import { mkdirSync, existsSync } from 'fs';
import { CertificateApplication } from './entities/certificate-application.entity';
import { AuditTrail } from './entities/audit-trail.entity';
import { User } from './entities/user.entity';

async function seed() {
  const dataDir = join(__dirname, '..', 'data');
  if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });

  const dataSource = new DataSource({
    type: 'better-sqlite3',
    database: join(dataDir, 'zqzl-certificate.db'),
    entities: [CertificateApplication, AuditTrail, User],
    synchronize: true,
  });

  await dataSource.initialize();
  console.log('[初始化] SQLite 数据库连接成功');

  const userRepo = dataSource.getRepository(User);
  const appRepo = dataSource.getRepository(CertificateApplication);
  const auditRepo = dataSource.getRepository(AuditTrail);

  const existingUsers = await userRepo.find();
  if (existingUsers.length === 0) {
    const users = await userRepo.save([
      { username: 'zs001', password: '123456', realName: '张招生', role: '招生顾问' },
      { username: 'jw001', password: '123456', realName: '李教务', role: '教务主管' },
      { username: 'xw001', password: '123456', realName: '王校务', role: '校务负责人' },
    ]);
    console.log('[初始化] 演示账号创建成功');
    users.forEach((u) =>
      console.log(`  - ${u.username} / 123456（${u.realName} - ${u.role}）`),
    );
  }

  const existingApps = await appRepo.find();
  if (existingApps.length === 0) {
    const today = new Date();
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    const addDays = (d: Date, n: number) => {
      const r = new Date(d);
      r.setDate(r.getDate() + n);
      return r;
    };

    const now = new Date().toISOString();

    const apps = [
      {
        no: 'ZSZS2026061001',
        student: '完整链路学生',
        idCard: '330100199001011001',
        certType: '电工职业资格证',
        certLevel: '中级',
        applyDate: fmt(addDays(today, -20)),
        deadline: fmt(addDays(today, 15)),
        priority: '中' as const,
        chain: 'full',
      },
      {
        no: 'ZSZS2026061002',
        student: '待签收学生',
        idCard: '330100199203022002',
        certType: '会计职业资格证',
        certLevel: '初级',
        applyDate: fmt(today),
        deadline: fmt(addDays(today, 3)),
        priority: '高' as const,
        chain: 'pending',
      },
      {
        no: 'ZSZS2026061003',
        student: '异常回传学生',
        idCard: '330100198808083003',
        certType: '焊工职业资格证',
        certLevel: '高级',
        applyDate: fmt(addDays(today, -2)),
        deadline: fmt(addDays(today, 1)),
        priority: '高' as const,
        chain: 'exception',
      },
      {
        no: 'ZSZS2026061004',
        student: '教务处理中学生',
        idCard: '330100199512124004',
        certType: '计算机等级证',
        certLevel: '二级',
        applyDate: fmt(addDays(today, -5)),
        deadline: fmt(addDays(today, 10)),
        priority: '中' as const,
        chain: 'jiaowu',
      },
      {
        no: 'ZSZS2026061005',
        student: '退回补正学生',
        idCard: '330100199005055005',
        certType: '保育员资格证',
        certLevel: '中级',
        applyDate: fmt(addDays(today, -8)),
        deadline: fmt(addDays(today, 5)),
        priority: '中' as const,
        chain: 'return',
      },
      {
        no: 'ZSZS2026061006',
        student: '超时学生',
        idCard: '330100199111116006',
        certType: '厨师职业资格证',
        certLevel: '中级',
        applyDate: fmt(addDays(today, -30)),
        deadline: fmt(addDays(today, -5)),
        priority: '高' as const,
        chain: 'timeout',
      },
      {
        no: 'ZSZS2026061007',
        student: '状态冲突学生',
        idCard: '330100199303037007',
        certType: '钳工职业资格证',
        certLevel: '初级',
        applyDate: fmt(addDays(today, -3)),
        deadline: fmt(addDays(today, 12)),
        priority: '高' as const,
        chain: 'conflict',
      },
    ];

    function calculateWarningLevel(deadline: string, status: string): string {
      const n = new Date();
      n.setHours(0, 0, 0, 0);
      const dl = new Date(deadline);
      const diffDays = Math.ceil((dl.getTime() - n.getTime()) / (1000 * 60 * 60 * 24));
      if (['顺利办结'].includes(status)) return '无';
      if (diffDays < 0) return '红色预警';
      if (diffDays <= 2) return '红色预警';
      if (diffDays <= 5) return '橙色预警';
      if (diffDays <= 10) return '黄色预警';
      return '无';
    }

    for (const a of apps) {
      let appData: any;
      let audits: any[] = [];

      const baseAttachments = [
        { name: '身份证正面.jpg', url: `/mock/${a.no}_id.jpg`, uploadedBy: '张招生', uploadedAt: now },
      ];

      switch (a.chain) {
        case 'full': {
          const finalDate = addDays(today, -1).toISOString();
          appData = {
            applicationNo: a.no,
            studentName: a.student,
            idCardNo: a.idCard,
            certificateType: a.certType,
            certificateLevel: a.certLevel,
            applyDate: a.applyDate,
            deadline: a.deadline,
            status: '顺利办结',
            priority: a.priority,
            currentHandlerRole: '校务负责人',
            currentHandler: '王校务',
            responsiblePerson: '张招生',
            exceptionTag: '',
            attachments: [
              ...baseAttachments,
              { name: '学历证明.pdf', url: `/mock/${a.no}_diploma.pdf`, uploadedBy: '张招生', uploadedAt: now },
              { name: '培训结业证.pdf', url: `/mock/${a.no}_cert.pdf`, uploadedBy: '李教务', uploadedAt: now },
            ],
            processingResult: '顺利办结',
            processingNote: '全部材料审核通过，证书已发放',
            returnReason: '',
            version: 4,
            auditRemark: '校务负责人最终顺利办结',
            finalOpinion: '校务负责人最终审核通过，所有材料合规，证书发放流程完成',
            isFinalized: true,
            completedAt: finalDate,
            finalHandler: '王校务',
            isMonthEndQueue: true,
          };
          audits = [
            { action: '新建证书申请单', operatorRole: '招生顾问', operator: '张招生', fromStatus: '', toStatus: '待签收', processingResult: '', returnReason: '', remark: '系统创建', version: 1 },
            { action: '招生顾问签收完成', operatorRole: '招生顾问', operator: '张招生', fromStatus: '待签收', toStatus: '签收完成', processingResult: '', returnReason: '', remark: '材料齐全，签收转交教务主管', version: 2 },
            { action: '教务主管建议顺利办结', operatorRole: '教务主管', operator: '李教务', fromStatus: '签收完成', toStatus: '顺利办结', processingResult: '顺利办结', returnReason: '', remark: '材料核实无误，建议顺利办结', version: 3 },
            { action: '校务负责人最终顺利办结', operatorRole: '校务负责人', operator: '王校务', fromStatus: '顺利办结', toStatus: '顺利办结', processingResult: '顺利办结', returnReason: '', remark: '校务负责人最终审核通过', version: 4 },
          ];
          break;
        }
        case 'pending': {
          appData = {
            applicationNo: a.no,
            studentName: a.student,
            idCardNo: a.idCard,
            certificateType: a.certType,
            certificateLevel: a.certLevel,
            applyDate: a.applyDate,
            deadline: a.deadline,
            status: '待签收',
            priority: a.priority,
            currentHandlerRole: '招生顾问',
            currentHandler: '张招生',
            responsiblePerson: '张招生',
            exceptionTag: '',
            attachments: baseAttachments,
            processingResult: null,
            processingNote: '',
            returnReason: '',
            version: 1,
            auditRemark: '新建证书申请单',
            isMonthEndQueue: true,
          };
          audits = [
            { action: '新建证书申请单', operatorRole: '招生顾问', operator: '张招生', fromStatus: '', toStatus: '待签收', processingResult: '', returnReason: '', remark: '系统创建', version: 1 },
          ];
          break;
        }
        case 'exception': {
          appData = {
            applicationNo: a.no,
            studentName: a.student,
            idCardNo: a.idCard,
            certificateType: a.certType,
            certificateLevel: a.certLevel,
            applyDate: a.applyDate,
            deadline: a.deadline,
            status: '异常回传',
            priority: a.priority,
            currentHandlerRole: '招生顾问',
            currentHandler: '张招生',
            responsiblePerson: '张招生',
            exceptionTag: '材料不全',
            attachments: baseAttachments,
            processingResult: '',
            processingNote: '缺少学历证明扫描件',
            returnReason: '材料不全，缺少学历证明',
            version: 2,
            auditRemark: '招生顾问异常回传',
            isMonthEndQueue: true,
          };
          audits = [
            { action: '新建证书申请单', operatorRole: '招生顾问', operator: '张招生', fromStatus: '', toStatus: '待签收', processingResult: '', returnReason: '', remark: '系统创建', version: 1 },
            { action: '招生顾问异常回传', operatorRole: '招生顾问', operator: '张招生', fromStatus: '待签收', toStatus: '异常回传', processingResult: '', returnReason: '材料不全，缺少学历证明', remark: '发现材料不全，异常回传', version: 2 },
          ];
          break;
        }
        case 'jiaowu': {
          appData = {
            applicationNo: a.no,
            studentName: a.student,
            idCardNo: a.idCard,
            certificateType: a.certType,
            certificateLevel: a.certLevel,
            applyDate: a.applyDate,
            deadline: a.deadline,
            status: '签收完成',
            priority: a.priority,
            currentHandlerRole: '教务主管',
            currentHandler: '李教务',
            responsiblePerson: '张招生',
            exceptionTag: '',
            attachments: [
              ...baseAttachments,
              { name: '学历证明.pdf', url: `/mock/${a.no}_diploma.pdf`, uploadedBy: '张招生', uploadedAt: now },
            ],
            processingResult: null,
            processingNote: '材料已核实，等待发证',
            returnReason: '',
            version: 2,
            auditRemark: '招生顾问签收完成',
            isMonthEndQueue: true,
          };
          audits = [
            { action: '新建证书申请单', operatorRole: '招生顾问', operator: '张招生', fromStatus: '', toStatus: '待签收', processingResult: '', returnReason: '', remark: '系统创建', version: 1 },
            { action: '招生顾问签收完成', operatorRole: '招生顾问', operator: '张招生', fromStatus: '待签收', toStatus: '签收完成', processingResult: '', returnReason: '', remark: '材料齐全，签收转交教务主管', version: 2 },
          ];
          break;
        }
        case 'return': {
          appData = {
            applicationNo: a.no,
            studentName: a.student,
            idCardNo: a.idCard,
            certificateType: a.certType,
            certificateLevel: a.certLevel,
            applyDate: a.applyDate,
            deadline: a.deadline,
            status: '退回补正',
            priority: a.priority,
            currentHandlerRole: '招生顾问',
            currentHandler: '张招生',
            responsiblePerson: '张招生',
            exceptionTag: '信息错误',
            attachments: baseAttachments,
            processingResult: '退回补正',
            processingNote: '',
            returnReason: '身份证号与姓名不匹配，请核实后重新提交',
            version: 4,
            auditRemark: '校务负责人退回补正',
            isMonthEndQueue: true,
          };
          audits = [
            { action: '新建证书申请单', operatorRole: '招生顾问', operator: '张招生', fromStatus: '', toStatus: '待签收', processingResult: '', returnReason: '', remark: '系统创建', version: 1 },
            { action: '招生顾问签收完成', operatorRole: '招生顾问', operator: '张招生', fromStatus: '待签收', toStatus: '签收完成', processingResult: '', returnReason: '', remark: '签收转交教务主管', version: 2 },
            { action: '教务主管建议顺利办结', operatorRole: '教务主管', operator: '李教务', fromStatus: '签收完成', toStatus: '顺利办结', processingResult: '顺利办结', returnReason: '', remark: '建议顺利办结，转校务负责人', version: 3 },
            { action: '校务负责人退回补正', operatorRole: '校务负责人', operator: '王校务', fromStatus: '顺利办结', toStatus: '退回补正', processingResult: '退回补正', returnReason: '身份证号与姓名不匹配，请核实后重新提交', remark: '校务负责人复核发现信息错误，退回补正', version: 4 },
          ];
          break;
        }
        case 'timeout': {
          appData = {
            applicationNo: a.no,
            studentName: a.student,
            idCardNo: a.idCard,
            certificateType: a.certType,
            certificateLevel: a.certLevel,
            applyDate: a.applyDate,
            deadline: a.deadline,
            status: '超时',
            priority: a.priority,
            currentHandlerRole: '校务负责人',
            currentHandler: '王校务',
            responsiblePerson: '张招生',
            exceptionTag: '超期未处理',
            attachments: baseAttachments,
            processingResult: null,
            processingNote: '已超过截止日期，需校务负责人处理',
            returnReason: '',
            version: 4,
            auditRemark: '校务负责人标记超时',
            isMonthEndQueue: true,
          };
          audits = [
            { action: '新建证书申请单', operatorRole: '招生顾问', operator: '张招生', fromStatus: '', toStatus: '待签收', processingResult: '', returnReason: '', remark: '系统创建', version: 1 },
            { action: '招生顾问签收完成', operatorRole: '招生顾问', operator: '张招生', fromStatus: '待签收', toStatus: '签收完成', processingResult: '', returnReason: '', remark: '签收转交教务主管', version: 2 },
            { action: '教务主管建议顺利办结', operatorRole: '教务主管', operator: '李教务', fromStatus: '签收完成', toStatus: '顺利办结', processingResult: '顺利办结', returnReason: '', remark: '建议顺利办结', version: 3 },
            { action: '标记超时', operatorRole: '校务负责人', operator: '王校务', fromStatus: '顺利办结', toStatus: '超时', processingResult: '', returnReason: '', remark: '超期未审核，系统标记超时', version: 4 },
          ];
          break;
        }
        case 'conflict': {
          appData = {
            applicationNo: a.no,
            studentName: a.student,
            idCardNo: a.idCard,
            certificateType: a.certType,
            certificateLevel: a.certLevel,
            applyDate: a.applyDate,
            deadline: a.deadline,
            status: '状态冲突',
            priority: a.priority,
            currentHandlerRole: '教务主管',
            currentHandler: '李教务',
            responsiblePerson: '张招生',
            exceptionTag: '数据冲突',
            attachments: baseAttachments,
            processingResult: '状态冲突',
            processingNote: '系统检测到与职业技能鉴定中心数据不一致',
            returnReason: '',
            version: 3,
            auditRemark: '教务主管标记状态冲突',
            isMonthEndQueue: true,
          };
          audits = [
            { action: '新建证书申请单', operatorRole: '招生顾问', operator: '张招生', fromStatus: '', toStatus: '待签收', processingResult: '', returnReason: '', remark: '系统创建', version: 1 },
            { action: '招生顾问签收完成', operatorRole: '招生顾问', operator: '张招生', fromStatus: '待签收', toStatus: '签收完成', processingResult: '', returnReason: '', remark: '签收转交教务主管', version: 2 },
            { action: '教务主管标记状态冲突', operatorRole: '教务主管', operator: '李教务', fromStatus: '签收完成', toStatus: '状态冲突', processingResult: '状态冲突', returnReason: '', remark: '发现与鉴定中心数据不一致', version: 3 },
          ];
          break;
        }
      }

      (appData as any).warningLevel = calculateWarningLevel(a.deadline, appData.status);
      if (appData.isFinalized === undefined) appData.isFinalized = false;
      if (!appData.finalOpinion) appData.finalOpinion = '';
      if (!appData.completedAt) appData.completedAt = '';
      if (!appData.finalHandler) appData.finalHandler = '';

      const saved = (await appRepo.save(appRepo.create(appData as any))) as any;

      for (const audit of audits) {
        await auditRepo.save({
          applicationId: saved.id,
          action: audit.action,
          operatorRole: audit.operatorRole,
          operator: audit.operator,
          fromStatus: audit.fromStatus,
          toStatus: audit.toStatus,
          processingResult: audit.processingResult,
          returnReason: audit.returnReason,
          remark: audit.remark,
          batchResult: audit.batchResult || '',
          batchError: audit.batchError || '',
          failureType: audit.failureType || '',
          currentStatus: audit.currentStatus || (audit.fromStatus || ''),
          version: audit.version,
        } as any);
      }

      if (a.chain === 'full') {
        await auditRepo.save({
          applicationId: saved.id,
          action: '批量处理失败',
          operatorRole: '招生顾问',
          operator: '张招生',
          fromStatus: '顺利办结',
          toStatus: '签收完成',
          processingResult: '',
          returnReason: '',
          remark: '【批量处理失败】与待签收单同批处理；申请单号：ZSZS2026061001；当前状态：顺利办结；目标状态：签收完成；失败类型：已最终办结；操作者：张招生（招生顾问）；失败原因：证书申请单「ZSZS2026061001」已最终办结，不可再流转',
          batchResult: '失败',
          batchError: '证书申请单「ZSZS2026061001」已最终办结，不可再流转',
          failureType: '已最终办结',
          currentStatus: '顺利办结',
          version: 0,
        } as any);
      }

      if (a.chain === 'jiaowu') {
        await auditRepo.save({
          applicationId: saved.id,
          action: '招生顾问签收完成',
          operatorRole: '招生顾问',
          operator: '张招生',
          fromStatus: '待签收',
          toStatus: '签收完成',
          processingResult: '',
          returnReason: '',
          remark: '【批量处理】与 ZSZS2026061003 同批处理，批量签收完成',
          batchResult: '成功',
          batchError: '',
          failureType: '',
          currentStatus: '待签收',
          version: 2,
        } as any);

        await auditRepo.save({
          applicationId: saved.id,
          action: '批量处理失败',
          operatorRole: '招生顾问',
          operator: '张招生',
          fromStatus: '签收完成',
          toStatus: '签收完成',
          processingResult: '',
          returnReason: '',
          remark: '【批量处理失败】误选后再次批量尝试；申请单号：ZSZS2026061004；当前状态：签收完成；目标状态：签收完成；失败类型：状态机不允许；操作者：张招生（招生顾问）；失败原因：当前状态「签收完成」下，招生顾问无权流转到「签收完成」；当前岗位无可执行操作',
          batchResult: '失败',
          batchError: '当前状态「签收完成」下，招生顾问无权流转到「签收完成」；当前岗位无可执行操作',
          failureType: '状态机不允许',
          currentStatus: '签收完成',
          version: 0,
        } as any);
      }
    }

    console.log('[初始化] 演示证书申请单创建成功，共', apps.length, '条');
    console.log('  - ZSZS2026061001: 完整三岗链路（待签收→签收完成→顺利办结→最终顺利办结）v4');
    console.log('  - ZSZS2026061002: 待签收（招生顾问可操作）');
    console.log('  - ZSZS2026061003: 异常回传（招生顾问可操作）');
    console.log('  - ZSZS2026061004: 签收完成（教务主管可操作）');
    console.log('  - ZSZS2026061005: 退回补正（招生顾问可操作，经过三岗后退回）v4');
    console.log('  - ZSZS2026061006: 超时（校务负责人可操作）v4');
    console.log('  - ZSZS2026061007: 状态冲突（教务主管可操作）v3');
  }

  console.log('[初始化] 完成，数据库路径：', join(dataDir, 'zqzl-certificate.db'));
  await dataSource.destroy();
}

seed().catch((e) => {
  console.error('[初始化失败]', e);
  process.exit(1);
});
