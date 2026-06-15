const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'loan.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('manager', 'supervisor', 'president'))
);

CREATE TABLE IF NOT EXISTS applications (
    id TEXT PRIMARY KEY,
    applicant_name TEXT NOT NULL,
    applicant_id_number TEXT NOT NULL,
    loan_amount REAL NOT NULL,
    loan_purpose TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_review',
    current_role TEXT NOT NULL,
    current_handler TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    due_date TEXT NOT NULL,
    abnormal_reason TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS evidence_loan (
    application_id TEXT PRIMARY KEY REFERENCES applications(id),
    customer_info TEXT NOT NULL DEFAULT '{}',
    loan_amount REAL NOT NULL,
    loan_term INTEGER NOT NULL,
    material_checklist TEXT NOT NULL DEFAULT '[]',
    materials_complete INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS evidence_credit (
    application_id TEXT PRIMARY KEY REFERENCES applications(id),
    credit_report TEXT DEFAULT '',
    credit_score INTEGER DEFAULT 0,
    check_result TEXT DEFAULT '',
    abnormal_mark INTEGER NOT NULL DEFAULT 0,
    abnormal_reason TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS evidence_disbursement (
    application_id TEXT PRIMARY KEY REFERENCES applications(id),
    disbursement_conditions TEXT NOT NULL DEFAULT '[]',
    approval_opinion TEXT DEFAULT '',
    confirmed INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS process_records (
    id TEXT PRIMARY KEY,
    application_id TEXT NOT NULL REFERENCES applications(id),
    operator TEXT NOT NULL,
    operator_role TEXT NOT NULL,
    action TEXT NOT NULL,
    from_status TEXT NOT NULL,
    to_status TEXT NOT NULL,
    remark TEXT DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY,
    application_id TEXT NOT NULL REFERENCES applications(id),
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    content TEXT DEFAULT '',
    uploaded_by TEXT NOT NULL,
    uploaded_at TEXT NOT NULL
);
`);

module.exports = db;
