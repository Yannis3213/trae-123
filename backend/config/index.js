module.exports = {
  PORT: 8009,
  JWT_SECRET: 'pet-hospital-care-secret-key-2024',
  JWT_EXPIRES_IN: '24h',
  CORS_ORIGIN: 'http://localhost:3009',
  ROLES: {
    REGISTER: 'REGISTER',
    VET: 'VET',
    SUPERVISOR: 'SUPERVISOR',
    DIRECTOR: 'DIRECTOR'
  },
  STATUS: {
    PENDING: 'PENDING',
    ACCEPTED: 'ACCEPTED',
    VERIFIED: 'VERIFIED',
    ARCHIVED: 'ARCHIVED'
  },
  STATUS_TEXT: {
    PENDING: '待接单',
    ACCEPTED: '已接单',
    VERIFIED: '验收通过',
    ARCHIVED: '已归档'
  },
  REQUIRED_EVIDENCE: {
    ACCEPT: ['入院文书'],
    VERIFY: ['用药记录'],
    ARCHIVE: ['入院文书', '检验报告', '出院文书']
  }
};
