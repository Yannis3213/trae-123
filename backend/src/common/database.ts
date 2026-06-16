import Database from 'better-sqlite3';
import * as fs from 'fs';
import * as path from 'path';
import { Injectable } from '@nestjs/common';

@Injectable()
class DatabaseService {
  private _db: Database.Database;

  constructor() {
    const dbDir = path.resolve(__dirname, '../../data');
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }
    this._db = new Database(path.join(dbDir, 'visitor.db'));
    this._db.pragma('journal_mode = WAL');
    this._db.pragma('foreign_keys = ON');
    this.createTables();
    this.seedData();
  }

  get db(): Database.Database {
    return this._db;
  }

  private createTables(): void {
    this._db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE,
        password TEXT,
        role TEXT,
        display_name TEXT
      );

      CREATE TABLE IF NOT EXISTS visitor_applications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        application_no TEXT UNIQUE,
        visitor_name TEXT,
        visitor_phone TEXT,
        visitor_id_card TEXT,
        company_name TEXT,
        host_name TEXT,
        host_department TEXT,
        visit_purpose TEXT,
        visit_date TEXT,
        expected_entry_time TEXT,
        expected_exit_time TEXT,
        vehicle_plate TEXT,
        materials_status TEXT,
        missing_materials_desc TEXT,
        status TEXT,
        current_handler TEXT,
        current_handler_name TEXT,
        exception_reason TEXT,
        is_overdue INTEGER DEFAULT 0,
        overdue_days INTEGER DEFAULT 0,
        correction_count INTEGER DEFAULT 0,
        version INTEGER DEFAULT 1,
        audit_notes TEXT,
        module TEXT,
        review_result TEXT,
        reviewed_by TEXT,
        reviewed_by_name TEXT,
        reviewed_at TEXT,
        overdue_release_notes TEXT,
        conflict_resolved INTEGER DEFAULT 0,
        created_at TEXT,
        updated_at TEXT
      );

      CREATE TABLE IF NOT EXISTS material_supplements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        application_id INTEGER,
        application_no TEXT,
        material_name TEXT,
        material_status TEXT,
        supplement_time TEXT,
        supplemented_by TEXT,
        supplemented_by_role TEXT,
        remarks TEXT,
        created_at TEXT
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        application_id INTEGER,
        application_no TEXT,
        operator TEXT,
        operator_role TEXT,
        action TEXT,
        old_status TEXT,
        new_status TEXT,
        old_handler TEXT,
        new_handler TEXT,
        exception_reason TEXT,
        failure_reason TEXT,
        notes TEXT,
        version INTEGER,
        created_at TEXT
      );
    `);

    try {
      this._db.prepare('ALTER TABLE visitor_applications ADD COLUMN review_result TEXT').run();
    } catch (e) {}
    try {
      this._db.prepare('ALTER TABLE visitor_applications ADD COLUMN reviewed_by TEXT').run();
    } catch (e) {}
    try {
      this._db.prepare('ALTER TABLE visitor_applications ADD COLUMN reviewed_by_name TEXT').run();
    } catch (e) {}
    try {
      this._db.prepare('ALTER TABLE visitor_applications ADD COLUMN reviewed_at TEXT').run();
    } catch (e) {}
    try {
      this._db.prepare('ALTER TABLE visitor_applications ADD COLUMN overdue_release_notes TEXT').run();
    } catch (e) {}
    try {
      this._db.prepare('ALTER TABLE visitor_applications ADD COLUMN conflict_resolved INTEGER DEFAULT 0').run();
    } catch (e) {}
  }

  seedData(): void {
    const userCount = this._db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
    if (userCount.count > 0) {
      return;
    }

    const insertUser = this._db.prepare(`
      INSERT INTO users (username, password, role, display_name) VALUES (?, ?, ?, ?)
    `);

    const insertApp = this._db.prepare(`
      INSERT INTO visitor_applications (
        application_no, visitor_name, visitor_phone, visitor_id_card,
        company_name, host_name, host_department, visit_purpose,
        visit_date, expected_entry_time, expected_exit_time, vehicle_plate,
        materials_status, missing_materials_desc, status,
        current_handler, current_handler_name, exception_reason,
        is_overdue, overdue_days, correction_count, version, audit_notes, module,
        review_result, reviewed_by, reviewed_by_name, reviewed_at,
        overdue_release_notes, conflict_resolved,
        created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?
      )
    `);

    const insertLog = this._db.prepare(`
      INSERT INTO audit_logs (
        application_id, application_no, operator, operator_role,
        action, old_status, new_status, old_handler, new_handler,
        exception_reason, failure_reason, notes, version, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertMatSupp = this._db.prepare(`
      INSERT INTO material_supplements (
        application_id, application_no, material_name, material_status,
        supplement_time, supplemented_by, supplemented_by_role, remarks, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const now = new Date().toISOString();
    const date1 = '2026-06-01';
    const date2 = '2026-06-05';
    const date3 = '2026-06-10';
    const date4 = '2026-06-12';
    const date5 = '2026-06-15';
    const date6 = '2026-06-18';
    const date7 = '2026-06-20';
    const date8 = '2026-06-22';
    const date9 = '2026-06-25';
    const date10 = '2026-06-28';

    const transaction = this._db.transaction(() => {
      insertUser.run('kefu01', '123456', '企业客服', '李服务');
      insertUser.run('gongcheng01', '123456', '工程主管', '王工程');
      insertUser.run('jingli01', '123456', '园区经理', '张经理');

      insertApp.run(
        'FK202606010001', '赵强', '13800001001', '310101199001011234',
        '华芯半导体有限公司', '陈志远', '研发部', '设备检修访问',
        date1, '09:00', '17:00', '沪A12345',
        'complete', null, '待分派',
        '企业客服', '李服务', null,
        0, 0, 0, 1, null, '访客预约',
        null, null, null, null, null, 0,
        '2026-06-01T08:30:00.000Z', '2026-06-01T08:30:00.000Z'
      );

      insertApp.run(
        'FK202606050002', '孙丽', '13800002002', '310102198505052345',
        '鼎盛物流集团', '刘建国', '仓储部', '合同洽谈',
        date2, '10:00', '16:00', null,
        'complete', null, '已转办',
        '工程主管', '王工程', null,
        0, 0, 0, 2, null, '门岗核验',
        null, null, null, null, null, 0,
        '2026-06-05T09:15:00.000Z', '2026-06-05T14:00:00.000Z'
      );

      insertApp.run(
        'FK202606100003', '周明', '13800003003', '310103197808083456',
        '绿源环保科技', '赵海涛', '安全部', '环保检测',
        date3, '08:30', '12:00', '沪B67890',
        'complete', null, '已回访',
        '园区经理', '张经理', null,
        0, 0, 0, 3, '正常完成', '离园归档',
        null, null, null, null, null, 0,
        '2026-06-10T08:00:00.000Z', '2026-06-10T15:00:00.000Z'
      );

      insertApp.run(
        'FK202606120004', '吴芳', '13800004004', '310104199203044567',
        '蓝海数据科技', '孙磊', '信息技术部', '机房巡检',
        date4, '14:00', '18:00', null,
        'incomplete', '缺少访客安全承诺书、身份证复印件、健康申报表', '待分派',
        '企业客服', '李服务', '材料不完整',
        0, 0, 1, 2, '需补充材料后方可审批', '访客预约',
        null, null, null, null, null, 0,
        '2026-06-12T13:45:00.000Z', '2026-06-12T16:20:00.000Z'
      );

      insertApp.run(
        'FK202606150005', '郑伟', '13800005005', '310105198107075678',
        '金鹏建设集团', '黄强', '工程部', '施工现场勘察',
        date5, '07:30', '11:30', '沪C11111',
        'complete', null, '已转办',
        '工程主管', '王工程', '超时未处理',
        1, 3, 0, 2, '分派后超时3天未处理', '门岗核验',
        null, null, null, null, null, 0,
        '2026-06-15T07:00:00.000Z', '2026-06-18T10:00:00.000Z'
      );

      insertApp.run(
        'FK202606180006', '何敏', '13800006006', '310106199506066789',
        '星火传媒有限公司', '周婷', '市场部', '品牌推广合作',
        date6, '09:30', '15:30', null,
        'supplementing', '正在补充入园健康申报表、访客身份证扫描件', '待分派',
        '企业客服', '李服务', '退回补正',
        0, 0, 2, 3, '第2次退回补正，部分材料已补充', '访客预约',
        null, null, null, null, null, 0,
        '2026-06-18T09:00:00.000Z', '2026-06-18T16:00:00.000Z'
      );

      insertApp.run(
        'FK202606200007', '林杰', '13800007007', '310107198312127890',
        '天宇能源科技', '马飞', '运维部', '配电房年检',
        date7, '08:00', '17:00', '沪D22222',
        'complete', null, '待分派',
        '企业客服', '李服务', '状态冲突：同时被两个角色处理，门岗核验数据同步延迟',
        0, 0, 0, 1, '系统检测到状态冲突需人工复核介入', '访客预约',
        null, null, null, null, null, 0,
        '2026-06-20T07:30:00.000Z', '2026-06-20T07:30:00.000Z'
      );

      insertApp.run(
        'FK202606220008', '谢红', '13800008008', '310108199104048901',
        '恒达制药股份', '杨洁', '质量部', 'GMP审计检查',
        date8, '09:00', '16:00', null,
        'complete', null, '已回访',
        '园区经理', '张经理', null,
        0, 0, 0, 3, '审计检查完成，已归档', '离园归档',
        null, null, null, null, null, 0,
        '2026-06-22T08:30:00.000Z', '2026-06-22T16:30:00.000Z'
      );

      insertApp.run(
        'FK202606250009', '冯刚', '13800009009', '310109197609099012',
        '顺丰供应链管理', '吴斌', '采购部', '仓储设备验收',
        date9, '10:00', '14:00', '沪E33333',
        'complete', null, '已转办',
        '工程主管', '王工程', null,
        0, 0, 0, 2, null, '门岗核验',
        null, null, null, null, null, 0,
        '2026-06-25T09:30:00.000Z', '2026-06-25T11:00:00.000Z'
      );

      insertApp.run(
        'FK202606280010', '陆婷', '13800010010', '310110199810100123',
        '新创芯集成电路', '钱伟', '研发中心', '实验室参观交流',
        date10, '13:00', '17:00', null,
        'complete', null, '待分派',
        '企业客服', '李服务', null,
        0, 0, 0, 1, null, '访客预约',
        null, null, null, null, null, 0,
        '2026-06-28T12:30:00.000Z', '2026-06-28T12:30:00.000Z'
      );

      const apps = this._db.prepare('SELECT id, application_no, status FROM visitor_applications').all() as any[];

      insertLog.run(apps[0].id, apps[0].application_no, '李服务', '企业客服', '创建申请', null, '待分派', null, '企业客服', null, null, '新建访客申请', 1, '2026-06-01T08:30:00.000Z');

      insertLog.run(apps[1].id, apps[1].application_no, '李服务', '企业客服', '创建申请', null, '待分派', null, '企业客服', null, null, '新建访客申请', 1, '2026-06-05T09:15:00.000Z');
      insertLog.run(apps[1].id, apps[1].application_no, '李服务', '企业客服', '转办申请', '待分派', '已转办', '企业客服', '工程主管', null, null, '转交工程主管处理', 2, '2026-06-05T14:00:00.000Z');

      insertLog.run(apps[2].id, apps[2].application_no, '李服务', '企业客服', '创建申请', null, '待分派', null, '企业客服', null, null, '新建访客申请', 1, '2026-06-10T08:00:00.000Z');
      insertLog.run(apps[2].id, apps[2].application_no, '李服务', '企业客服', '转办申请', '待分派', '已转办', '企业客服', '工程主管', null, null, '转交工程主管处理', 2, '2026-06-10T09:00:00.000Z');
      insertLog.run(apps[2].id, apps[2].application_no, '王工程', '工程主管', '回访确认', '已转办', '已回访', '工程主管', '园区经理', null, null, '工程确认完成，转园区经理回访', 3, '2026-06-10T15:00:00.000Z');

      insertLog.run(apps[3].id, apps[3].application_no, '李服务', '企业客服', '创建申请', null, '待分派', null, '企业客服', '材料不完整', null, '缺少访客安全承诺书及身份证复印件', 1, '2026-06-12T13:45:00.000Z');
      insertLog.run(apps[3].id, apps[3].application_no, '李服务', '企业客服', '退回补正', '待分派', '待分派', '企业客服', '企业客服', '材料不完整', null, '退回补正：访客需补齐3项材料', 2, '2026-06-12T16:20:00.000Z');
      insertMatSupp.run(apps[3].id, apps[3].application_no, '访客安全承诺书', 'pending', null, null, null, '待访客补齐签字扫描件', '2026-06-12T16:20:00.000Z');
      insertMatSupp.run(apps[3].id, apps[3].application_no, '身份证复印件', 'pending', null, null, null, '待访客提交彩色复印件', '2026-06-12T16:20:00.000Z');
      insertMatSupp.run(apps[3].id, apps[3].application_no, '入园健康申报表', 'pending', null, null, null, '待访客当日体温填报', '2026-06-12T16:20:00.000Z');

      insertLog.run(apps[4].id, apps[4].application_no, '李服务', '企业客服', '创建申请', null, '待分派', null, '企业客服', null, null, '新建访客申请', 1, '2026-06-15T07:00:00.000Z');
      insertLog.run(apps[4].id, apps[4].application_no, '李服务', '企业客服', '转办申请', '待分派', '已转办', '企业客服', '工程主管', '超时未处理', null, '转交工程主管，超时3天未处理', 2, '2026-06-18T10:00:00.000Z');

      insertLog.run(apps[5].id, apps[5].application_no, '李服务', '企业客服', '创建申请', null, '待分派', null, '企业客服', null, null, '新建访客申请', 1, '2026-06-18T09:00:00.000Z');
      insertLog.run(apps[5].id, apps[5].application_no, '李服务', '企业客服', '退回补正', '待分派', '待分派', '企业客服', '企业客服', '退回补正', null, '材料不完整，退回补充', 2, '2026-06-18T11:00:00.000Z');
      insertLog.run(apps[5].id, apps[5].application_no, '李服务', '企业客服', '退回补正', '待分派', '待分派', '企业客服', '企业客服', '退回补正', null, '健康申报表仍不完整', 3, '2026-06-18T16:00:00.000Z');
      insertMatSupp.run(apps[5].id, apps[5].application_no, '入园健康申报表', 'supplemented', '2026-06-18T14:30:00.000Z', '何敏', '访客', '第一次补正已提交', '2026-06-18T14:30:00.000Z');
      insertMatSupp.run(apps[5].id, apps[5].application_no, '访客身份证扫描件', 'pending', null, null, null, '待提交彩色扫描件', '2026-06-18T16:00:00.000Z');

      insertLog.run(apps[6].id, apps[6].application_no, '李服务', '企业客服', '创建申请', null, '待分派', null, '企业客服', '状态冲突', null, '检测到状态冲突，需人工介入处理', 1, '2026-06-20T07:30:00.000Z');

      insertLog.run(apps[7].id, apps[7].application_no, '李服务', '企业客服', '创建申请', null, '待分派', null, '企业客服', null, null, '新建访客申请', 1, '2026-06-22T08:30:00.000Z');
      insertLog.run(apps[7].id, apps[7].application_no, '李服务', '企业客服', '转办申请', '待分派', '已转办', '企业客服', '工程主管', null, null, '转交工程主管处理', 2, '2026-06-22T09:30:00.000Z');
      insertLog.run(apps[7].id, apps[7].application_no, '王工程', '工程主管', '回访确认', '已转办', '已回访', '工程主管', '园区经理', null, null, '审计完成，转园区经理回访归档', 3, '2026-06-22T16:30:00.000Z');

      insertLog.run(apps[8].id, apps[8].application_no, '李服务', '企业客服', '创建申请', null, '待分派', null, '企业客服', null, null, '新建访客申请', 1, '2026-06-25T09:30:00.000Z');
      insertLog.run(apps[8].id, apps[8].application_no, '李服务', '企业客服', '转办申请', '待分派', '已转办', '企业客服', '工程主管', null, null, '转交工程主管处理', 2, '2026-06-25T11:00:00.000Z');

      insertLog.run(apps[9].id, apps[9].application_no, '李服务', '企业客服', '创建申请', null, '待分派', null, '企业客服', null, null, '新建访客申请', 1, '2026-06-28T12:30:00.000Z');
    });

    transaction();
  }
}

export default DatabaseService;
