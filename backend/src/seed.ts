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

    const sampleApps: Partial<CertificateApplication>[] = [
      {
        applicationNo: 'ZSZS2026061001',
        studentName: '测试学生A',
        idCardNo: '330100199001011234',
        certificateType: '电工职业资格证',
        certificateLevel: '中级',
        applyDate: fmt(today),
        deadline: fmt(addDays(today, 3)),
        status: '待签收',
        priority: '高',
        currentHandlerRole: '招生顾问',
        currentHandler: '张招生',
        responsiblePerson: '张招生',
        exceptionTag: '',
        attachments: [
          { name: '身份证正面.jpg', url: '/mock/id_front.jpg', uploadedBy: '张招生', uploadedAt: new Date().toISOString() },
          { name: '学历证明.pdf', url: '/mock/diploma.pdf', uploadedBy: '张招生', uploadedAt: new Date().toISOString() },
        ],
        processingResult: null,
        processingNote: '',
        returnReason: '',
        version: 1,
        auditRemark: '新建证书申请单',
        isMonthEndQueue: true,
      },
      {
        applicationNo: 'ZSZS2026061002',
        studentName: '测试学生B',
        idCardNo: '330100199203034321',
        certificateType: '会计职业资格证',
        certificateLevel: '初级',
        applyDate: fmt(addDays(today, -1)),
        deadline: fmt(addDays(today, 1)),
        status: '异常回传',
        priority: '高',
        currentHandlerRole: '招生顾问',
        currentHandler: '张招生',
        responsiblePerson: '张招生',
        exceptionTag: '材料不全',
        attachments: [
          { name: '身份证正面.jpg', url: '/mock/id_front_2.jpg', uploadedBy: '张招生', uploadedAt: new Date().toISOString() },
        ],
        processingResult: '缺料',
        processingNote: '缺少学历证明扫描件',
        returnReason: '材料不全，缺少学历证明',
        version: 2,
        auditRemark: '教务主管审核后标记材料不全',
        isMonthEndQueue: true,
      },
      {
        applicationNo: 'ZSZS2026061003',
        studentName: '测试学生C',
        idCardNo: '330100198808085678',
        certificateType: '焊工职业资格证',
        certificateLevel: '高级',
        applyDate: fmt(addDays(today, -5)),
        deadline: fmt(addDays(today, 7)),
        status: '签收完成',
        priority: '中',
        currentHandlerRole: '教务主管',
        currentHandler: '李教务',
        responsiblePerson: '李教务',
        exceptionTag: '',
        attachments: [
          { name: '身份证正面.jpg', url: '/mock/id_front_3.jpg', uploadedBy: '张招生', uploadedAt: new Date().toISOString() },
          { name: '工作证明.pdf', url: '/mock/work.pdf', uploadedBy: '张招生', uploadedAt: new Date().toISOString() },
        ],
        processingResult: null,
        processingNote: '材料已核实，等待发证',
        returnReason: '',
        version: 2,
        auditRemark: '招生顾问已签收并转交教务主管',
        isMonthEndQueue: true,
      },
      {
        applicationNo: 'ZSZS2026061004',
        studentName: '测试学生D',
        idCardNo: '330100199512129012',
        certificateType: '计算机等级证',
        certificateLevel: '二级',
        applyDate: fmt(addDays(today, -10)),
        deadline: fmt(addDays(today, -2)),
        status: '退回补正',
        priority: '中',
        currentHandlerRole: '招生顾问',
        currentHandler: '张招生',
        responsiblePerson: '张招生',
        exceptionTag: '信息错误',
        attachments: [
          { name: '身份证正面.jpg', url: '/mock/id_front_4.jpg', uploadedBy: '张招生', uploadedAt: new Date().toISOString() },
        ],
        processingResult: '退回补正',
        processingNote: '',
        returnReason: '身份证号与姓名不匹配，请核实后重新提交',
        version: 3,
        auditRemark: '校务负责人复核退回',
        isMonthEndQueue: true,
      },
      {
        applicationNo: 'ZSZS2026061005',
        studentName: '测试学生E',
        idCardNo: '330100199005053456',
        certificateType: '保育员资格证',
        certificateLevel: '中级',
        applyDate: fmt(addDays(today, -15)),
        deadline: fmt(addDays(today, 15)),
        status: '顺利办结',
        priority: '低',
        currentHandlerRole: '校务负责人',
        currentHandler: '王校务',
        responsiblePerson: '王校务',
        exceptionTag: '',
        attachments: [
          { name: '身份证正面.jpg', url: '/mock/id_front_5.jpg', uploadedBy: '张招生', uploadedAt: new Date().toISOString() },
          { name: '健康证明.pdf', url: '/mock/health.pdf', uploadedBy: '张招生', uploadedAt: new Date().toISOString() },
          { name: '培训结业证.pdf', url: '/mock/cert.pdf', uploadedBy: '李教务', uploadedAt: new Date().toISOString() },
        ],
        processingResult: '顺利办结',
        processingNote: '全部材料审核通过，证书已发放',
        returnReason: '',
        version: 4,
        auditRemark: '校务负责人最终审核通过',
        isMonthEndQueue: true,
      },
      {
        applicationNo: 'ZSZS2026061006',
        studentName: '测试学生F',
        idCardNo: '330100199111117890',
        certificateType: '厨师职业资格证',
        certificateLevel: '中级',
        applyDate: fmt(addDays(today, -20)),
        deadline: fmt(addDays(today, -5)),
        status: '超时',
        priority: '高',
        currentHandlerRole: '校务负责人',
        currentHandler: '王校务',
        responsiblePerson: '王校务',
        exceptionTag: '超期未处理',
        attachments: [
          { name: '身份证正面.jpg', url: '/mock/id_front_6.jpg', uploadedBy: '张招生', uploadedAt: new Date().toISOString() },
        ],
        processingResult: null,
        processingNote: '已超过截止日期，请尽快处理',
        returnReason: '',
        version: 2,
        auditRemark: '系统自动标记超时',
        isMonthEndQueue: true,
      },
      {
        applicationNo: 'ZSZS2026061007',
        studentName: '测试学生G',
        idCardNo: '330100199303032345',
        certificateType: '钳工职业资格证',
        certificateLevel: '初级',
        applyDate: fmt(addDays(today, -2)),
        deadline: fmt(addDays(today, 10)),
        status: '状态冲突',
        priority: '高',
        currentHandlerRole: '教务主管',
        currentHandler: '李教务',
        responsiblePerson: '李教务',
        exceptionTag: '数据冲突',
        attachments: [],
        processingResult: '状态冲突',
        processingNote: '系统检测到与职业技能鉴定中心数据不一致',
        returnReason: '',
        version: 2,
        auditRemark: '教务主管发现状态冲突，等待核实',
        isMonthEndQueue: true,
      },
    ];

    for (const appData of sampleApps) {
      const svc = new (class {
        calculateWarningLevel(deadline: string, status: string) {
          const now = new Date();
          now.setHours(0, 0, 0, 0);
          const dl = new Date(deadline);
          const diffDays = Math.ceil((dl.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
          if (['顺利办结', '签收完成'].includes(status)) return '无';
          if (diffDays < 0) return '红色预警';
          if (diffDays <= 2) return '红色预警';
          if (diffDays <= 5) return '橙色预警';
          if (diffDays <= 10) return '黄色预警';
          return '无';
        }
      })();

      (appData as any).warningLevel = svc.calculateWarningLevel(
        appData.deadline,
        appData.status,
      );

      const saved = (await appRepo.save(appRepo.create(appData as any))) as any;

      await auditRepo.save({
        applicationId: saved.id,
        action: '新建证书申请单',
        operatorRole: '招生顾问',
        operator: saved.responsiblePerson,
        fromStatus: '',
        toStatus: '待签收',
        remark: '系统初始化演示数据，申请单号：' + saved.applicationNo,
        version: 1,
      } as any);

      if (saved.version > 1) {
        await auditRepo.save({
          applicationId: saved.id,
          action: saved.auditRemark || '状态变更',
          operatorRole: saved.currentHandlerRole,
          operator: saved.currentHandler,
          fromStatus: '待签收',
          toStatus: saved.status,
          remark: saved.auditRemark || '',
          version: saved.version,
        } as any);
      }
    }
    console.log('[初始化] 演示证书申请单创建成功，共 7 条');
  }

  console.log('[初始化] 完成，数据库路径：', join(dataDir, 'zqzl-certificate.db'));
  await dataSource.destroy();
}

seed().catch((e) => {
  console.error('[初始化失败]', e);
  process.exit(1);
});
