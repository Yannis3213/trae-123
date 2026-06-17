use serde::{Deserialize, Serialize};
use chrono::NaiveDateTime;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Role {
    Clerk,
    FireOfficer,
    StationChief,
}

impl Role {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "消防文员" => Some(Role::Clerk),
            "防火监督员" => Some(Role::FireOfficer),
            "站点负责人" => Some(Role::StationChief),
            _ => None,
        }
    }

    pub fn to_str(&self) -> &'static str {
        match self {
            Role::Clerk => "消防文员",
            Role::FireOfficer => "防火监督员",
            Role::StationChief => "站点负责人",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum BusinessType {
    Appointment,
    Plan,
    Record,
}

impl BusinessType {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "appointment" => Some(BusinessType::Appointment),
            "plan" => Some(BusinessType::Plan),
            "record" => Some(BusinessType::Record),
            _ => None,
        }
    }

    pub fn to_str(&self) -> &'static str {
        match self {
            BusinessType::Appointment => "appointment",
            BusinessType::Plan => "plan",
            BusinessType::Record => "record",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Status {
    Pending,
    Approved,
    Synced,
    Rejected,
    Archived,
}

impl Status {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "待审核" => Some(Status::Pending),
            "审核通过" => Some(Status::Approved),
            "已同步" => Some(Status::Synced),
            "已拒绝" => Some(Status::Rejected),
            "已归档" => Some(Status::Archived),
            _ => None,
        }
    }

    pub fn to_str(&self) -> &'static str {
        match self {
            Status::Pending => "待审核",
            Status::Approved => "审核通过",
            Status::Synced => "已同步",
            Status::Rejected => "已拒绝",
            Status::Archived => "已归档",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum AnomalyCauseType {
    MissingEvidence,
    Unauthorized,
    OldVersion,
    StatusConflict,
}

impl AnomalyCauseType {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "缺证据" => Some(AnomalyCauseType::MissingEvidence),
            "越权" => Some(AnomalyCauseType::Unauthorized),
            "旧版本" => Some(AnomalyCauseType::OldVersion),
            "状态冲突" => Some(AnomalyCauseType::StatusConflict),
            _ => None,
        }
    }

    pub fn to_str(&self) -> &'static str {
        match self {
            AnomalyCauseType::MissingEvidence => "缺证据",
            AnomalyCauseType::Unauthorized => "越权",
            AnomalyCauseType::OldVersion => "旧版本",
            AnomalyCauseType::StatusConflict => "状态冲突",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: String,
    pub username: String,
    #[serde(skip_serializing)]
    pub password_hash: String,
    pub role: String,
    pub created_at: String,
}

impl User {
    pub fn new(username: &str, password_hash: &str, role: &str) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            username: username.to_string(),
            password_hash: password_hash.to_string(),
            role: role.to_string(),
            created_at: chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DrillAppointment {
    pub id: String,
    pub title: String,
    pub drill_type: String,
    pub location: String,
    pub scheduled_at: String,
    pub status: String,
    pub applicant_id: String,
    pub handler_id: Option<String>,
    pub evidence_json: Option<String>,
    pub anomaly_reason: Option<String>,
    pub deadline_at: String,
    pub created_at: String,
    pub updated_at: String,
    pub version: i32,
}

impl DrillAppointment {
    pub fn new(
        title: &str,
        drill_type: &str,
        location: &str,
        scheduled_at: &str,
        applicant_id: &str,
        deadline_at: &str,
    ) -> Self {
        let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
        Self {
            id: Uuid::new_v4().to_string(),
            title: title.to_string(),
            drill_type: drill_type.to_string(),
            location: location.to_string(),
            scheduled_at: scheduled_at.to_string(),
            status: "待审核".to_string(),
            applicant_id: applicant_id.to_string(),
            handler_id: None,
            evidence_json: None,
            anomaly_reason: None,
            deadline_at: deadline_at.to_string(),
            created_at: now.clone(),
            updated_at: now,
            version: 1,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DrillPlan {
    pub id: String,
    pub appointment_id: String,
    pub title: String,
    pub plan_content: String,
    pub status: String,
    pub reviewer_id: Option<String>,
    pub evidence_json: Option<String>,
    pub anomaly_reason: Option<String>,
    pub deadline_at: String,
    pub created_at: String,
    pub updated_at: String,
    pub version: i32,
}

impl DrillPlan {
    pub fn new(
        appointment_id: &str,
        title: &str,
        plan_content: &str,
        deadline_at: &str,
    ) -> Self {
        let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
        Self {
            id: Uuid::new_v4().to_string(),
            appointment_id: appointment_id.to_string(),
            title: title.to_string(),
            plan_content: plan_content.to_string(),
            status: "待审核".to_string(),
            reviewer_id: None,
            evidence_json: None,
            anomaly_reason: None,
            deadline_at: deadline_at.to_string(),
            created_at: now.clone(),
            updated_at: now,
            version: 1,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DrillRecord {
    pub id: String,
    pub plan_id: String,
    pub title: String,
    pub record_content: String,
    pub status: String,
    pub final_reviewer_id: Option<String>,
    pub evidence_json: Option<String>,
    pub anomaly_reason: Option<String>,
    pub deadline_at: String,
    pub created_at: String,
    pub updated_at: String,
    pub version: i32,
}

impl DrillRecord {
    pub fn new(
        plan_id: &str,
        title: &str,
        record_content: &str,
        deadline_at: &str,
    ) -> Self {
        let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
        Self {
            id: Uuid::new_v4().to_string(),
            plan_id: plan_id.to_string(),
            title: title.to_string(),
            record_content: record_content.to_string(),
            status: "待审核".to_string(),
            final_reviewer_id: None,
            evidence_json: None,
            anomaly_reason: None,
            deadline_at: deadline_at.to_string(),
            created_at: now.clone(),
            updated_at: now,
            version: 1,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Attachment {
    pub id: String,
    pub business_type: String,
    pub business_id: String,
    pub file_name: String,
    pub file_path: String,
    pub file_size: i64,
    pub uploaded_by: String,
    pub created_at: String,
}

impl Attachment {
    pub fn new(
        business_type: &str,
        business_id: &str,
        file_name: &str,
        file_path: &str,
        file_size: i64,
        uploaded_by: &str,
    ) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            business_type: business_type.to_string(),
            business_id: business_id.to_string(),
            file_name: file_name.to_string(),
            file_path: file_path.to_string(),
            file_size,
            uploaded_by: uploaded_by.to_string(),
            created_at: chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessingLog {
    pub id: String,
    pub business_type: String,
    pub business_id: String,
    pub action: String,
    pub operator_id: String,
    pub old_status: Option<String>,
    pub new_status: Option<String>,
    pub remark: Option<String>,
    pub created_at: String,
}

impl ProcessingLog {
    pub fn new(
        business_type: &str,
        business_id: &str,
        action: &str,
        operator_id: &str,
        old_status: Option<String>,
        new_status: Option<String>,
        remark: Option<String>,
    ) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            business_type: business_type.to_string(),
            business_id: business_id.to_string(),
            action: action.to_string(),
            operator_id: operator_id.to_string(),
            old_status,
            new_status,
            remark,
            created_at: chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditNote {
    pub id: String,
    pub business_type: String,
    pub business_id: String,
    pub note: String,
    pub author_id: String,
    pub created_at: String,
}

impl AuditNote {
    pub fn new(
        business_type: &str,
        business_id: &str,
        note: &str,
        author_id: &str,
    ) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            business_type: business_type.to_string(),
            business_id: business_id.to_string(),
            note: note.to_string(),
            author_id: author_id.to_string(),
            created_at: chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnomalyCause {
    pub id: String,
    pub business_type: String,
    pub business_id: String,
    pub cause_type: String,
    pub description: String,
    pub reporter_id: String,
    pub created_at: String,
}

impl AnomalyCause {
    pub fn new(
        business_type: &str,
        business_id: &str,
        cause_type: &str,
        description: &str,
        reporter_id: &str,
    ) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            business_type: business_type.to_string(),
            business_id: business_id.to_string(),
            cause_type: cause_type.to_string(),
            description: description.to_string(),
            reporter_id: reporter_id.to_string(),
            created_at: chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string(),
        }
    }
}
