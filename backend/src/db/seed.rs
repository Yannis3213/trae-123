use crate::db::repository::Repository;
use crate::models::audit::AuditLog;
use crate::models::attachment::Attachment;
use crate::models::document::DocumentInspection;
use crate::models::ledger::OfflineLedger;
use crate::models::user::User;
use anyhow::Result;

pub async fn seed_demo_data(repo: &Repository) -> Result<()> {
    let users = repo.list_users().await?;
    if !users.is_empty() {
        return Ok(());
    }

    let pwd = "123456";
    let hash_manager = Repository::hash_password(pwd).await?;
    let hash_ops = Repository::hash_password(pwd).await?;
    let hash_branch = Repository::hash_password(pwd).await?;

    let u1 = User::new(
        "kehujingli".to_string(),
        hash_manager,
        "李明".to_string(),
        "客户经理".to_string(),
        Some("朝阳支行".to_string()),
    );
    let u2 = User::new(
        "yunyingzhuguan".to_string(),
        hash_ops,
        "王芳".to_string(),
        "运营主管".to_string(),
        Some("总行运营部".to_string()),
    );
    let u3 = User::new(
        "zhihanghangzhang".to_string(),
        hash_branch,
        "张伟".to_string(),
        "支行行长".to_string(),
        Some("朝阳支行".to_string()),
    );

    repo.create_user(&u1).await?;
    repo.create_user(&u2).await?;
    repo.create_user(&u3).await?;

    let now = chrono::Utc::now().naive_utc();

    let mut d1 = DocumentInspection::new(
        "NJ20240101000001".to_string(),
        "北京星辰科技有限公司".to_string(),
        "KH001".to_string(),
        "营业执照".to_string(),
        2024,
        u1.id.clone(),
        Some(now + chrono::Duration::days(30)),
        Some("正常流转演示单据".to_string()),
    );
    d1.status = "待确认".to_string();
    d1.current_handler = Some(u2.id.clone());
    d1.handler_role = "运营主管".to_string();
    d1.exception_reason = None;
    d1.next_action = Some("资料齐全，推进至复核".to_string());
    repo.create_document(&d1).await?;

    let att1 = Attachment::new(
        d1.id.clone(),
        "营业执照扫描件_2024.pdf".to_string(),
        Some("pdf".to_string()),
        Some("对公资料".to_string()),
        u1.id.clone(),
    );
    repo.create_attachment(&att1).await?;

    let log1 = AuditLog::new(
        Some(d1.id.clone()),
        u1.id.clone(),
        "建单".to_string(),
        None,
        Some("待确认".to_string()),
        Some("客户经理创建正常流转单据".to_string()),
        None,
    );
    repo.create_audit_log(&log1).await?;

    let mut d2 = DocumentInspection::new(
        "NJ20240102000002".to_string(),
        "上海云端网络科技有限公司".to_string(),
        "KH002".to_string(),
        "组织机构代码证".to_string(),
        2024,
        u1.id.clone(),
        Some(now + chrono::Duration::days(15)),
        Some("缺材料演示单据".to_string()),
    );
    d2.status = "异常".to_string();
    d2.current_handler = Some(u1.id.clone());
    d2.handler_role = "客户经理".to_string();
    d2.exception_reason = Some("缺少法人身份证正反面、公章印模".to_string());
    d2.next_action = Some("退回客户经理补录材料".to_string());
    d2.missing_docs = Some("法人身份证正反面,公章印模,开户许可证".to_string());
    repo.create_document(&d2).await?;

    let log2 = AuditLog::new(
        Some(d2.id.clone()),
        u2.id.clone(),
        "标记异常".to_string(),
        Some("待确认".to_string()),
        Some("异常".to_string()),
        Some("运营主管检查发现缺材料".to_string()),
        Some("缺少法人身份证正反面、公章印模".to_string()),
    );
    repo.create_audit_log(&log2).await?;

    let mut d3 = DocumentInspection::new(
        "NJ20231215000003".to_string(),
        "广州恒源贸易有限公司".to_string(),
        "KH003".to_string(),
        "税务登记证".to_string(),
        2023,
        u1.id.clone(),
        Some(now - chrono::Duration::days(60)),
        Some("超时逾期演示单据".to_string()),
    );
    d3.status = "待确认".to_string();
    d3.current_handler = Some(u2.id.clone());
    d3.handler_role = "运营主管".to_string();
    d3.overdue_flag = 1;
    d3.exception_reason = Some("年检已逾期 60 天，请客户尽快办理".to_string());
    d3.next_action = Some("下发年检提醒并持续跟进".to_string());
    repo.create_document(&d3).await?;

    let att3 = Attachment::new(
        d3.id.clone(),
        "年检逾期提醒通知书.pdf".to_string(),
        Some("pdf".to_string()),
        Some("年检提醒".to_string()),
        u2.id.clone(),
    );
    repo.create_attachment(&att3).await?;

    let log3 = AuditLog::new(
        Some(d3.id.clone()),
        u2.id.clone(),
        "推进".to_string(),
        None,
        Some("待确认".to_string()),
        Some("检测到年检逾期，仍留在待处理列表".to_string()),
        Some("年检已逾期 60 天".to_string()),
    );
    repo.create_audit_log(&log3).await?;

    let mut d4 = DocumentInspection::new(
        "NJ20240105000004".to_string(),
        "深圳启航实业有限公司".to_string(),
        "KH004".to_string(),
        "开户许可证".to_string(),
        2024,
        u1.id.clone(),
        Some(now + chrono::Duration::days(7)),
        Some("退回补正/状态冲突演示单据".to_string()),
    );
    d4.status = "待补录".to_string();
    d4.current_handler = Some(u1.id.clone());
    d4.handler_role = "客户经理".to_string();
    d4.exception_reason = Some("支行行长退回，线上线下信息不一致需补正".to_string());
    d4.next_action = Some("客户经理与客户核对信息后重新提交".to_string());
    d4.missing_docs = Some("最新章程,股权变更说明".to_string());
    d4.version = 3;
    repo.create_document(&d4).await?;

    let att4 = Attachment::new(
        d4.id.clone(),
        "退回补正意见书.pdf".to_string(),
        Some("pdf".to_string()),
        Some("补正归档".to_string()),
        u3.id.clone(),
    );
    repo.create_attachment(&att4).await?;

    let att4b = Attachment::new(
        d4.id.clone(),
        "旧版章程.pdf".to_string(),
        Some("pdf".to_string()),
        Some("对公资料".to_string()),
        u1.id.clone(),
    );
    repo.create_attachment(&att4b).await?;

    let log4 = AuditLog::new(
        Some(d4.id.clone()),
        u1.id.clone(),
        "建单".to_string(),
        None,
        Some("待确认".to_string()),
        Some("创建单据".to_string()),
        None,
    );
    repo.create_audit_log(&log4).await?;

    let log4b = AuditLog::new(
        Some(d4.id.clone()),
        u2.id.clone(),
        "推进".to_string(),
        Some("待确认".to_string()),
        Some("待复核".to_string()),
        Some("运营主管推进至复核".to_string()),
        None,
    );
    repo.create_audit_log(&log4b).await?;

    let log4c = AuditLog::new(
        Some(d4.id.clone()),
        u3.id.clone(),
        "退回".to_string(),
        Some("待复核".to_string()),
        Some("待补录".to_string()),
        Some("支行行长发现线上线下信息冲突，退回补正".to_string()),
        Some("线上线下信息不一致".to_string()),
    );
    repo.create_audit_log(&log4c).await?;

    let ledger = OfflineLedger::new(
        Some(d4.id.clone()),
        "BATCH20240105001".to_string(),
        "线下柜面导入".to_string(),
        "深圳启航实业-开户年检资料台账".to_string(),
        Some("差异：章程版本号线上为 v2，线下为 v3；股权结构不一致".to_string()),
        u2.id.clone(),
    );
    repo.create_ledger(&ledger).await?;

    Ok(())
}
