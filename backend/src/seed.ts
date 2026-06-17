import db from './db.js';
import { hashPassword, ROLES, APPROVAL_STATUS } from './constants.js';
import { generateFormNo } from './utils.js';

const seed = () => {
  const tx = db.transaction(() => {
    db.exec(`
      DELETE FROM audit_logs;
      DELETE FROM build_applications;
      DELETE FROM drawing_reviews;
      DELETE FROM entry_releases;
      DELETE FROM approval_forms;
      DELETE FROM users;
    `);

    const users = [
      { username: 'zhanshang', password: '123456', name: '张展商', role: ROLES.REGISTRAR, department: '展商服务部', phone: '13800000001' },
      { username: 'liwenjian', password: '123456', name: '李文建', role: ROLES.SUPERVISOR, department: '搭建审核部', phone: '13800000002' },
      { username: 'wangxiangmu', password: '123456', name: '王项目', role: ROLES.REVIEWER, department: '项目管理部', phone: '13800000003' }
    ];

    const userIds: Record<string, number> = {};
    const userStmt = db.prepare(`
      INSERT INTO users (username, password, name, role, department, phone)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    users.forEach(u => {
      const r = userStmt.run(u.username, hashPassword(u.password), u.name, u.role, u.department, u.phone);
      userIds[u.username] = Number(r.lastInsertRowid);
    });

    const today = new Date();
    const addDays = (d: Date, n: number) => {
      const nd = new Date(d);
      nd.setDate(nd.getDate() + n);
      return nd.toISOString().split('T')[0];
    };

    const approvalData = [
      {
        form_no: generateFormNo(),
        exhibition_name: '2024上海国际汽车工业博览会',
        booth_no: 'W3-A08',
        exhibitor_name: '蔚来汽车销售服务有限公司',
        contact_person: '张经理',
        contact_phone: '13912345678',
        build_area: 280,
        build_start_date: addDays(today, 3),
        build_end_date: addDays(today, 8),
        deadline: addDays(today, 15),
        status: APPROVAL_STATUS.ARCHIVED,
        created_by: userIds.zhanshang,
        creator: '张展商',
        supervisor: '李文建',
        reviewer: '王项目',
        modules_approved: true,
        supplement_reason: null,
        scene: '顺利完成'
      },
      {
        form_no: generateFormNo(),
        exhibition_name: '2024中国国际进口博览会',
        booth_no: '5.2-C12',
        exhibitor_name: '西门子（中国）有限公司',
        contact_person: '李主管',
        contact_phone: '13987654321',
        build_area: 180,
        build_start_date: addDays(today, 1),
        build_end_date: addDays(today, 5),
        deadline: addDays(today, 1),
        status: APPROVAL_STATUS.DRAFT,
        created_by: userIds.zhanshang,
        creator: '张展商',
        supervisor: null,
        reviewer: null,
        modules_approved: false,
        supplement_reason: null,
        scene: '缺料+临期'
      },
      {
        form_no: generateFormNo(),
        exhibition_name: '2024北京国际医疗仪器设备展览会',
        booth_no: 'E2-B05',
        exhibitor_name: '迈瑞医疗国际股份有限公司',
        contact_person: '王总',
        contact_phone: '13800138000',
        build_area: 320,
        build_start_date: addDays(today, -5),
        build_end_date: addDays(today, -2),
        deadline: addDays(today, -3),
        status: APPROVAL_STATUS.DRAFT,
        created_by: userIds.zhanshang,
        creator: '张展商',
        supervisor: null,
        reviewer: null,
        modules_approved: true,
        supplement_reason: null,
        scene: '超时（已逾期）'
      },
      {
        form_no: generateFormNo(),
        exhibition_name: '2024深圳国际电子展览会',
        booth_no: '9-E22',
        exhibitor_name: '华为技术有限公司',
        contact_person: '陈经理',
        contact_phone: '13666666666',
        build_area: 450,
        build_start_date: addDays(today, 5),
        build_end_date: addDays(today, 12),
        deadline: addDays(today, 10),
        status: APPROVAL_STATUS.SUPPLEMENT,
        created_by: userIds.zhanshang,
        creator: '张展商',
        supervisor: '李文建',
        reviewer: null,
        modules_approved: false,
        supplement_reason: '1. 搭建资质证书已过期，请提供最新版；2. 工人名单缺少身份证号；3. 电气图纸缺少接地系统图。请于3个工作日内补正完毕。',
        scene: '退回补正'
      },
      {
        form_no: generateFormNo(),
        exhibition_name: '2024广州国际建筑装饰博览会',
        booth_no: 'A区-3.1-06',
        exhibitor_name: '欧派家居集团股份有限公司',
        contact_person: '林女士',
        contact_phone: '13777777777',
        build_area: 200,
        build_start_date: addDays(today, 4),
        build_end_date: addDays(today, 9),
        deadline: addDays(today, 20),
        status: APPROVAL_STATUS.PENDING_REVIEW,
        created_by: userIds.zhanshang,
        creator: '张展商',
        supervisor: '李文建',
        reviewer: null,
        modules_approved: true,
        supplement_reason: null,
        scene: '待复核'
      },
      {
        form_no: generateFormNo(),
        exhibition_name: '2024成都国际家具工业展览会',
        booth_no: '6号馆-T18',
        exhibitor_name: '全友家私有限公司',
        contact_person: '赵先生',
        contact_phone: '13555555555',
        build_area: 150,
        build_start_date: addDays(today, 6),
        build_end_date: addDays(today, 11),
        deadline: addDays(today, 8),
        status: APPROVAL_STATUS.DRAFT,
        created_by: userIds.zhanshang,
        creator: '张展商',
        supervisor: null,
        reviewer: null,
        modules_approved: false,
        supplement_reason: null,
        scene: '状态冲突测试（草稿状态尝试归档）'
      }
    ];

    const approvalStmt = db.prepare(`
      INSERT INTO approval_forms
      (form_no, exhibition_name, booth_no, exhibitor_name, contact_person, contact_phone,
       build_area, build_start_date, build_end_date, deadline, status, created_by,
       current_handler, responsible_person, supplement_reason, reviewed_at, archived_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const buildStmt = db.prepare(`
      INSERT INTO build_applications
      (approval_id, company_license, build_qualification, worker_list, insurance_certificate, safety_commitment,
       submit_status, review_status, submitted_by, submitted_at, reviewed_by, reviewed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const drawingStmt = db.prepare(`
      INSERT INTO drawing_reviews
      (approval_id, layout_drawing, structure_drawing, electrical_drawing, fire_safety_drawing,
       submit_status, review_status, submitted_by, submitted_at, reviewed_by, reviewed_at, reviewer_suggestion)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const entryStmt = db.prepare(`
      INSERT INTO entry_releases
      (approval_id, worker_count, vehicle_info, equipment_list, expected_entry_time, safety_training, emergency_contact,
       submit_status, review_status, submitted_by, submitted_at, reviewed_by, reviewed_at, pass_no)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const auditStmt = db.prepare(`
      INSERT INTO audit_logs
      (approval_id, user_id, user_name, user_role, action, module, old_status, new_status, remark, ip_address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    approvalData.forEach((a, idx) => {
      const handler = a.status === APPROVAL_STATUS.DRAFT ? a.creator
        : a.status === APPROVAL_STATUS.SUPPLEMENT ? a.creator
        : a.status === APPROVAL_STATUS.PENDING_REVIEW ? '王项目'
        : null;
      const responsible = a.status === APPROVAL_STATUS.ARCHIVED ? 'system' : handler || a.creator;

      const r = approvalStmt.run(
        a.form_no, a.exhibition_name, a.booth_no, a.exhibitor_name,
        a.contact_person, a.contact_phone, a.build_area, a.build_start_date, a.build_end_date,
        a.deadline, a.status, a.created_by, handler, responsible,
        a.supplement_reason,
        (a.status === APPROVAL_STATUS.PENDING_REVIEW || a.status === APPROVAL_STATUS.ARCHIVED) ? '2024-11-10 10:30:00' : null,
        a.status === APPROVAL_STATUS.ARCHIVED ? '2024-11-11 14:20:00' : null
      );
      const approvalId = Number(r.lastInsertRowid);

      const approved = a.modules_approved;
      const submitStatus = approved || a.status !== APPROVAL_STATUS.DRAFT ? 'approved' : 'pending';
      const reviewStatus = approved ? 'approved' : (a.status === APPROVAL_STATUS.SUPPLEMENT ? 'rejected' : 'pending');
      const submitTime = new Date(today.getTime() - 86400000 * (idx + 1)).toISOString().replace('T', ' ').slice(0, 19);
      const reviewTime = new Date(today.getTime() - 86400000 * idx).toISOString().replace('T', ' ').slice(0, 19);

      buildStmt.run(
        approvalId,
        approved ? `营业执照-扫描件-${a.exhibitor_name.slice(0,4)}.pdf` : (idx === 1 ? '' : `营业执照-待补充`),
        approved ? `建筑装饰工程专业承包资质-二级.pdf` : (idx === 3 ? '资质已过期' : `资质证书-待上传`),
        approved ? `工人名单(含身份证号)-${a.build_area >= 200 ? '15' : '10'}人.xlsx` : (idx === 3 ? '名单缺少身份证号' : ''),
        approved ? `建筑工程一切险-保单.pdf` : '',
        approved ? `施工安全责任承诺书-盖章版.pdf` : '',
        submitStatus, reviewStatus,
        userIds.zhanshang, submitTime,
        reviewStatus !== 'pending' ? userIds.liwenjian : null,
        reviewStatus !== 'pending' ? reviewTime : null
      );

      drawingStmt.run(
        approvalId,
        approved ? `展位平面布置图-版本2.dwg` : (idx === 1 ? '' : '平面图-初稿'),
        approved ? `展台结构受力计算书+施工图.dwg` : (idx === 3 ? '结构图缺少节点详图' : ''),
        approved ? `强电配电系统图+照明布置图.dwg` : (idx === 3 ? '缺少接地系统图' : ''),
        approved ? `消防喷淋布置图+防火分区示意图.dwg` : '',
        submitStatus, reviewStatus,
        userIds.zhanshang, submitTime,
        reviewStatus !== 'pending' ? userIds.liwenjian : null,
        reviewStatus !== 'pending' ? reviewTime : null,
        reviewStatus === 'approved' ? '图纸完整，结构安全，符合消防规范' : (reviewStatus === 'rejected' ? '图纸不完整，见补正说明' : '')
      );

      const passNo = approved ? `JC-${approvalId}-${1000 + idx}` : null;
      entryStmt.run(
        approvalId,
        a.build_area >= 200 ? 15 : 10,
        approved ? '货车×2(沪A12345,沪B67890),叉车×1' : '',
        approved ? `展具清单-${a.build_area}平.xlsx` : '',
        a.build_start_date + ' 08:00',
        approved ? `进场前安全培训记录-${15 + idx}人签字.pdf` : '',
        approved ? a.contact_phone : '',
        submitStatus, reviewStatus,
        userIds.zhanshang, submitTime,
        reviewStatus !== 'pending' ? userIds.liwenjian : null,
        reviewStatus !== 'pending' ? reviewTime : null,
        passNo
      );

      auditStmt.run(approvalId, userIds.zhanshang, '张展商', ROLES.REGISTRAR,
        '创建审批单', '搭建审批单', null, 'draft',
        `【${a.scene}】${a.exhibition_name} - ${a.exhibitor_name}`, '127.0.0.1');

      if (a.status !== APPROVAL_STATUS.DRAFT || approved) {
        auditStmt.run(approvalId, userIds.zhanshang, '张展商', ROLES.REGISTRAR,
          '提交业务模块', '搭建申请+图纸审核+进场放行', 'draft', 'draft',
          `展商服务已维护入口数据并提交`, '127.0.0.1');
      }

      if (a.status === APPROVAL_STATUS.SUPPLEMENT) {
        auditStmt.run(approvalId, userIds.liwenjian, '李文建', ROLES.SUPERVISOR,
          '发起退回补正', '搭建审批单', 'draft', 'supplement',
          a.supplement_reason || '', '127.0.0.1');
      }

      if (a.status === APPROVAL_STATUS.PENDING_REVIEW || a.status === APPROVAL_STATUS.ARCHIVED) {
        auditStmt.run(approvalId, userIds.liwenjian, '李文建', ROLES.SUPERVISOR,
          '审核通过业务模块', '搭建申请', 'approved', 'approved',
          '搭建资质齐全、保险有效、安全承诺已签署', '127.0.0.1');
        auditStmt.run(approvalId, userIds.liwenjian, '李文建', ROLES.SUPERVISOR,
          '审核通过业务模块', '图纸审核', 'approved', 'approved',
          '图纸完整、结构安全、消防合规', '127.0.0.1');
        auditStmt.run(approvalId, userIds.liwenjian, '李文建', ROLES.SUPERVISOR,
          '审核通过业务模块', '进场放行', 'approved', 'approved',
          `通行证号: ${passNo}, 人员${a.build_area >= 200 ? 15 : 10}人已完成安全培训`, '127.0.0.1');
        auditStmt.run(approvalId, userIds.liwenjian, '李文建', ROLES.SUPERVISOR,
          '办理完成送复核', '搭建审批单', 'draft', 'pending_review',
          '三模块全部通过，送项目负责人复核', '127.0.0.1');
      }

      if (a.status === APPROVAL_STATUS.ARCHIVED) {
        auditStmt.run(approvalId, userIds.wangxiangmu, '王项目', ROLES.REVIEWER,
          '复核归档', '搭建审批单', 'pending_review', 'archived',
          `项目负责人已确认，月底集中处理闭环完成，归档日期: 2024-11-11`, '127.0.0.1');
      }
    });

    console.log('✅ 演示数据初始化成功');
    console.log('');
    console.log('📋 演示账号：');
    console.log('  搭建审批登记员(展商服务)  username: zhanshang   password: 123456');
    console.log('  搭建审批审核主管(搭建审核) username: liwenjian   password: 123456');
    console.log('  展会主办方复核负责人       username: wangxiangmu password: 123456');
    console.log('');
    console.log('🎯 样例场景：');
    approvalData.forEach((a, i) => {
      const statusText = a.status === 'draft' ? '草稿' : a.status === 'supplement' ? '退回补正' : a.status === 'pending_review' ? '待复核' : '已归档';
      console.log(`  ${i + 1}. ${a.scene} 单号: ${a.form_no} 状态: ${statusText}`);
    });
  });

  tx();
};

seed();
