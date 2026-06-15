export const PORT = 8006;
export const FRONTEND_PORT = 3006;
export const JWT_SECRET = 'park-investment-center-secret-key-2024';
export const CORS_ORIGIN = `http://localhost:${FRONTEND_PORT}`;
export const DB_PATH = './data/policy_claims.db';

export const ROLES = {
  SPECIALIST: '招商专员',
  SUPERVISOR: '招商主管',
  DIRECTOR: '园区负责人'
};

export const STATUSES = {
  PENDING_ASSIGN: '待分派',
  ASSIGNED: '已转办',
  VISITED: '已回访'
};

export const MODULES = {
  POLICY_REIMBURSEMENT: '政策兑现',
  MATERIAL_VERIFICATION: '材料核验',
  REGISTRATION: '政策兑现单登记'
};

export const REQUIRED_EVIDENCE = {
  '政策兑现': ['policy_document', 'approval_letter'],
  '材料核验': ['material_checklist', 'verification_report'],
  '政策兑现单登记': ['registration_form', 'id_proof']
};

export const STATUS_FLOW = {
  '待分派': ['已转办', '退回补正'],
  '已转办': ['已回访', '退回补正'],
  '已回访': []
};

export const DEMO_USERS = [
  { username: 'zhuanyuan', password: '123456', role: ROLES.SPECIALIST, name: '张专员' },
  { username: 'zhuguan', password: '123456', role: ROLES.SUPERVISOR, name: '李主管' },
  { username: 'fuzeren', password: '123456', role: ROLES.DIRECTOR, name: '王主任' }
];
