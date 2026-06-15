use crate::models::{Role, User};
use std::collections::HashMap;
use uuid::Uuid;

pub struct AuthService {
    pub users: HashMap<String, User>,
}

impl AuthService {
    pub fn new() -> Self {
        let mut users = HashMap::new();

        let registrar = User {
            id: Uuid::new_v4(),
            username: "registrar01".to_string(),
            display_name: "张登记".to_string(),
            role: Role::RenewalRegistrar,
        };
        users.insert(registrar.username.clone(), registrar);

        let auditor = User {
            id: Uuid::new_v4(),
            username: "auditor01".to_string(),
            display_name: "李审核".to_string(),
            role: Role::RenewalAuditor,
        };
        users.insert(auditor.username.clone(), auditor);

        let reviewer = User {
            id: Uuid::new_v4(),
            username: "reviewer01".to_string(),
            display_name: "王复核".to_string(),
            role: Role::CsReviewLead,
        };
        users.insert(reviewer.username.clone(), reviewer);

        let csm = User {
            id: Uuid::new_v4(),
            username: "csm01".to_string(),
            display_name: "赵经理".to_string(),
            role: Role::CustomerSuccessManager,
        };
        users.insert(csm.username.clone(), csm);

        let consultant = User {
            id: Uuid::new_v4(),
            username: "consultant01".to_string(),
            display_name: "钱顾问".to_string(),
            role: Role::DeliveryConsultant,
        };
        users.insert(consultant.username.clone(), consultant);

        let head = User {
            id: Uuid::new_v4(),
            username: "head01".to_string(),
            display_name: "孙总监".to_string(),
            role: Role::CsHead,
        };
        users.insert(head.username.clone(), head);

        Self { users }
    }

    pub fn get_user(&self, username: &str) -> Option<&User> {
        self.users.get(username)
    }

    pub fn list_users(&self) -> Vec<&User> {
        self.users.values().collect()
    }

    pub fn can_submit_for_verification(role: &Role) -> bool {
        matches!(role, Role::RenewalRegistrar)
    }

    pub fn can_correct(role: &Role) -> bool {
        matches!(role, Role::RenewalRegistrar)
    }

    pub fn can_verify(role: &Role) -> bool {
        matches!(role, Role::RenewalAuditor)
    }

    pub fn can_review(role: &Role) -> bool {
        matches!(role, Role::CsReviewLead)
    }

    pub fn can_view_all_tasks(role: &Role) -> bool {
        matches!(role, Role::CsHead | Role::CustomerSuccessManager | Role::DeliveryConsultant)
    }
}
