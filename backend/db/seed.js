const db = require('./init');
const { v4: uuidv4 } = require('uuid');

function seed() {
    const count = db.prepare('SELECT COUNT(*) as cnt FROM users').get().cnt;
    if (count > 0) return;

    const insertUser = db.prepare(`
        INSERT INTO users (id, username, password, display_name, role) VALUES (?, ?, ?, ?, ?)
    `);

    const users = [
        { id: uuidv4(), username: 'manager01', password: '123456', display_name: '客户经理张明', role: 'manager' },
        { id: uuidv4(), username: 'supervisor01', password: '123456', display_name: '运营主管李芳', role: 'supervisor' },
        { id: uuidv4(), username: 'president01', password: '123456', display_name: '支行行长王强', role: 'president' }
    ];

    const insertApp = db.prepare(`
        INSERT INTO applications (id, applicant_name, applicant_id_number, loan_amount, loan_purpose, status, current_role, current_handler, version, due_date, abnormal_reason, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertEvidenceLoan = db.prepare(`
        INSERT INTO evidence_loan (application_id, customer_info, loan_amount, loan_term, material_checklist, materials_complete)
        VALUES (?, ?, ?, ?, ?, ?)
    `);

    const insertEvidenceCredit = db.prepare(`
        INSERT INTO evidence_credit (application_id, credit_report, credit_score, check_result, abnormal_mark, abnormal_reason)
        VALUES (?, ?, ?, ?, ?, ?)
    `);

    const insertEvidenceDisbursement = db.prepare(`
        INSERT INTO evidence_disbursement (application_id, disbursement_conditions, approval_opinion, confirmed)
        VALUES (?, ?, ?, ?)
    `);

    const insertProcessRecord = db.prepare(`
        INSERT INTO process_records (id, application_id, operator, operator_role, action, from_status, to_status, remark, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const now = new Date().toISOString();

    const managerUser = users[0];
    const supervisorUser = users[1];
    const presidentUser = users[2];

    const normalApps = [
        {
            id: uuidv4(), applicant_name: '陈建国', applicant_id_number: '310101198501012345',
            loan_amount: 500000, loan_purpose: '企业经营周转', status: 'pending_review',
            current_role: 'supervisor', current_handler: supervisorUser.display_name,
            version: 1, due_date: '2026-07-15', abnormal_reason: null,
            created_at: now, updated_at: now,
            evidence_loan: {
                customer_info: JSON.stringify({ phone: '13812345678', address: '上海市浦东新区', company: '上海建工有限公司' }),
                loan_amount: 500000, loan_term: 12,
                material_checklist: JSON.stringify(['身份证', '营业执照', '银行流水', '财务报表']),
                materials_complete: 1
            },
            evidence_credit: { credit_report: '', credit_score: 0, check_result: '', abnormal_mark: 0, abnormal_reason: '' },
            evidence_disbursement: { disbursement_conditions: JSON.stringify([]), approval_opinion: '', confirmed: 0 },
            records: [
                { operator: managerUser.display_name, operator_role: 'manager', action: '提交申请', from_status: '创建', to_status: 'pending_review', remark: '客户提交贷款申请' }
            ]
        },
        {
            id: uuidv4(), applicant_name: '刘美华', applicant_id_number: '320102199203154567',
            loan_amount: 300000, loan_purpose: '房屋装修', status: 'pending_confirm',
            current_role: 'president', current_handler: presidentUser.display_name,
            version: 2, due_date: '2026-07-20', abnormal_reason: null,
            created_at: now, updated_at: now,
            evidence_loan: {
                customer_info: JSON.stringify({ phone: '13987654321', address: '上海市徐汇区', company: '上海贸易有限公司' }),
                loan_amount: 300000, loan_term: 24,
                material_checklist: JSON.stringify(['身份证', '房产证', '银行流水']),
                materials_complete: 1
            },
            evidence_credit: { credit_report: '征信良好', credit_score: 85, check_result: '通过', abnormal_mark: 0, abnormal_reason: '' },
            evidence_disbursement: { disbursement_conditions: JSON.stringify(['签署借款合同', '办理抵押登记']), approval_opinion: '', confirmed: 0 },
            records: [
                { operator: managerUser.display_name, operator_role: 'manager', action: '提交申请', from_status: '创建', to_status: 'pending_review', remark: '客户提交贷款申请' },
                { operator: supervisorUser.display_name, operator_role: 'supervisor', action: '初审通过', from_status: 'pending_review', to_status: 'credit_checking', remark: '材料齐全，进入征信核查' },
                { operator: supervisorUser.display_name, operator_role: 'supervisor', action: '征信核查完成', from_status: 'credit_checking', to_status: 'pending_confirm', remark: '征信良好，提交确认' }
            ]
        },
        {
            id: uuidv4(), applicant_name: '赵志远', applicant_id_number: '110105198812078901',
            loan_amount: 1000000, loan_purpose: '扩大生产规模', status: 'credit_checking',
            current_role: 'supervisor', current_handler: supervisorUser.display_name,
            version: 2, due_date: '2026-08-01', abnormal_reason: null,
            created_at: now, updated_at: now,
            evidence_loan: {
                customer_info: JSON.stringify({ phone: '13611112222', address: '上海市闵行区', company: '上海远大制造有限公司' }),
                loan_amount: 1000000, loan_term: 36,
                material_checklist: JSON.stringify(['身份证', '营业执照', '银行流水', '财务报表', '纳税证明']),
                materials_complete: 1
            },
            evidence_credit: { credit_report: '核查中', credit_score: 78, check_result: '', abnormal_mark: 0, abnormal_reason: '' },
            evidence_disbursement: { disbursement_conditions: JSON.stringify([]), approval_opinion: '', confirmed: 0 },
            records: [
                { operator: managerUser.display_name, operator_role: 'manager', action: '提交申请', from_status: '创建', to_status: 'pending_review', remark: '客户提交大额贷款申请' },
                { operator: supervisorUser.display_name, operator_role: 'supervisor', action: '初审通过', from_status: 'pending_review', to_status: 'credit_checking', remark: '材料齐全，进入征信核查' }
            ]
        }
    ];

    const missingMaterialApps = [
        {
            id: uuidv4(), applicant_name: '孙丽萍', applicant_id_number: '330106199505203456',
            loan_amount: 200000, loan_purpose: '购买设备', status: 'pending_review',
            current_role: 'supervisor', current_handler: supervisorUser.display_name,
            version: 1, due_date: '2026-07-10', abnormal_reason: null,
            created_at: now, updated_at: now,
            evidence_loan: {
                customer_info: JSON.stringify({ phone: '13755556666', address: '上海市杨浦区', company: '上海萍安科技' }),
                loan_amount: 200000, loan_term: 12,
                material_checklist: JSON.stringify(['身份证', '营业执照', '银行流水', '财务报表']),
                materials_complete: 0
            },
            evidence_credit: { credit_report: '', credit_score: 0, check_result: '', abnormal_mark: 0, abnormal_reason: '' },
            evidence_disbursement: { disbursement_conditions: JSON.stringify([]), approval_opinion: '', confirmed: 0 },
            records: [
                { operator: managerUser.display_name, operator_role: 'manager', action: '提交申请', from_status: '创建', to_status: 'pending_review', remark: '客户提交贷款申请，部分材料待补' }
            ]
        },
        {
            id: uuidv4(), applicant_name: '周伟明', applicant_id_number: '440305198307128765',
            loan_amount: 800000, loan_purpose: '门店扩张', status: 'pending_review',
            current_role: 'supervisor', current_handler: supervisorUser.display_name,
            version: 1, due_date: '2026-07-05', abnormal_reason: null,
            created_at: now, updated_at: now,
            evidence_loan: {
                customer_info: JSON.stringify({ phone: '13577778888', address: '上海市长宁区', company: '上海伟明餐饮管理' }),
                loan_amount: 800000, loan_term: 24,
                material_checklist: JSON.stringify(['身份证', '营业执照', '银行流水', '财务报表', '租赁合同']),
                materials_complete: 0
            },
            evidence_credit: { credit_report: '', credit_score: 0, check_result: '', abnormal_mark: 0, abnormal_reason: '' },
            evidence_disbursement: { disbursement_conditions: JSON.stringify([]), approval_opinion: '', confirmed: 0 },
            records: [
                { operator: managerUser.display_name, operator_role: 'manager', action: '提交申请', from_status: '创建', to_status: 'pending_review', remark: '客户申请门店扩张贷款' }
            ]
        },
        {
            id: uuidv4(), applicant_name: '吴海燕', applicant_id_number: '510104199107256789',
            loan_amount: 150000, loan_purpose: '教育培训', status: 'credit_checking',
            current_role: 'supervisor', current_handler: supervisorUser.display_name,
            version: 2, due_date: '2026-06-25', abnormal_reason: null,
            created_at: now, updated_at: now,
            evidence_loan: {
                customer_info: JSON.stringify({ phone: '13899990000', address: '上海市普陀区', company: '上海燕启教育' }),
                loan_amount: 150000, loan_term: 6,
                material_checklist: JSON.stringify(['身份证', '营业执照', '银行流水']),
                materials_complete: 0
            },
            evidence_credit: { credit_report: '', credit_score: 0, check_result: '', abnormal_mark: 0, abnormal_reason: '' },
            evidence_disbursement: { disbursement_conditions: JSON.stringify([]), approval_opinion: '', confirmed: 0 },
            records: [
                { operator: managerUser.display_name, operator_role: 'manager', action: '提交申请', from_status: '创建', to_status: 'pending_review', remark: '客户提交教育培训贷款' },
                { operator: supervisorUser.display_name, operator_role: 'supervisor', action: '初审通过', from_status: 'pending_review', to_status: 'credit_checking', remark: '材料基本齐全，进入征信核查' }
            ]
        }
    ];

    const overdueApps = [
        {
            id: uuidv4(), applicant_name: '郑国栋', applicant_id_number: '350102197806154321',
            loan_amount: 600000, loan_purpose: '房地产开发', status: 'pending_review',
            current_role: 'supervisor', current_handler: supervisorUser.display_name,
            version: 1, due_date: '2026-06-10', abnormal_reason: null,
            created_at: now, updated_at: now,
            evidence_loan: {
                customer_info: JSON.stringify({ phone: '13111112222', address: '上海市黄浦区', company: '上海国栋房地产' }),
                loan_amount: 600000, loan_term: 36,
                material_checklist: JSON.stringify(['身份证', '营业执照', '银行流水', '财务报表', '土地使用证']),
                materials_complete: 1
            },
            evidence_credit: { credit_report: '', credit_score: 0, check_result: '', abnormal_mark: 0, abnormal_reason: '' },
            evidence_disbursement: { disbursement_conditions: JSON.stringify([]), approval_opinion: '', confirmed: 0 },
            records: [
                { operator: managerUser.display_name, operator_role: 'manager', action: '提交申请', from_status: '创建', to_status: 'pending_review', remark: '客户提交房地产开发贷款' }
            ]
        },
        {
            id: uuidv4(), applicant_name: '林小芳', applicant_id_number: '450105199403289012',
            loan_amount: 250000, loan_purpose: '汽车购买', status: 'credit_checking',
            current_role: 'supervisor', current_handler: supervisorUser.display_name,
            version: 2, due_date: '2026-06-10', abnormal_reason: null,
            created_at: now, updated_at: now,
            evidence_loan: {
                customer_info: JSON.stringify({ phone: '13222223333', address: '上海市静安区', company: '上海芳华贸易' }),
                loan_amount: 250000, loan_term: 24,
                material_checklist: JSON.stringify(['身份证', '银行流水', '购车合同']),
                materials_complete: 1
            },
            evidence_credit: { credit_report: '核查中', credit_score: 72, check_result: '', abnormal_mark: 0, abnormal_reason: '' },
            evidence_disbursement: { disbursement_conditions: JSON.stringify([]), approval_opinion: '', confirmed: 0 },
            records: [
                { operator: managerUser.display_name, operator_role: 'manager', action: '提交申请', from_status: '创建', to_status: 'pending_review', remark: '客户提交汽车贷款申请' },
                { operator: supervisorUser.display_name, operator_role: 'supervisor', action: '初审通过', from_status: 'pending_review', to_status: 'credit_checking', remark: '材料齐全，进入征信核查' }
            ]
        },
        {
            id: uuidv4(), applicant_name: '黄志强', applicant_id_number: '230103198609095678',
            loan_amount: 400000, loan_purpose: '设备采购', status: 'pending_confirm',
            current_role: 'president', current_handler: presidentUser.display_name,
            version: 3, due_date: '2026-06-10', abnormal_reason: null,
            created_at: now, updated_at: now,
            evidence_loan: {
                customer_info: JSON.stringify({ phone: '13333334444', address: '上海市虹口区', company: '上海志强机械' }),
                loan_amount: 400000, loan_term: 18,
                material_checklist: JSON.stringify(['身份证', '营业执照', '银行流水', '设备报价单']),
                materials_complete: 1
            },
            evidence_credit: { credit_report: '征信良好', credit_score: 88, check_result: '通过', abnormal_mark: 0, abnormal_reason: '' },
            evidence_disbursement: { disbursement_conditions: JSON.stringify(['签署借款合同']), approval_opinion: '', confirmed: 0 },
            records: [
                { operator: managerUser.display_name, operator_role: 'manager', action: '提交申请', from_status: '创建', to_status: 'pending_review', remark: '客户提交设备采购贷款' },
                { operator: supervisorUser.display_name, operator_role: 'supervisor', action: '初审通过', from_status: 'pending_review', to_status: 'credit_checking', remark: '材料齐全' },
                { operator: supervisorUser.display_name, operator_role: 'supervisor', action: '征信核查完成', from_status: 'credit_checking', to_status: 'pending_confirm', remark: '征信良好' }
            ]
        }
    ];

    const returnedApps = [
        {
            id: uuidv4(), applicant_name: '马晓东', applicant_id_number: '210102199512306543',
            loan_amount: 350000, loan_purpose: '项目投资', status: 'abnormal',
            current_role: 'president', current_handler: presidentUser.display_name,
            version: 2, due_date: '2026-07-30', abnormal_reason: '客户征信报告中存在逾期记录，需进一步核实',
            created_at: now, updated_at: now,
            evidence_loan: {
                customer_info: JSON.stringify({ phone: '13444445555', address: '上海市宝山区', company: '上海晓东投资' }),
                loan_amount: 350000, loan_term: 24,
                material_checklist: JSON.stringify(['身份证', '营业执照', '银行流水', '财务报表']),
                materials_complete: 1
            },
            evidence_credit: { credit_report: '存在逾期', credit_score: 55, check_result: '', abnormal_mark: 1, abnormal_reason: '征信报告中存在2次逾期记录' },
            evidence_disbursement: { disbursement_conditions: JSON.stringify([]), approval_opinion: '', confirmed: 0 },
            records: [
                { operator: managerUser.display_name, operator_role: 'manager', action: '提交申请', from_status: '创建', to_status: 'pending_review', remark: '客户提交项目投资贷款' },
                { operator: supervisorUser.display_name, operator_role: 'supervisor', action: '标记异常', from_status: 'credit_checking', to_status: 'abnormal', remark: '客户征信报告中存在逾期记录，需进一步核实' }
            ]
        },
        {
            id: uuidv4(), applicant_name: '杨秀兰', applicant_id_number: '610104198203185432',
            loan_amount: 450000, loan_purpose: '工厂扩建', status: 'returned',
            current_role: 'manager', current_handler: managerUser.display_name,
            version: 3, due_date: '2026-07-25', abnormal_reason: '贷款用途材料不充分，需要补充项目可行性报告',
            created_at: now, updated_at: now,
            evidence_loan: {
                customer_info: JSON.stringify({ phone: '13555556666', address: '上海市嘉定区', company: '上海秀兰制造' }),
                loan_amount: 450000, loan_term: 36,
                material_checklist: JSON.stringify(['身份证', '营业执照', '银行流水', '财务报表', '项目可行性报告']),
                materials_complete: 0
            },
            evidence_credit: { credit_report: '征信正常', credit_score: 82, check_result: '通过', abnormal_mark: 0, abnormal_reason: '' },
            evidence_disbursement: { disbursement_conditions: JSON.stringify([]), approval_opinion: '', confirmed: 0 },
            records: [
                { operator: managerUser.display_name, operator_role: 'manager', action: '提交申请', from_status: '创建', to_status: 'pending_review', remark: '客户提交工厂扩建贷款' },
                { operator: supervisorUser.display_name, operator_role: 'supervisor', action: '标记异常', from_status: 'pending_confirm', to_status: 'abnormal', remark: '贷款用途材料不充分' },
                { operator: presidentUser.display_name, operator_role: 'president', action: '退回修改', from_status: 'abnormal', to_status: 'returned', remark: '需要补充项目可行性报告' }
            ]
        },
        {
            id: uuidv4(), applicant_name: '许文博', applicant_id_number: '420106199008071234',
            loan_amount: 700000, loan_purpose: '技术研发', status: 'abnormal',
            current_role: 'president', current_handler: presidentUser.display_name,
            version: 2, due_date: '2026-08-15', abnormal_reason: '企业经营状况与贷款申请不符，需核实财务数据真实性',
            created_at: now, updated_at: now,
            evidence_loan: {
                customer_info: JSON.stringify({ phone: '13666667777', address: '上海市松江区', company: '上海文博科技' }),
                loan_amount: 700000, loan_term: 36,
                material_checklist: JSON.stringify(['身份证', '营业执照', '银行流水', '财务报表', '专利证书']),
                materials_complete: 1
            },
            evidence_credit: { credit_report: '核查中', credit_score: 65, check_result: '', abnormal_mark: 1, abnormal_reason: '企业经营状况与申请贷款金额不符' },
            evidence_disbursement: { disbursement_conditions: JSON.stringify([]), approval_opinion: '', confirmed: 0 },
            records: [
                { operator: managerUser.display_name, operator_role: 'manager', action: '提交申请', from_status: '创建', to_status: 'pending_review', remark: '客户提交技术研发贷款' },
                { operator: supervisorUser.display_name, operator_role: 'supervisor', action: '标记异常', from_status: 'credit_checking', to_status: 'abnormal', remark: '企业经营状况与贷款申请不符，需核实财务数据真实性' }
            ]
        }
    ];

    const allApps = [...normalApps, ...missingMaterialApps, ...overdueApps, ...returnedApps];

    const transaction = db.transaction(() => {
        for (const u of users) {
            insertUser.run(u.id, u.username, u.password, u.display_name, u.role);
        }

        for (const app of allApps) {
            insertApp.run(
                app.id, app.applicant_name, app.applicant_id_number, app.loan_amount,
                app.loan_purpose, app.status, app.current_role, app.current_handler,
                app.version, app.due_date, app.abnormal_reason, app.created_at, app.updated_at
            );

            insertEvidenceLoan.run(
                app.id, app.evidence_loan.customer_info, app.evidence_loan.loan_amount,
                app.evidence_loan.loan_term, app.evidence_loan.material_checklist,
                app.evidence_loan.materials_complete
            );

            insertEvidenceCredit.run(
                app.id, app.evidence_credit.credit_report, app.evidence_credit.credit_score,
                app.evidence_credit.check_result, app.evidence_credit.abnormal_mark,
                app.evidence_credit.abnormal_reason
            );

            insertEvidenceDisbursement.run(
                app.id, app.evidence_disbursement.disbursement_conditions,
                app.evidence_disbursement.approval_opinion, app.evidence_disbursement.confirmed
            );

            for (const rec of app.records) {
                insertProcessRecord.run(
                    uuidv4(), app.id, rec.operator, rec.operator_role,
                    rec.action, rec.from_status, rec.to_status, rec.remark, now
                );
            }
        }
    });

    transaction();
    console.log('演示数据已初始化');
}

module.exports = seed;
