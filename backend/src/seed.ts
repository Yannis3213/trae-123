import 'reflect-metadata';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as path from 'path';
import * as fs from 'fs';
import { User, UserRole } from './auth/user.entity';
import { KnowledgeOrder, OrderStatus, OrderStage, WarningLevel } from './orders/order.entity';
import { EvidenceFile } from './orders/evidence.entity';
import { AuditTrail } from './audit/audit.entity';
import { MonthlyQueue, QueueStatus } from './queue/queue.entity';
import { v4 as uuid } from 'uuid';

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'krc.sqlite');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (fs.existsSync(DB_PATH)) fs.unlinkSync(DB_PATH);

const AppDataSource = new DataSource({
  type: 'sqlite',
  database: DB_PATH,
  entities: [User, KnowledgeOrder, EvidenceFile, AuditTrail, MonthlyQueue],
  synchronize: true,
  logging: false,
});

async function hash(pwd: string) {
  return bcrypt.hash(pwd, 10);
}

async function seed() {
  await AppDataSource.initialize();
  console.log('[SEED] SQLite 数据库已初始化 ->', DB_PATH);

  const em = AppDataSource.manager;

  const users = [
    { username: 'admin_li', displayName: '系统管理员 - 李总', role: 'ADMIN' as UserRole, password: '123456' },
    { username: 'agent_zhang', displayName: '客服坐席 - 张小雨', role: 'CS_AGENT' as UserRole, password: '123456' },
    { username: 'agent_wang', displayName: '客服坐席 - 王大力', role: 'CS_AGENT' as UserRole, password: '123456' },
    { username: 'qc_liu', displayName: '质检主管 - 刘慧敏', role: 'QC_SUPERVISOR' as UserRole, password: '123456' },
    { username: 'qc_chen', displayName: '质检主管 - 陈建国', role: 'QC_SUPERVISOR' as UserRole, password: '123456' },
    { username: 'manager_zhao', displayName: '客服经理 - 赵敏', role: 'CS_MANAGER' as UserRole, password: '123456' },
  ];

  const savedUsers: User[] = [];
  for (const u of users) {
    const saved = await em.save(User, em.create(User, {
      username: u.username,
      displayName: u.displayName,
      role: u.role,
      passwordHash: await hash(u.password),
      active: true,
    }));
    savedUsers.push(saved);
    console.log(`[SEED] 用户 ${u.username} / 密码 ${u.password} / 角色 ${u.role} - 已创建`);
  }

  const agent1 = savedUsers.find(u => u.username === 'agent_zhang')!;
  const agent2 = savedUsers.find(u => u.username === 'agent_wang')!;
  const qc1 = savedUsers.find(u => u.username === 'qc_liu')!;
  const qc2 = savedUsers.find(u => u.username === 'qc_chen')!;
  const manager = savedUsers.find(u => u.username === 'manager_zhao')!;

  const now = new Date();
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

  const ordersSpec: {
    orderNo: string;
    title: string;
    content: string;
    status: OrderStatus;
    stage: OrderStage;
    category: string;
    level: WarningLevel;
    deadline: string;
    owner: User;
    reg: User;
    ver?: User;
    arc?: User;
    next?: User;
    hasEvidence: boolean;
    anomalyNote?: string;
  }[] = [
    {
      orderNo: '2026-K-06001', title: '理赔流程第3条条款解释修正',
      content: '客户来电投诉："等待期"定义与条款原文不一致，要求纠正。',
      status: 'PENDING_AUDIT', stage: 'REGISTER', category: '理赔管理',
      level: 'DANGER', deadline: fmt(addDays(now, -2)), owner: agent1, reg: agent1, next: qc1,
      hasEvidence: true, anomalyNote: '客户提供了两份不同的条款副本。',
    },
    {
      orderNo: '2026-K-06002', title: '健康告知遗漏项目补充',
      content: '体检异常未纳入健康告知清单，需补充甲状腺结节。',
      status: 'PENDING_AUDIT', stage: 'VERIFY', category: '核保核赔',
      level: 'WARNING', deadline: fmt(addDays(now, 3)), owner: qc1, reg: agent2, ver: qc1, next: manager,
      hasEvidence: true,
    },
    {
      orderNo: '2026-K-06003', title: '续保时续保宽限日表述更正',
      content: '宽限日应由"60天"更正为条款约定"30天"。',
      status: 'AUDIT_PASSED', stage: 'VERIFY', category: '保全业务',
      level: 'WARNING', deadline: fmt(addDays(now, 2)), owner: qc2, reg: agent2, ver: qc2, next: manager,
      hasEvidence: true, anomalyNote: '已核验合同原件与客服语料库。',
    },
    {
      orderNo: '2026-K-06004', title: '保单贷款计算利率口径统一',
      content: '知识库使用的利率与精算部文件不一致，统一为 4.85%。',
      status: 'AUDIT_PASSED', stage: 'ARCHIVE', category: '保全业务',
      level: 'NORMAL', deadline: fmt(addDays(now, 5)), owner: manager, reg: agent1, ver: qc1, arc: undefined, next: undefined,
      hasEvidence: true,
    },
    {
      orderNo: '2026-K-06005', title: '退保手续费比例说明',
      content: '客服与客户对话中，退保手续费比例被误报为"3%"，实际应为首年"5%"。',
      status: 'PENDING_AUDIT', stage: 'REGISTER', category: '保全业务',
      level: 'DANGER', deadline: fmt(addDays(now, -1)), owner: agent1, reg: agent1, next: qc1,
      hasEvidence: false, anomalyNote: '通话录音证据待补。',
    },
    {
      orderNo: '2026-K-06006', title: '少儿险投保年龄上限修正',
      content: '知识库描述"18岁"应为"17岁"，需同步修订语料。',
      status: 'SYNCED', stage: 'ARCHIVE', category: '产品规则',
      level: 'NORMAL', deadline: fmt(addDays(now, -5)), owner: manager, reg: agent2, ver: qc2, arc: manager, next: undefined,
      hasEvidence: true,
    },
    {
      orderNo: '2026-K-06007', title: '受益人指定顺位说明',
      content: '投保单受益人栏默认"法定"改为"指定顺位"。',
      status: 'SYNCED', stage: 'ARCHIVE', category: '核保核赔',
      level: 'NORMAL', deadline: fmt(addDays(now, -8)), owner: manager, reg: agent1, ver: qc1, arc: manager, next: undefined,
      hasEvidence: true,
    },
  ];

  const savedOrders: KnowledgeOrder[] = [];
  for (const s of ordersSpec) {
    const order = em.create(KnowledgeOrder, {
      orderNo: s.orderNo,
      title: s.title,
      content: s.content,
      status: s.status,
      stage: s.stage,
      knowledgeCategory: s.category,
      warningLevel: s.level,
      deadline: s.deadline,
      ownerId: s.owner.id,
      registeredById: s.reg.id,
      verifiedById: s.ver?.id,
      archivedById: s.arc?.id,
      nextHandlerId: s.next?.id,
      hasEvidence: s.hasEvidence,
      anomalyNote: s.anomalyNote,
      version: Math.floor(Math.random() * 3) + 1,
      registeredAt: addDays(now, -10 + Math.floor(Math.random() * 8)),
      verifiedAt: s.ver ? addDays(now, -6 + Math.floor(Math.random() * 5)) : undefined,
      archivedAt: s.arc ? addDays(now, -2 + Math.floor(Math.random() * 2)) : undefined,
    });
    const so = await em.save(order);
    savedOrders.push(so);

    if (s.hasEvidence) {
      const types = ['SCREENSHOT', 'AUDIO', 'DOCUMENT', 'LOG'];
      const count = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < count; i++) {
        const t = types[Math.floor(Math.random() * types.length)] as any;
        await em.save(EvidenceFile, em.create(EvidenceFile, {
          orderId: so.id,
          fileName: `${s.orderNo}_证据_${i + 1}.${t === 'SCREENSHOT' ? 'png' : t === 'AUDIO' ? 'wav' : t === 'LOG' ? 'log' : 'pdf'}`,
          storedName: `${uuid()}.dat`,
          evidenceType: t,
          description: `${s.category} 相关证据 #${i + 1}`,
          uploadedById: [s.reg, s.ver, s.arc].find(u => u)?.id,
          verifyStatus: 'verified',
        }));
      }
    }

    const actions: Array<{ a: string; n: string; before: any; after: any; actor: User }> = [
      { a: 'CREATE', n: `登记知识修订单【${s.orderNo}】`, before: null, after: { status: 'PENDING_AUDIT', stage: 'REGISTER' }, actor: s.reg },
    ];
    if (s.ver) actions.push({ a: 'ADVANCE', n: `质检主管核验推进至【审核通过】`, before: { status: 'PENDING_AUDIT', stage: 'REGISTER' }, after: { status: 'AUDIT_PASSED', stage: 'VERIFY' }, actor: s.ver });
    if (s.arc) actions.push({ a: 'ADVANCE', n: `客服经理复核归档【已同步】`, before: { status: 'AUDIT_PASSED', stage: 'ARCHIVE' }, after: { status: 'SYNCED', stage: 'ARCHIVE' }, actor: s.arc });
    for (const act of actions) {
      await em.save(AuditTrail, em.create(AuditTrail, {
        orderId: so.id,
        action: act.a as any,
        before: act.before,
        after: act.after,
        note: act.n,
        actorId: act.actor.id,
        actorName: act.actor.displayName,
        actorRole: act.actor.role,
      }));
    }
  }
  console.log(`[SEED] 知识修订单示例 ${savedOrders.length} 条 - 已创建`);

  const monthTag = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  for (const o of savedOrders) {
    let qs: QueueStatus = 'OPEN';
    if (o.status === 'SYNCED') qs = 'DONE';
    else if (o.deadline && new Date(o.deadline).getTime() < new Date().setHours(0, 0, 0, 0)) qs = 'OVERDUE';
    else if (o.status === 'AUDIT_PASSED') qs = 'IN_PROGRESS';
    await em.save(MonthlyQueue, em.create(MonthlyQueue, {
      orderId: o.id,
      monthTag,
      ownerId: o.ownerId,
      deadline: o.deadline,
      warningLevel: o.warningLevel,
      queueStatus: qs,
      reminderCount: qs === 'OVERDUE' ? 2 : 0,
    }));
  }
  console.log(`[SEED] ${monthTag} 月底队列已初始化`);

  await AppDataSource.destroy();
  console.log('[SEED] 完成。启动后端后可直接使用。');
}

seed().catch(err => { console.error('[SEED] 错误:', err); process.exit(1); });
