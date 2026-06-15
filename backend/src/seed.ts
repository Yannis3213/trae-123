import { DataSource } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { User, UserRole } from './entities/user.entity';
import {
  MediaInvitation,
  InvitationStage,
  InvitationStatus,
} from './entities/media-invitation.entity';
import { ProcessingRecord, ProcessingAction } from './entities/processing-record.entity';
import { AuditLog, AuditAction } from './entities/audit-log.entity';
import { Attachment, AttachmentType } from './entities/attachment.entity';
import { ExceptionReason, ExceptionCategory } from './entities/exception-reason.entity';
import * as path from 'path';
import * as fs from 'fs';

async function seed() {
  const dataDir = path.join(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const AppDataSource = new DataSource({
    type: 'sqlite',
    database: path.join(dataDir, 'media-invitation.db'),
    entities: [
      User,
      MediaInvitation,
      Attachment,
      ProcessingRecord,
      AuditLog,
      ExceptionReason,
    ],
    synchronize: true,
    logging: true,
  });

  await AppDataSource.initialize();
  console.log('Database connected');

  const userRepo = AppDataSource.getRepository(User);
  const invRepo = AppDataSource.getRepository(MediaInvitation);
  const procRepo = AppDataSource.getRepository(ProcessingRecord);
  const auditRepo = AppDataSource.getRepository(AuditLog);
  const attachRepo = AppDataSource.getRepository(Attachment);
  const exRepo = AppDataSource.getRepository(ExceptionReason);

  const existingUsers = await userRepo.count();
  if (existingUsers > 0) {
    console.log('Users already seeded, skipping...');
  } else {
    const hashedPwd = await bcrypt.hash('Pass@1234', 10);
    const users = [
      {
        username: 'manager',
        displayName: '客户经理-张伟',
        role: UserRole.ACCOUNT_MANAGER,
      },
      {
        username: 'registrar',
        displayName: '媒体邀约登记员-李娜',
        role: UserRole.INVITATION_REGISTRAR,
      },
      {
        username: 'supervisor',
        displayName: '媒体邀约审核主管-王强',
        role: UserRole.INVITATION_SUPERVISOR,
      },
      {
        username: 'reviewer',
        displayName: '复核负责人-赵敏',
        role: UserRole.REVIEW_LEADER,
      },
    ];
    const savedUsers: User[] = [];
    for (const u of users) {
      const user = userRepo.create({
        username: u.username,
        displayName: u.displayName,
        role: u.role,
        passwordHash: hashedPwd,
      });
      savedUsers.push(await userRepo.save(user));
    }
    console.log(`Seeded ${savedUsers.length} users`);
    console.log('所有账号密码统一为: Pass@1234');
  }

  const allUsers = await userRepo.find();
  const usersMap: Record<string, User> = {};
  allUsers.forEach((u) => (usersMap[u.role] = u));

  const existingInvs = await invRepo.count();
  if (existingInvs > 0) {
    console.log('Sample data already seeded, skipping invitations...');
  } else {
    const now = new Date();
    const fmt = (offsetDays: number) => {
      const d = new Date(now);
      d.setDate(d.getDate() + offsetDays);
      return d.toISOString().slice(0, 10);
    };

    const registrar = usersMap[UserRole.INVITATION_REGISTRAR];
    const supervisor = usersMap[UserRole.INVITATION_SUPERVISOR];
    const reviewer = usersMap[UserRole.REVIEW_LEADER];

    const scenarios = [
      {
        name: '样例1-顺利归档',
        data: {
          invitationNo: 'MI202606100001',
          mediaName: '新华社',
          mediaCategory: '国家级通讯社',
          reporterName: '陈记者',
          reporterPhone: '13800000001',
          reporterEmail: 'chen@xinhua.example',
          interviewDate: fmt(-5),
          interviewLocation: '总部大厦A座3楼会议室',
          interviewTopic: '2026年战略发布会专题采访',
          guestName: '刘总裁',
          guestTitle: '集团总裁',
          guestConfirmDate: fmt(-8),
          guestConfirmed: true,
          registrationDate: fmt(-4),
          registrationRemark: '采访已完成，稿件将于下周一见报',
          currentStage: InvitationStage.INVITATION_REGISTRATION,
          currentStatus: InvitationStatus.ARCHIVED,
          batchNo: 'BATCH-DEMO-001',
          source: '客户经理提交',
          registrarId: registrar?.id,
          supervisorId: supervisor?.id,
          reviewerId: reviewer?.id,
          createdById: registrar?.id,
          evidenceNote: '现场照片3张、采访录音1份、采访提纲已签署',
          registrarNote: '信息完整，提交审核',
          supervisorNote: '采访流程规范，嘉宾出席完整，可归档',
          reviewerNote: '复核通过，已归档',
          deadline: fmt(3),
        },
        exceptionType: null,
      },
      {
        name: '样例2-缺料待补正',
        data: {
          invitationNo: 'MI202606120002',
          mediaName: '人民日报',
          mediaCategory: '国家级报纸',
          reporterName: '孙记者',
          reporterPhone: '13800000002',
          reporterEmail: 'sun@people.example',
          interviewDate: fmt(7),
          interviewLocation: '北京分公司会议厅',
          interviewTopic: '绿色能源战略专访',
          guestName: '周副总裁',
          guestTitle: '分管能源业务副总裁',
          guestConfirmed: false,
          currentStage: InvitationStage.GUEST_CONFIRMATION,
          currentStatus: InvitationStatus.MATERIALS_MISSING,
          batchNo: 'BATCH-DEMO-001',
          source: '线下台账导入',
          registrarId: registrar?.id,
          supervisorId: supervisor?.id,
          createdById: registrar?.id,
          exceptionNote: '缺少嘉宾签字确认函、缺少采访场地布置图',
          supervisorNote: '请补齐嘉宾确认函和场地信息后再次提交',
          deadline: fmt(2),
        },
        exceptionType: 'materials_missing',
      },
      {
        name: '样例3-超时未处理',
        data: {
          invitationNo: 'MI202606010003',
          mediaName: '央视财经频道',
          mediaCategory: '国家级电视',
          reporterName: '吴编导',
          reporterPhone: '13800000003',
          reporterEmail: 'wu@cctv.example',
          interviewDate: fmt(-1),
          interviewLocation: '上海演播中心',
          interviewTopic: '上市公司年报解读直播',
          currentStage: InvitationStage.MEDIA_INVITATION,
          currentStatus: InvitationStatus.TIMEOUT,
          batchNo: 'BATCH-DEMO-002',
          source: '客户经理提交',
          registrarId: registrar?.id,
          supervisorId: supervisor?.id,
          createdById: registrar?.id,
          exceptionNote: '嘉宾档期协调失败，超过预约时间，采访未落实',
          supervisorNote: '需要重新排期，建议联系央视另择时间',
          deadline: fmt(-2),
        },
        exceptionType: 'timeout',
      },
      {
        name: '样例4-退回补正',
        data: {
          invitationNo: 'MI202606150004',
          mediaName: '经济观察报',
          mediaCategory: '财经类周报',
          reporterName: '郑记者',
          reporterPhone: '13800000004',
          reporterEmail: 'zheng@eeo.example',
          interviewDate: fmt(10),
          interviewLocation: '深圳研发中心',
          interviewTopic: '科技创新板块深度报道',
          currentStage: InvitationStage.MEDIA_INVITATION,
          currentStatus: InvitationStatus.RETURNED_FOR_CORRECTION,
          batchNo: 'BATCH-DEMO-002',
          source: '线下台账导入',
          registrarId: registrar?.id,
          supervisorId: supervisor?.id,
          createdById: registrar?.id,
          exceptionNote: '记者证件缺失、采访提纲内容不完整、媒体资质证明未提交',
          supervisorNote: '退回原因：1.缺少记者证扫描件；2.采访提纲未列出核心问题；3.未提供媒体机构资质证明',
          deadline: fmt(5),
        },
        exceptionType: 'return',
      },
      {
        name: '样例5-状态冲突',
        data: {
          invitationNo: 'MI202606140005',
          mediaName: '第一财经',
          mediaCategory: '财经媒体',
          reporterName: '黄记者',
          reporterPhone: '13800000005',
          reporterEmail: 'huang@yicai.example',
          interviewDate: fmt(4),
          interviewLocation: '线上视频会议',
          interviewTopic: 'CEO换届后战略方向专访',
          guestName: '新CEO-陈总',
          guestTitle: '首席执行官',
          guestConfirmed: true,
          currentStage: InvitationStage.GUEST_CONFIRMATION,
          currentStatus: InvitationStatus.STATUS_CONFLICT,
          batchNo: 'BATCH-DEMO-003',
          source: '线下台账导入',
          registrarId: registrar?.id,
          supervisorId: supervisor?.id,
          createdById: registrar?.id,
          exceptionNote: '登记系统显示嘉宾已确认，但嘉宾秘书称未收到邀请，线下台账与系统数据冲突',
          differenceNote: '线下台账嘉宾确认日期为6月10日，系统为6月14日；线下记录采访地点为上海总部，系统记录为线上',
          supervisorNote: '需要三方核实：登记员、嘉宾秘书、客户经理。请在48小时内提供真实的确认凭证',
          deadline: fmt(1),
        },
        exceptionType: 'conflict',
      },
    ];

    for (const s of scenarios) {
      const inv = invRepo.create(s.data as any);
      const savedResult: any = await invRepo.save(inv as any);
      const savedInv = Array.isArray(savedResult) ? savedResult[0] : savedResult;
      console.log(`Created scenario: ${s.name} -> ${savedInv.invitationNo}`);

      const recordId: string = savedInv.id;
      const currentStatus = savedInv.currentStatus;

      await procRepo.save({
        action: ProcessingAction.CREATE,
        toStage: InvitationStage.MEDIA_INVITATION,
        toStatus: InvitationStatus.DRAFT,
        invitationId: recordId,
        operatorId: registrar?.id,
        remark: `创建邀约单 - ${s.name}`,
      } as any);

      await auditRepo.save({
        action: AuditAction.CREATED,
        invitationId: recordId,
        userId: registrar?.id,
        detail: `创建样例邀约单: ${s.name}`,
        newValue: JSON.stringify(s.data),
      } as any);

      if (currentStatus === InvitationStatus.ARCHIVED) {
        await procRepo.save([
          {
            action: ProcessingAction.SUBMIT,
            fromStage: InvitationStage.MEDIA_INVITATION,
            toStage: InvitationStage.MEDIA_INVITATION,
            fromStatus: InvitationStatus.DRAFT,
            toStatus: InvitationStatus.PENDING_REVIEW,
            invitationId: recordId,
            operatorId: registrar?.id,
            remark: '登记员提交审核',
          },
          {
            action: ProcessingAction.REVIEW,
            fromStage: InvitationStage.MEDIA_INVITATION,
            toStage: InvitationStage.GUEST_CONFIRMATION,
            fromStatus: InvitationStatus.PENDING_REVIEW,
            toStatus: InvitationStatus.IN_PROGRESS,
            invitationId: recordId,
            operatorId: supervisor?.id,
            remark: '主管审批：媒体邀约通过，进入嘉宾确认阶段',
          },
          {
            action: ProcessingAction.REVIEW,
            fromStage: InvitationStage.GUEST_CONFIRMATION,
            toStage: InvitationStage.INVITATION_REGISTRATION,
            fromStatus: InvitationStatus.IN_PROGRESS,
            toStatus: InvitationStatus.IN_PROGRESS,
            invitationId: recordId,
            operatorId: supervisor?.id,
            remark: '主管审批：嘉宾确认完成，进入邀约单登记阶段',
          },
          {
            action: ProcessingAction.SUBMIT_FINAL,
            fromStage: InvitationStage.INVITATION_REGISTRATION,
            toStage: InvitationStage.INVITATION_REGISTRATION,
            fromStatus: InvitationStatus.IN_PROGRESS,
            toStatus: InvitationStatus.PENDING_FINAL_REVIEW,
            invitationId: recordId,
            operatorId: supervisor?.id,
            remark: '主管提交复核归档',
          },
          {
            action: ProcessingAction.ARCHIVE,
            fromStage: InvitationStage.INVITATION_REGISTRATION,
            toStage: InvitationStage.INVITATION_REGISTRATION,
            fromStatus: InvitationStatus.PENDING_FINAL_REVIEW,
            toStatus: InvitationStatus.ARCHIVED,
            invitationId: recordId,
            operatorId: reviewer?.id,
            remark: '复核通过，已归档',
          },
        ] as any[]);
      }

      if (s.exceptionType && currentStatus !== InvitationStatus.ARCHIVED) {
        let cat: ExceptionCategory;
        let title: string;
        let desc: string;
        switch (s.exceptionType) {
          case 'materials_missing':
            cat = ExceptionCategory.MATERIAL_MISSING;
            title = '材料缺失';
            desc = '办理过程中发现材料不齐全，需要登记员补齐';
            break;
          case 'timeout':
            cat = ExceptionCategory.TIMEOUT;
            title = '超时未完成';
            desc = '超过预约截止时间仍未完成办理';
            break;
          case 'conflict':
            cat = ExceptionCategory.STATUS_CONFLICT;
            title = '状态数据冲突';
            desc = '线下台账与系统登记数据不一致';
            break;
          case 'return':
            cat = ExceptionCategory.DATA_ERROR;
            title = '数据不规范被退回';
            desc = '首次提交审核未通过，被退回补正';
            break;
          default:
            cat = ExceptionCategory.OTHER;
            title = '其他异常';
            desc = s.data.exceptionNote || '';
        }
        await exRepo.save({
          category: cat,
          title,
          description: `${desc}。详细说明：${s.data.exceptionNote || '无'}`,
          invitationId: recordId,
          reportedById: supervisor?.id,
          resolved: false,
        } as any);
        await auditRepo.save({
          action: AuditAction.EXCEPTION_REPORTED,
          invitationId: recordId,
          userId: supervisor?.id,
          detail: `异常报告: ${title}`,
          newValue: desc,
        } as any);
      }

      if (currentStatus === InvitationStatus.ARCHIVED) {
        await attachRepo.save([
          {
            fileName: 'sample_invitation_letter.pdf',
            originalName: '媒体邀请函_新华社.pdf',
            mimeType: 'application/pdf',
            fileSize: 102400,
            attachmentType: AttachmentType.INVITATION_LETTER,
            description: '正式媒体邀请函扫描件',
            invitationId: recordId,
            uploadedById: registrar?.id,
          },
          {
            fileName: 'sample_guest_confirm.pdf',
            originalName: '嘉宾确认函_刘总裁.pdf',
            mimeType: 'application/pdf',
            fileSize: 51200,
            attachmentType: AttachmentType.GUEST_CONFIRM_DOC,
            description: '嘉宾出席确认函签字版',
            invitationId: recordId,
            uploadedById: registrar?.id,
          },
          {
            fileName: 'sample_agenda.docx',
            originalName: '采访议程安排.docx',
            mimeType: 'application/msword',
            fileSize: 25600,
            attachmentType: AttachmentType.INTERVIEW_AGENDA,
            description: '采访流程与问题清单',
            invitationId: recordId,
            uploadedById: supervisor?.id,
          },
          {
            fileName: 'evidence_photos.zip',
            originalName: '采访现场照片.zip',
            mimeType: 'application/zip',
            fileSize: 2048000,
            attachmentType: AttachmentType.EVIDENCE,
            description: '采访现场拍摄的照片、录音、录像等证据',
            invitationId: recordId,
            uploadedById: supervisor?.id,
          },
        ] as any[]);
      }
    }

    console.log('Seeding completed successfully!');
  }

  await AppDataSource.destroy();
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seeding failed:', err);
  process.exit(1);
});
