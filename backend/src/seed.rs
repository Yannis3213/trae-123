use sqlx::SqlitePool;

use crate::{errors::AppResult, services::auth};

pub async fn run_seed(pool: &SqlitePool) -> AppResult<()> {
    let user_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users")
        .fetch_one(pool)
        .await
        .unwrap_or(0);
    if user_count > 0 {
        return Ok(());
    }

    let pwd = auth::hash_password("123456")?;

    sqlx::query(
        "INSERT INTO users (username, password_hash, real_name, role, department) VALUES (?, ?, ?, ?, ?)",
    )
    .bind("hr_spec01")
    .bind(&pwd)
    .bind("张敏")
    .bind("hr_specialist")
    .bind("人事共享中心")
    .execute(pool).await?;

    sqlx::query(
        "INSERT INTO users (username, password_hash, real_name, role, department) VALUES (?, ?, ?, ?, ?)",
    )
    .bind("salary_sup01")
    .bind(&pwd)
    .bind("李志强")
    .bind("salary_supervisor")
    .bind("薪酬管理部")
    .execute(pool).await?;

    sqlx::query(
        "INSERT INTO users (username, password_hash, real_name, role, department) VALUES (?, ?, ?, ?, ?)",
    )
    .bind("hrbp_lead01")
    .bind(&pwd)
    .bind("王芳")
    .bind("hrbp_lead")
    .bind("HRBP部")
    .execute(pool).await?;

    sqlx::query(
        "INSERT INTO users (username, password_hash, real_name, role, department) VALUES (?, ?, ?, ?, ?)",
    )
    .bind("hr_submitter")
    .bind(&pwd)
    .bind("刘晓明")
    .bind("demo_admin")
    .bind("人事提交岗")
    .execute(pool).await?;

    sqlx::query(
        "INSERT INTO users (username, password_hash, real_name, role, department) VALUES (?, ?, ?, ?, ?)",
    )
    .bind("hr_salary")
    .bind(&pwd)
    .bind("赵雪")
    .bind("demo_admin")
    .bind("薪酬处理岗")
    .execute(pool).await?;

    sqlx::query(
        "INSERT INTO users (username, password_hash, real_name, role, department) VALUES (?, ?, ?, ?, ?)",
    )
    .bind("hr_final")
    .bind(&pwd)
    .bind("孙磊")
    .bind("demo_admin")
    .bind("最终复核岗")
    .execute(pool).await?;

    let hr_spec_id: i64 = sqlx::query_scalar("SELECT id FROM users WHERE username = 'hr_spec01'")
        .fetch_one(pool).await?;
    let salary_sup_id: i64 =
        sqlx::query_scalar("SELECT id FROM users WHERE username = 'salary_sup01'")
            .fetch_one(pool).await?;
    let hrbp_lead_id: i64 =
        sqlx::query_scalar("SELECT id FROM users WHERE username = 'hrbp_lead01'")
            .fetch_one(pool).await?;

    let hr_spec_name = "张敏";
    let salary_sup_name = "李志强";
    let hrbp_lead_name = "王芳";

    insert_form(
        pool,
        "LZ-2026-001",
        "陈伟",
        "EMP001",
        "技术部",
        "高级工程师",
        "2026-06-01",
        "2026-06-30",
        "个人发展原因",
        "pending_review",
        Some(hr_spec_name),
        Some(hr_spec_id),
        "registration",
        0,
        0,
        hr_spec_id,
    ).await?;
    let f1_id: i64 = sqlx::query_scalar("SELECT id FROM resign_forms WHERE form_no = 'LZ-2026-001'")
        .fetch_one(pool).await?;
    add_process(pool, f1_id, "create", hr_spec_id, hr_spec_name, "hr_specialist", None, Some("pending_review"), "人事专员张敏补录离职办理单").await?;
    add_process(pool, f1_id, "submit", hr_spec_id, hr_spec_name, "hr_specialist", Some("pending_review"), Some("pending_review"), "提交至薪酬主管处理").await?;
    add_handoff(pool, f1_id, "工作内容交接", "completed", hr_spec_name, "已完成文档交接").await?;
    add_handoff(pool, f1_id, "项目交接", "pending", "", "").await?;
    add_asset(pool, f1_id, "MacBook Pro", "AST001", 1, "pending", "").await?;
    add_asset(pool, f1_id, "工牌", "BADGE001", 1, "pending", "").await?;
    add_attachment(pool, f1_id, "离职申请书.pdf", "application/pdf", 102400, "online", hr_spec_id).await?;
    add_audit_note(pool, "form", f1_id, "补录的离职办理单，资料初步核查齐全", hr_spec_id, hr_spec_name, "hr_specialist").await?;

    insert_form(
        pool,
        "LZ-2026-002",
        "刘丹",
        "EMP002",
        "市场部",
        "市场经理",
        "2026-05-15",
        "2026-06-15",
        "家庭原因",
        "pending_review",
        Some(hr_spec_name),
        Some(hr_spec_id),
        "registration",
        1,
        1,
        hr_spec_id,
    ).await?;
    let f2_id: i64 = sqlx::query_scalar("SELECT id FROM resign_forms WHERE form_no = 'LZ-2026-002'")
        .fetch_one(pool).await?;
    add_process(pool, f2_id, "create", hr_spec_id, hr_spec_name, "hr_specialist", None, Some("pending_review"), "人事专员补录离职办理单").await?;
    add_process(pool, f2_id, "process_fail", salary_sup_id, salary_sup_name, "salary_supervisor", Some("pending_review"), Some("pending_review"), "退回补正：缺少离职面谈记录、考勤结算单").await?;
    add_exception(pool, f2_id, "missing_material", "缺少离职面谈记录和考勤结算单").await?;
    add_exception(pool, f2_id, "overdue", "离职日期已超过5个工作日，办理超时").await?;
    add_handoff(pool, f2_id, "工作内容交接", "completed", hr_spec_name, "").await?;
    add_asset(pool, f2_id, "ThinkPad X1", "AST002", 1, "pending", "").await?;
    add_audit_note(pool, "form", f2_id, "薪酬主管审核发现缺材料，已退回人事专员补正", salary_sup_id, salary_sup_name, "salary_supervisor").await?;

    insert_form(
        pool,
        "LZ-2026-003",
        "王建国",
        "EMP003",
        "财务部",
        "财务总监",
        "2026-04-01",
        "2026-05-31",
        "退休",
        "synced",
        Some(hrbp_lead_name),
        Some(hrbp_lead_id),
        "registration",
        0,
        0,
        hr_spec_id,
    ).await?;
    let f3_id: i64 = sqlx::query_scalar("SELECT id FROM resign_forms WHERE form_no = 'LZ-2026-003'")
        .fetch_one(pool).await?;
    add_process(pool, f3_id, "create", hr_spec_id, hr_spec_name, "hr_specialist", None, Some("pending_review"), "人事专员创建离职办理单").await?;
    add_process(pool, f3_id, "process_pass", salary_sup_id, salary_sup_name, "salary_supervisor", Some("pending_review"), Some("review_passed"), "薪酬主管处理通过：薪资结算无误").await?;
    add_process(pool, f3_id, "review_pass", hrbp_lead_id, hrbp_lead_name, "hrbp_lead", Some("review_passed"), Some("synced"), "HRBP复核通过，已同步至HR系统").await?;
    add_handoff(pool, f3_id, "工作内容交接", "completed", hr_spec_name, "财务账套已交接").await?;
    add_handoff(pool, f3_id, "权限交接", "completed", hr_spec_name, "系统权限已回收").await?;
    add_asset(pool, f3_id, "办公电脑", "AST003", 1, "returned", "").await?;
    add_asset(pool, f3_id, "保险柜钥匙", "AST004", 2, "returned", "").await?;
    add_attachment(pool, f3_id, "退休审批表.pdf", "application/pdf", 204800, "online", hr_spec_id).await?;
    add_attachment(pool, f3_id, "薪资结算单.pdf", "application/pdf", 153600, "online", salary_sup_id).await?;
    add_audit_note(pool, "form", f3_id, "完整流程：创建→薪酬处理→HRBP复核同步，一切正常", hrbp_lead_id, hrbp_lead_name, "hrbp_lead").await?;

    let diff_json = serde_json::json!([
        {"field_name": "离职日期", "import_value": "2026-06-10", "online_value": "2026-06-15"},
        {"field_name": "薪资等级", "import_value": "P7", "online_value": "P6"}
    ]);
    insert_form_with_diff(
        pool,
        "LZ-2026-004",
        "周洋",
        "EMP004",
        "产品部",
        "产品经理",
        "2026-06-15",
        "2026-07-15",
        "职业转型",
        "pending_review",
        Some(hr_spec_name),
        Some(hr_spec_id),
        "registration",
        1,
        0,
        hr_spec_id,
        &diff_json.to_string(),
    ).await?;
    let f4_id: i64 = sqlx::query_scalar("SELECT id FROM resign_forms WHERE form_no = 'LZ-2026-004'")
        .fetch_one(pool).await?;
    add_process(pool, f4_id, "batch_import", hr_spec_id, hr_spec_name, "hr_specialist", None, Some("pending_review"), "批量导入创建（来源：外部Excel）").await?;
    add_exception(pool, f4_id, "status_conflict", "线上记录与导入数据存在字段差异：离职日期、薪资等级").await?;
    add_audit_note(pool, "form", f4_id, "批量导入发现与线上数据存在差异，请人事专员核实", salary_sup_id, salary_sup_name, "salary_supervisor").await?;

    insert_form(
        pool,
        "LZ-2026-005",
        "吴婷",
        "EMP005",
        "人力资源部",
        "HRBP",
        "2026-06-20",
        "2026-07-20",
        "内部调岗",
        "review_passed",
        Some(hrbp_lead_name),
        Some(hrbp_lead_id),
        "handoff",
        0,
        0,
        hr_spec_id,
    ).await?;
    let f5_id: i64 = sqlx::query_scalar("SELECT id FROM resign_forms WHERE form_no = 'LZ-2026-005'")
        .fetch_one(pool).await?;
    add_process(pool, f5_id, "create", hr_spec_id, hr_spec_name, "hr_specialist", None, Some("pending_review"), "人事专员创建离职办理单").await?;
    add_process(pool, f5_id, "process_pass", salary_sup_id, salary_sup_name, "salary_supervisor", Some("pending_review"), Some("review_passed"), "薪酬主管处理通过：薪资及社保已处理").await?;
    add_handoff(pool, f5_id, "工作内容交接", "pending", "", "").await?;
    add_handoff(pool, f5_id, "招聘工作交接", "completed", hr_spec_name, "已交接给招聘组").await?;
    add_asset(pool, f5_id, "办公电脑", "AST005", 1, "pending", "").await?;
    add_audit_note(pool, "form", f5_id, "薪酬已处理完成，待HRBP复核并同步", salary_sup_id, salary_sup_name, "salary_supervisor").await?;

    insert_form(
        pool,
        "LZ-2026-006",
        "郑海",
        "EMP006",
        "运营部",
        "运营总监",
        "2026-05-20",
        "2026-06-20",
        "公司优化",
        "pending_review",
        Some(salary_sup_name),
        Some(salary_sup_id),
        "asset",
        0,
        0,
        hr_spec_id,
    ).await?;
    let f6_id: i64 = sqlx::query_scalar("SELECT id FROM resign_forms WHERE form_no = 'LZ-2026-006'")
        .fetch_one(pool).await?;
    add_process(pool, f6_id, "batch_import", hr_spec_id, hr_spec_name, "hr_specialist", None, Some("pending_review"), "批量导入创建").await?;
    add_handoff(pool, f6_id, "运营活动交接", "pending", "", "").await?;
    add_asset(pool, f6_id, "公司车辆", "AST006", 1, "pending", "").await?;
    add_asset(pool, f6_id, "办公电脑", "AST007", 1, "pending", "").await?;
    add_audit_note(pool, "form", f6_id, "批量导入，资产归还线需重点关注车辆交接", hr_spec_id, hr_spec_name, "hr_specialist").await?;

    let batch1_id = insert_batch(pool, "PC-2026-001", 3, 2, 1, 0, 0, 2, hr_spec_id, hr_spec_name).await?;
    add_batch_item_success(pool, batch1_id, 1, "LZ-2026-004", "新增成功").await?;
    add_batch_item_success(pool, batch1_id, 2, "LZ-2026-006", "新增成功").await?;
    add_batch_item_fail(pool, batch1_id, 3, "LZ-2026-BAD01", "missing_evidence", "缺少必填字段：员工姓名、员工工号").await?;
    add_audit_note(pool, "batch", batch1_id, "批次开始导入：共3条数据", hr_spec_id, hr_spec_name, "hr_specialist").await?;
    add_audit_note(pool, "batch", batch1_id, "处理完成：成功2条，失败1条（缺少必填字段）", hr_spec_id, hr_spec_name, "hr_specialist").await?;

    let batch2_id = insert_batch(pool, "PC-2026-002", 2, 1, 1, 1, 0, 1, hr_spec_id, hr_spec_name).await?;
    add_batch_item_success(pool, batch2_id, 1, "LZ-2026-001", "覆盖更新").await?;
    add_batch_item_fail(pool, batch2_id, 2, "LZ-2026-003", "status_conflict", "单据号 LZ-2026-003 已存在且状态为已同步，不可覆盖").await?;
    add_audit_note(pool, "batch", batch2_id, "批次开始导入：共2条数据", hr_spec_id, hr_spec_name, "hr_specialist").await?;
    add_audit_note(pool, "batch", batch2_id, "处理完成：成功1条（覆盖），失败1条（状态冲突）", salary_sup_id, salary_sup_name, "salary_supervisor").await?;

    let batch3_id = insert_batch(pool, "PC-2026-003", 4, 0, 4, 1, 0, 0, hr_spec_id, hr_spec_name).await?;
    add_batch_item_fail(pool, batch3_id, 1, "", "missing_evidence", "缺少必填字段：员工姓名、员工工号、离职日期").await?;
    add_batch_item_fail(pool, batch3_id, 2, "LZ-2026-UNAUTH", "missing_evidence", "受限人员数据需HRBP负责人处理").await?;
    add_batch_item_fail(pool, batch3_id, 3, "LZ-2026-OLD", "old_version", "数据版本过旧，请使用最新模板 (_version < 2)").await?;
    add_batch_item_fail(pool, batch3_id, 4, "LZ-2026-001", "status_conflict", "单据号 LZ-2026-001 已存在").await?;
    add_audit_note(pool, "batch", batch3_id, "批次开始导入：共4条数据，为完整失败演示样例", hr_spec_id, hr_spec_name, "hr_specialist").await?;
    add_audit_note(pool, "batch", batch3_id, "行1失败：缺证据 - 员工姓名、员工工号、离职日期未填写", hr_spec_id, hr_spec_name, "hr_specialist").await?;
    add_audit_note(pool, "batch", batch3_id, "行2失败：越权 - 受限人员需要HRBP负责人处理", salary_sup_id, salary_sup_name, "salary_supervisor").await?;
    add_audit_note(pool, "batch", batch3_id, "行3失败：旧版本 - 模板_version字段为1，要求>=2", salary_sup_id, salary_sup_name, "salary_supervisor").await?;
    add_audit_note(pool, "batch", batch3_id, "行4失败：状态冲突 - LZ-2026-001已存在且非待审核状态", hrbp_lead_id, hrbp_lead_name, "hrbp_lead").await?;
    add_audit_note(pool, "batch", batch3_id, "批次处理完成，4条全部失败，已通知人事专员", hrbp_lead_id, hrbp_lead_name, "hrbp_lead").await?;

    let batch4_id = insert_batch(pool, "PC-2026-004", 1, 0, 1, 0, 0, 0, hr_spec_id, hr_spec_name).await?;
    add_batch_item_fail_with_raw(pool, batch4_id, 1, "LZ-2026-RETRY-OK", "missing_evidence", "原导入时缺失员工姓名和工号，补齐后可重试成功", &serde_json::json!({
        "form_no": "LZ-2026-RETRY-OK",
        "employee_name": "王可重试",
        "employee_id": "EMP2026100",
        "department": "业务部",
        "position": "客户经理",
        "resign_date": "2026-07-01",
        "last_working_date": "2026-06-30",
        "reason": "职业发展调整",
        "business_line": "registration",
        "_version": 2,
        "_mode": "auto"
    })).await?;
    add_audit_note(pool, "batch", batch4_id, "【可重试成功】批次演示：1条数据，原始数据齐全但因历史导入校验标记为缺证据，点击重试后将成功创建单据", hr_spec_id, hr_spec_name, "hr_specialist").await?;
    add_audit_note(pool, "batch", batch4_id, "预期结果：重试后状态→成功，处理结果→新增成功，可通过查看单据跳转到 LZ-2026-RETRY-OK", salary_sup_id, salary_sup_name, "salary_supervisor").await?;

    let batch5_id = insert_batch(pool, "PC-2026-005", 1, 0, 1, 0, 0, 0, hr_spec_id, hr_spec_name).await?;
    add_batch_item_fail_with_raw(pool, batch5_id, 1, "LZ-2026-RETRY-FAIL", "old_version", "模板版本过低 _version=1，任何重试都会保持失败", &serde_json::json!({
        "form_no": "LZ-2026-RETRY-FAIL",
        "employee_name": "李仍然",
        "employee_id": "EMP2026101",
        "department": "财务部",
        "position": "会计",
        "resign_date": "2026-07-05",
        "last_working_date": "2026-07-04",
        "reason": "家庭原因",
        "business_line": "registration",
        "_version": 1,
        "_mode": "auto"
    })).await?;
    add_audit_note(pool, "batch", batch5_id, "【仍失败】批次演示：_version=1 < 2，无论重试多少次都会保持失败状态", hr_spec_id, hr_spec_name, "hr_specialist").await?;
    add_audit_note(pool, "batch", batch5_id, "处理建议：人事专员更换最新模板后重新批量导入", hrbp_lead_id, hrbp_lead_name, "hrbp_lead").await?;

    let batch6_id = insert_batch(pool, "PC-2026-006", 1, 0, 1, 1, 0, 0, hr_spec_id, hr_spec_name).await?;
    add_batch_item_fail_with_raw(pool, batch6_id, 1, "LZ-2026-003", "status_conflict", "单据号 LZ-2026-003 已同步，状态冲突，导入和重试都会失败", &serde_json::json!({
        "form_no": "LZ-2026-003",
        "employee_name": "孙冲突",
        "employee_id": "EMP2026102",
        "department": "市场部",
        "position": "市场经理",
        "resign_date": "2026-07-10",
        "last_working_date": "2026-07-09",
        "reason": "跳槽",
        "business_line": "registration",
        "_version": 2,
        "_mode": "auto"
    })).await?;
    add_audit_note(pool, "batch", batch6_id, "【冲突】批次演示：LZ-2026-003 已存在且状态为已同步，与线上记录冲突", hr_spec_id, hr_spec_name, "hr_specialist").await?;
    add_audit_note(pool, "batch", batch6_id, "处理建议：更换单据号后重新导入，或联系薪酬主管确认线上记录", salary_sup_id, salary_sup_name, "salary_supervisor").await?;

    let batch7_id = insert_batch(pool, "PC-2026-007", 2, 0, 2, 0, 0, 0, hr_spec_id, hr_spec_name).await?;
    add_batch_item_fail_with_raw(pool, batch7_id, 1, "", "missing_evidence", "缺失员工姓名和员工工号，需要通过补正入口提交后重试", &serde_json::json!({
        "form_no": serde_json::Value::Null,
        "employee_name": "",
        "employee_id": "",
        "department": "运营部",
        "position": "运营专员",
        "resign_date": "2026-07-15",
        "last_working_date": "2026-07-14",
        "reason": "创业",
        "business_line": "registration",
        "_version": 2,
        "_mode": "auto"
    })).await?;
    add_batch_item_fail_with_raw(pool, batch7_id, 2, "LZ-2026-SUPP-02", "missing_evidence", "缺失员工工号，需要补正后重试", &serde_json::json!({
        "form_no": "LZ-2026-SUPP-02",
        "employee_name": "钱补正",
        "employee_id": "",
        "department": "产品部",
        "position": "产品经理",
        "resign_date": "2026-07-20",
        "last_working_date": "2026-07-19",
        "reason": "个人发展",
        "business_line": "registration",
        "_version": 2,
        "_mode": "auto"
    })).await?;
    add_audit_note(pool, "batch", batch7_id, "【需补正】批次演示：共2条缺证据数据，需通过『补正』按钮提交员工姓名/工号后重试成功", hr_spec_id, hr_spec_name, "hr_specialist").await?;
    add_audit_note(pool, "batch", batch7_id, "操作路径：行1/行2点击『补正』→ 填写员工姓名和工号 → 提交补正并重试", salary_sup_id, salary_sup_name, "salary_supervisor").await?;
    add_audit_note(pool, "batch", batch7_id, "预期：补正提交后自动重试成功，自动新增 LZ-2026-SUPP-02 和行1生成的新单据号", hrbp_lead_id, hrbp_lead_name, "hrbp_lead").await?;

    Ok(())
}

async fn insert_form(
    pool: &SqlitePool,
    form_no: &str,
    employee_name: &str,
    employee_id: &str,
    department: &str,
    position: &str,
    resign_date: &str,
    last_working_date: &str,
    reason: &str,
    status: &str,
    current_handler: Option<&str>,
    current_handler_id: Option<i64>,
    business_line: &str,
    has_exception: i64,
    has_overdue: i64,
    created_by: i64,
) -> AppResult<()> {
    sqlx::query(
        r#"INSERT INTO resign_forms
           (form_no, employee_name, employee_id, department, position, resign_date, last_working_date, reason,
            status, current_handler, current_handler_id, business_line, has_exception, has_overdue, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"#,
    )
    .bind(form_no)
    .bind(employee_name)
    .bind(employee_id)
    .bind(department)
    .bind(position)
    .bind(resign_date)
    .bind(last_working_date)
    .bind(reason)
    .bind(status)
    .bind(current_handler)
    .bind(current_handler_id)
    .bind(business_line)
    .bind(has_exception)
    .bind(has_overdue)
    .bind(created_by)
    .execute(pool)
    .await?;
    Ok(())
}

async fn insert_form_with_diff(
    pool: &SqlitePool,
    form_no: &str,
    employee_name: &str,
    employee_id: &str,
    department: &str,
    position: &str,
    resign_date: &str,
    last_working_date: &str,
    reason: &str,
    status: &str,
    current_handler: Option<&str>,
    current_handler_id: Option<i64>,
    business_line: &str,
    has_exception: i64,
    has_overdue: i64,
    created_by: i64,
    diff_fields: &str,
) -> AppResult<()> {
    sqlx::query(
        r#"INSERT INTO resign_forms
           (form_no, employee_name, employee_id, department, position, resign_date, last_working_date, reason,
            status, current_handler, current_handler_id, business_line, has_exception, has_overdue, created_by, diff_fields)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"#,
    )
    .bind(form_no)
    .bind(employee_name)
    .bind(employee_id)
    .bind(department)
    .bind(position)
    .bind(resign_date)
    .bind(last_working_date)
    .bind(reason)
    .bind(status)
    .bind(current_handler)
    .bind(current_handler_id)
    .bind(business_line)
    .bind(has_exception)
    .bind(has_overdue)
    .bind(created_by)
    .bind(diff_fields)
    .execute(pool)
    .await?;
    Ok(())
}

async fn add_process(
    pool: &SqlitePool,
    form_id: i64,
    action: &str,
    operator_id: i64,
    operator_name: &str,
    operator_role: &str,
    from_status: Option<&str>,
    to_status: Option<&str>,
    remark: &str,
) -> AppResult<()> {
    sqlx::query(
        "INSERT INTO process_records (form_id, action, operator_id, operator_name, operator_role, from_status, to_status, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(form_id)
    .bind(action)
    .bind(operator_id)
    .bind(operator_name)
    .bind(operator_role)
    .bind(from_status)
    .bind(to_status)
    .bind(remark)
    .execute(pool).await?;
    Ok(())
}

async fn add_attachment(
    pool: &SqlitePool,
    form_id: i64,
    file_name: &str,
    file_type: &str,
    file_size: i64,
    source: &str,
    uploaded_by: i64,
) -> AppResult<()> {
    sqlx::query(
        "INSERT INTO attachments (form_id, file_name, file_type, file_size, source, uploaded_by) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(form_id)
    .bind(file_name)
    .bind(file_type)
    .bind(file_size)
    .bind(source)
    .bind(uploaded_by)
    .execute(pool).await?;
    Ok(())
}

async fn add_audit_note(
    pool: &SqlitePool,
    target_type: &str,
    target_id: i64,
    note: &str,
    created_by: i64,
    created_by_name: &str,
    created_by_role: &str,
) -> AppResult<()> {
    sqlx::query(
        "INSERT INTO audit_notes (target_type, target_id, note, created_by, created_by_name, created_by_role) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(target_type)
    .bind(target_id)
    .bind(note)
    .bind(created_by)
    .bind(created_by_name)
    .bind(created_by_role)
    .execute(pool).await?;
    Ok(())
}

async fn add_exception(
    pool: &SqlitePool,
    form_id: i64,
    exception_type: &str,
    reason: &str,
) -> AppResult<()> {
    sqlx::query(
        "INSERT INTO exception_reasons (form_id, exception_type, reason) VALUES (?, ?, ?)",
    )
    .bind(form_id)
    .bind(exception_type)
    .bind(reason)
    .execute(pool).await?;
    Ok(())
}

async fn add_handoff(
    pool: &SqlitePool,
    form_id: i64,
    item_name: &str,
    status: &str,
    handler: &str,
    remark: &str,
) -> AppResult<()> {
    sqlx::query(
        "INSERT INTO handoff_items (form_id, item_name, status, handler, remark) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(form_id)
    .bind(item_name)
    .bind(status)
    .bind(handler)
    .bind(remark)
    .execute(pool).await?;
    Ok(())
}

async fn add_asset(
    pool: &SqlitePool,
    form_id: i64,
    asset_name: &str,
    asset_code: &str,
    quantity: i64,
    status: &str,
    remark: &str,
) -> AppResult<()> {
    sqlx::query(
        "INSERT INTO asset_items (form_id, asset_name, asset_code, quantity, status, remark) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(form_id)
    .bind(asset_name)
    .bind(asset_code)
    .bind(quantity)
    .bind(status)
    .bind(remark)
    .execute(pool).await?;
    Ok(())
}

async fn insert_batch(
    pool: &SqlitePool,
    batch_no: &str,
    total: i64,
    success: i64,
    fail: i64,
    conflict: i64,
    overwrite: i64,
    new_count: i64,
    created_by: i64,
    created_by_name: &str,
) -> AppResult<i64> {
    let result = sqlx::query(
        "INSERT INTO batch_records (batch_no, total_count, success_count, fail_count, conflict_count, overwrite_count, new_count, created_by, created_by_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(batch_no)
    .bind(total)
    .bind(success)
    .bind(fail)
    .bind(conflict)
    .bind(overwrite)
    .bind(new_count)
    .bind(created_by)
    .bind(created_by_name)
    .execute(pool).await?;
    Ok(result.last_insert_rowid())
}

async fn add_batch_item_success(
    pool: &SqlitePool,
    batch_id: i64,
    row_index: i64,
    form_no: &str,
    result_text: &str,
) -> AppResult<()> {
    sqlx::query(
        "INSERT INTO batch_items (batch_id, row_index, form_no, status, result) VALUES (?, ?, ?, 'success', ?)",
    )
    .bind(batch_id)
    .bind(row_index)
    .bind(form_no)
    .bind(result_text)
    .execute(pool).await?;
    Ok(())
}

async fn add_batch_item_fail(
    pool: &SqlitePool,
    batch_id: i64,
    row_index: i64,
    form_no: &str,
    error_type: &str,
    error_message: &str,
) -> AppResult<()> {
    let raw = serde_json::json!({
        "form_no": if form_no.is_empty() { serde_json::Value::Null } else { serde_json::Value::String(form_no.to_string()) },
        "employee_name": if error_type == "missing_evidence" { "" } else { "张三" },
        "employee_id": if error_type == "missing_evidence" { "" } else { "EMP001" },
        "department": "研发部",
        "position": "工程师",
        "resign_date": "2026-06-30",
        "last_working_date": "2026-06-28",
        "reason": "个人原因",
        "business_line": "registration",
        "_version": if error_type == "old_version" { 1 } else { 2 },
        "_mode": if error_type == "status_conflict" { "conflict" } else { "auto" }
    }).to_string();
    sqlx::query(
        "INSERT INTO batch_items (batch_id, row_index, form_no, status, result, error_type, error_message, retry_count, raw_data) VALUES (?, ?, ?, 'fail', '导入失败', ?, ?, 0, ?)",
    )
    .bind(batch_id)
    .bind(row_index)
    .bind(form_no)
    .bind(error_type)
    .bind(error_message)
    .bind(&raw)
    .execute(pool).await?;
    Ok(())
}

async fn add_batch_item_fail_with_raw(
    pool: &SqlitePool,
    batch_id: i64,
    row_index: i64,
    form_no: &str,
    error_type: &str,
    error_message: &str,
    raw_data: &serde_json::Value,
) -> AppResult<()> {
    let raw = raw_data.to_string();
    sqlx::query(
        "INSERT INTO batch_items (batch_id, row_index, form_no, status, result, error_type, error_message, retry_count, raw_data) VALUES (?, ?, ?, 'fail', '导入失败', ?, ?, 0, ?)",
    )
    .bind(batch_id)
    .bind(row_index)
    .bind(form_no)
    .bind(error_type)
    .bind(error_message)
    .bind(&raw)
    .execute(pool).await?;
    Ok(())
}
