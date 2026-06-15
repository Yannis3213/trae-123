package repository

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"

	"pest-control-system/internal/model"

	"github.com/google/uuid"
	_ "github.com/mattn/go-sqlite3"
	"golang.org/x/crypto/bcrypt"
)

type Repository struct {
	DB *sql.DB
}

func InitDB(dbPath string) (*Repository, error) {
	dir := filepath.Dir(dbPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return nil, fmt.Errorf("创建数据库目录失败: %w", err)
	}

	db, err := sql.Open("sqlite3", dbPath+"?_journal_mode=WAL&_foreign_keys=on")
	if err != nil {
		return nil, fmt.Errorf("打开数据库失败: %w", err)
	}

	if err := db.Ping(); err != nil {
		return nil, fmt.Errorf("连接数据库失败: %w", err)
	}

	repo := &Repository{DB: db}
	if err := repo.createTables(); err != nil {
		return nil, fmt.Errorf("创建表失败: %w", err)
	}

	return repo, nil
}

func (r *Repository) createTables() error {
	stmts := []string{
		`CREATE TABLE IF NOT EXISTS users (
			id TEXT PRIMARY KEY,
			username TEXT UNIQUE NOT NULL,
			password_hash TEXT NOT NULL,
			role TEXT NOT NULL,
			name TEXT NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS pest_forms (
			id TEXT PRIMARY KEY,
			title TEXT NOT NULL,
			location TEXT NOT NULL,
			pest_type TEXT NOT NULL,
			description TEXT DEFAULT '',
			severity TEXT NOT NULL,
			status TEXT NOT NULL DEFAULT 'pending_verify',
			current_section TEXT NOT NULL DEFAULT 'report',
			is_overdue INTEGER NOT NULL DEFAULT 0,
			overdue_days INTEGER NOT NULL DEFAULT 0,
			has_exception INTEGER NOT NULL DEFAULT 0,
			exception_type TEXT,
			created_by TEXT NOT NULL,
			created_at TEXT NOT NULL,
			updated_at TEXT NOT NULL,
			deadline TEXT NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS report_sections (
			id TEXT PRIMARY KEY,
			form_id TEXT NOT NULL,
			reporter_name TEXT NOT NULL,
			report_time TEXT NOT NULL,
			field_notes TEXT DEFAULT '',
			FOREIGN KEY (form_id) REFERENCES pest_forms(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS treatment_sections (
			id TEXT PRIMARY KEY,
			form_id TEXT NOT NULL,
			advisor_name TEXT NOT NULL,
			advice_time TEXT NOT NULL,
			treatment_advice TEXT DEFAULT '',
			FOREIGN KEY (form_id) REFERENCES pest_forms(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS recheck_sections (
			id TEXT PRIMARY KEY,
			form_id TEXT NOT NULL,
			rechecker_name TEXT NOT NULL,
			recheck_time TEXT NOT NULL,
			recheck_result TEXT DEFAULT '',
			is_passed INTEGER NOT NULL DEFAULT 0,
			FOREIGN KEY (form_id) REFERENCES pest_forms(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS attachments (
			id TEXT PRIMARY KEY,
			form_id TEXT NOT NULL,
			section TEXT NOT NULL,
			filename TEXT NOT NULL,
			filepath TEXT NOT NULL,
			uploaded_at TEXT NOT NULL,
			FOREIGN KEY (form_id) REFERENCES pest_forms(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS timeline_events (
			id TEXT PRIMARY KEY,
			form_id TEXT NOT NULL,
			action TEXT NOT NULL,
			from_status TEXT DEFAULT '',
			to_status TEXT DEFAULT '',
			operator TEXT NOT NULL,
			operator_role TEXT NOT NULL,
			comment TEXT DEFAULT '',
			created_at TEXT NOT NULL,
			FOREIGN KEY (form_id) REFERENCES pest_forms(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS audit_notes (
			id TEXT PRIMARY KEY,
			form_id TEXT NOT NULL,
			content TEXT NOT NULL,
			author TEXT NOT NULL,
			author_role TEXT NOT NULL,
			created_at TEXT NOT NULL,
			FOREIGN KEY (form_id) REFERENCES pest_forms(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS supplement_records (
			id TEXT PRIMARY KEY,
			form_id TEXT NOT NULL,
			section TEXT NOT NULL,
			content TEXT NOT NULL,
			reason TEXT NOT NULL,
			operator TEXT NOT NULL,
			created_at TEXT NOT NULL,
			FOREIGN KEY (form_id) REFERENCES pest_forms(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS exception_records (
			id TEXT PRIMARY KEY,
			form_id TEXT NOT NULL,
			exception_type TEXT NOT NULL,
			reason TEXT NOT NULL,
			operator TEXT NOT NULL,
			created_at TEXT NOT NULL,
			FOREIGN KEY (form_id) REFERENCES pest_forms(id) ON DELETE CASCADE
		)`,
	}

	for _, s := range stmts {
		if _, err := r.DB.Exec(s); err != nil {
			return fmt.Errorf("执行建表语句失败: %w", err)
		}
	}
	return nil
}

func (r *Repository) IsEmpty() bool {
	var count int
	r.DB.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	return count == 0
}

func (r *Repository) SeedData() error {
	tx, err := r.DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	users := []struct {
		username, password, role, name string
	}{
		{"registrar", "registrar123", "registrar", "登记员小王"},
		{"reviewer", "reviewer123", "reviewer", "审核员李老师"},
		{"approver", "approver123", "approver", "审批员张主任"},
	}

	userIDs := make(map[string]string)
	for _, u := range users {
		id := uuid.New().String()
		hash, err := bcrypt.GenerateFromPassword([]byte(u.password), bcrypt.DefaultCost)
		if err != nil {
			return err
		}
		_, err = tx.Exec("INSERT INTO users (id, username, password_hash, role, name) VALUES (?, ?, ?, ?, ?)",
			id, u.username, string(hash), u.role, u.name)
		if err != nil {
			return err
		}
		userIDs[u.username] = id
	}

	now := model.NowISO()

	type seedForm struct {
		form       model.PestForm
		report     model.ReportSection
		treatment  *model.TreatmentSection
		recheck    *model.RecheckSection
		timelines  []model.TimelineEvent
		audits     []model.AuditNote
		exceptions []model.ExceptionRecord
	}

	forms := []seedForm{
		{
			form: model.PestForm{
				ID: uuid.New().String(), Title: "水稻田稻飞虱虫害报告", Location: "东片区3号田",
				PestType: "insect", Description: "发现大量稻飞虱，叶片出现黄化斑点", Severity: "high",
				Status: "pending_verify", CurrentSection: "report", IsOverdue: false, OverdueDays: 0,
				HasException: false, ExceptionType: nil, CreatedBy: userIDs["registrar"],
				CreatedAt: now, UpdatedAt: now, Deadline: "2025-03-15",
			},
			report: model.ReportSection{
				ID: uuid.New().String(), FormID: "", ReporterName: "田间管理员小王",
				ReportTime: now, FieldNotes: "田间观测发现稻飞虱密度达到防治指标，约每丛15头",
			},
			timelines: []model.TimelineEvent{
				{ID: uuid.New().String(), FormID: "", Action: "create", FromStatus: "", ToStatus: "pending_verify",
					Operator: "登记员小王", OperatorRole: "registrar", Comment: "[病虫害上报段] 提交虫害报告", CreatedAt: now},
			},
		},
		{
			form: model.PestForm{
				ID: uuid.New().String(), Title: "小麦条锈病病害报告", Location: "西片区7号田",
				PestType: "disease", Description: "小麦叶片出现条状锈斑，疑似条锈病", Severity: "medium",
				Status: "pending_verify", CurrentSection: "report", IsOverdue: false, OverdueDays: 0,
				HasException: false, ExceptionType: nil, CreatedBy: userIDs["registrar"],
				CreatedAt: now, UpdatedAt: now, Deadline: "2025-04-01",
			},
			report: model.ReportSection{
				ID: uuid.New().String(), FormID: "", ReporterName: "田间管理员小王",
				ReportTime: now, FieldNotes: "小麦条锈病初期症状，需及时防控",
			},
			timelines: []model.TimelineEvent{
				{ID: uuid.New().String(), FormID: "", Action: "create", FromStatus: "", ToStatus: "pending_verify",
					Operator: "登记员小王", OperatorRole: "registrar", Comment: "[病虫害上报段] 提交病害报告", CreatedAt: now},
			},
		},
		{
			form: model.PestForm{
				ID: uuid.New().String(), Title: "玉米田杂草危害-处置建议待审核", Location: "南片区2号田",
				PestType: "weed", Description: "玉米田杂草丛生，影响玉米生长", Severity: "low",
				Status: "pending_verify", CurrentSection: "treatment", IsOverdue: false, OverdueDays: 0,
				HasException: false, ExceptionType: nil, CreatedBy: userIDs["registrar"],
				CreatedAt: now, UpdatedAt: now, Deadline: "2025-05-01",
			},
			report: model.ReportSection{
				ID: uuid.New().String(), FormID: "", ReporterName: "田间管理员小王",
				ReportTime: now, FieldNotes: "杂草覆盖率约30%，主要为马唐和牛筋草",
			},
			treatment: &model.TreatmentSection{
				ID: uuid.New().String(), FormID: "", AdvisorName: "农技员李老师",
				AdviceTime: now, TreatmentAdvice: "建议使用烟嘧磺隆进行茎叶处理，注意安全间隔期",
			},
			timelines: []model.TimelineEvent{
				{ID: uuid.New().String(), FormID: "", Action: "create", FromStatus: "", ToStatus: "pending_verify",
					Operator: "登记员小王", OperatorRole: "registrar", Comment: "[病虫害上报段] 提交草害报告", CreatedAt: now},
				{ID: uuid.New().String(), FormID: "", Action: "approve", FromStatus: "pending_verify", ToStatus: "pending_verify",
					Operator: "审核员李老师", OperatorRole: "reviewer", Comment: "[病虫害上报段] 通过，已填写处置建议", CreatedAt: now},
			},
		},
		{
			form: model.PestForm{
				ID: uuid.New().String(), Title: "果树红蜘蛛-复查登记待核验", Location: "北片区果园",
				PestType: "insect", Description: "苹果树红蜘蛛大面积发生", Severity: "high",
				Status: "pending_verify", CurrentSection: "recheck", IsOverdue: false, OverdueDays: 0,
				HasException: false, ExceptionType: nil, CreatedBy: userIDs["registrar"],
				CreatedAt: now, UpdatedAt: now, Deadline: "2025-02-28",
			},
			report: model.ReportSection{
				ID: uuid.New().String(), FormID: "", ReporterName: "田间管理员小王",
				ReportTime: now, FieldNotes: "红蜘蛛密度较高，叶片受害明显",
			},
			treatment: &model.TreatmentSection{
				ID: uuid.New().String(), FormID: "", AdvisorName: "农技员李老师",
				AdviceTime: now, TreatmentAdvice: "建议使用阿维菌素或螺螨酯进行防治",
			},
			recheck: &model.RecheckSection{
				ID: uuid.New().String(), FormID: "", RecheckerName: "田间管理员小王",
				RecheckTime: now, RecheckResult: "防治后虫口密度明显下降，需确认效果", IsPassed: true,
			},
			timelines: []model.TimelineEvent{
				{ID: uuid.New().String(), FormID: "", Action: "create", FromStatus: "", ToStatus: "pending_verify",
					Operator: "登记员小王", OperatorRole: "registrar", Comment: "[病虫害上报段] 提交虫害报告", CreatedAt: now},
				{ID: uuid.New().String(), FormID: "", Action: "approve", FromStatus: "pending_verify", ToStatus: "pending_verify",
					Operator: "审核员李老师", OperatorRole: "reviewer", Comment: "[病虫害上报段] 通过，进入处置建议段", CreatedAt: now},
				{ID: uuid.New().String(), FormID: "", Action: "approve", FromStatus: "pending_verify", ToStatus: "pending_verify",
					Operator: "审核员李老师", OperatorRole: "reviewer", Comment: "[处置建议段] 通过，进入复查登记段", CreatedAt: now},
			},
			audits: []model.AuditNote{
				{ID: uuid.New().String(), FormID: "", Content: "复查结果请仔细核实，确保防治有效",
					Author: "审批员张主任", AuthorRole: "approver", CreatedAt: now},
			},
		},
		{
			form: model.PestForm{
				ID: uuid.New().String(), Title: "水稻田二化螟-逾期未处理", Location: "东片区5号田",
				PestType: "insect", Description: "二化螟危害严重，枯心苗明显", Severity: "high",
				Status: "pending_verify", CurrentSection: "report", IsOverdue: true, OverdueDays: 45,
				HasException: true, ExceptionType: strPtr("overdue"), CreatedBy: userIDs["registrar"],
				CreatedAt: "2024-10-15T08:00:00Z", UpdatedAt: now, Deadline: "2024-12-01",
			},
			report: model.ReportSection{
				ID: uuid.New().String(), FormID: "", ReporterName: "田间管理员小王",
				ReportTime: "2024-10-15T08:00:00Z", FieldNotes: "二化螟危害严重，枯心率约15%",
			},
			timelines: []model.TimelineEvent{
				{ID: uuid.New().String(), FormID: "", Action: "create", FromStatus: "", ToStatus: "pending_verify",
					Operator: "登记员小王", OperatorRole: "registrar", Comment: "[病虫害上报段] 提交虫害报告", CreatedAt: "2024-10-15T08:00:00Z"},
				{ID: uuid.New().String(), FormID: "", Action: "overdue", FromStatus: "pending_verify", ToStatus: "pending_verify",
					Operator: "system", OperatorRole: "system", Comment: "该表单已逾期45天", CreatedAt: now},
			},
			audits: []model.AuditNote{
				{ID: uuid.New().String(), FormID: "", Content: "该表单已严重逾期，请尽快处理",
					Author: "审批员张主任", AuthorRole: "approver", CreatedAt: now},
			},
			exceptions: []model.ExceptionRecord{
				{ID: uuid.New().String(), FormID: "", ExceptionType: "overdue",
					Reason: "逾期45天未处理，严重影响防治时机", Operator: "system", CreatedAt: now},
			},
		},
		{
			form: model.PestForm{
				ID: uuid.New().String(), Title: "小麦赤霉病-逾期待复查", Location: "西片区9号田",
				PestType: "disease", Description: "小麦赤霉病发生，穗部受害", Severity: "high",
				Status: "pending_verify", CurrentSection: "recheck", IsOverdue: true, OverdueDays: 30,
				HasException: true, ExceptionType: strPtr("overdue"), CreatedBy: userIDs["registrar"],
				CreatedAt: "2024-09-20T09:00:00Z", UpdatedAt: now, Deadline: "2024-11-15",
			},
			report: model.ReportSection{
				ID: uuid.New().String(), FormID: "", ReporterName: "田间管理员小王",
				ReportTime: "2024-09-20T09:00:00Z", FieldNotes: "赤霉病穗发病率约10%",
			},
			treatment: &model.TreatmentSection{
				ID: uuid.New().String(), FormID: "", AdvisorName: "农技员李老师",
				AdviceTime: "2024-09-25T10:00:00Z", TreatmentAdvice: "建议使用多菌灵或氰烯菌酯防治",
			},
			recheck: &model.RecheckSection{
				ID: uuid.New().String(), FormID: "", RecheckerName: "田间管理员小王",
				RecheckTime: "2024-10-10T10:00:00Z", RecheckResult: "第一次防治后效果不明显，需二次施药", IsPassed: false,
			},
			timelines: []model.TimelineEvent{
				{ID: uuid.New().String(), FormID: "", Action: "create", FromStatus: "", ToStatus: "pending_verify",
					Operator: "登记员小王", OperatorRole: "registrar", Comment: "[病虫害上报段] 提交病害报告", CreatedAt: "2024-09-20T09:00:00Z"},
				{ID: uuid.New().String(), FormID: "", Action: "approve", FromStatus: "pending_verify", ToStatus: "pending_verify",
					Operator: "审核员李老师", OperatorRole: "reviewer", Comment: "[病虫害上报段] 通过", CreatedAt: "2024-09-22T10:00:00Z"},
				{ID: uuid.New().String(), FormID: "", Action: "approve", FromStatus: "pending_verify", ToStatus: "pending_verify",
					Operator: "审核员李老师", OperatorRole: "reviewer", Comment: "[处置建议段] 通过", CreatedAt: "2024-09-25T10:00:00Z"},
				{ID: uuid.New().String(), FormID: "", Action: "overdue", FromStatus: "pending_verify", ToStatus: "pending_verify",
					Operator: "system", OperatorRole: "system", Comment: "该表单已逾期30天", CreatedAt: now},
			},
			audits: []model.AuditNote{
				{ID: uuid.New().String(), FormID: "", Content: "逾期严重，需紧急跟进处理",
					Author: "审批员张主任", AuthorRole: "approver", CreatedAt: now},
			},
			exceptions: []model.ExceptionRecord{
				{ID: uuid.New().String(), FormID: "", ExceptionType: "overdue",
					Reason: "逾期30天，复查登记迟迟未完成", Operator: "system", CreatedAt: now},
			},
		},
		{
			form: model.PestForm{
				ID: uuid.New().String(), Title: "蔬菜田蚜虫-缺材料待补正", Location: "南片区温室A",
				PestType: "insect", Description: "大棚蔬菜蚜虫危害，需补充田间调查数据", Severity: "medium",
				Status: "verify_failed", CurrentSection: "report", IsOverdue: false, OverdueDays: 0,
				HasException: true, ExceptionType: strPtr("missing_material"), CreatedBy: userIDs["registrar"],
				CreatedAt: now, UpdatedAt: now, Deadline: "2025-03-20",
			},
			report: model.ReportSection{
				ID: uuid.New().String(), FormID: "", ReporterName: "田间管理员小王",
				ReportTime: now, FieldNotes: "蚜虫危害初步观察，调查数据不完整",
			},
			timelines: []model.TimelineEvent{
				{ID: uuid.New().String(), FormID: "", Action: "create", FromStatus: "", ToStatus: "pending_verify",
					Operator: "登记员小王", OperatorRole: "registrar", Comment: "[病虫害上报段] 提交虫害报告", CreatedAt: now},
				{ID: uuid.New().String(), FormID: "", Action: "return", FromStatus: "pending_verify", ToStatus: "verify_failed",
					Operator: "审核员李老师", OperatorRole: "reviewer", Comment: "[病虫害上报段] 退回补正，田间调查数据不完整", CreatedAt: now},
			},
			exceptions: []model.ExceptionRecord{
				{ID: uuid.New().String(), FormID: "", ExceptionType: "missing_material",
					Reason: "田间调查数据不完整，需要补充虫口密度和分布范围数据", Operator: "审核员李老师", CreatedAt: now},
			},
		},
		{
			form: model.PestForm{
				ID: uuid.New().String(), Title: "水稻纹枯病-缺照片待补正", Location: "东片区8号田",
				PestType: "disease", Description: "水稻纹枯病发生，病斑信息不全", Severity: "medium",
				Status: "verify_failed", CurrentSection: "report", IsOverdue: false, OverdueDays: 0,
				HasException: true, ExceptionType: strPtr("missing_material"), CreatedBy: userIDs["registrar"],
				CreatedAt: now, UpdatedAt: now, Deadline: "2025-04-10",
			},
			report: model.ReportSection{
				ID: uuid.New().String(), FormID: "", ReporterName: "田间管理员小王",
				ReportTime: now, FieldNotes: "纹枯病初步观察，病斑照片未上传",
			},
			timelines: []model.TimelineEvent{
				{ID: uuid.New().String(), FormID: "", Action: "create", FromStatus: "", ToStatus: "pending_verify",
					Operator: "登记员小王", OperatorRole: "registrar", Comment: "[病虫害上报段] 提交病害报告", CreatedAt: now},
				{ID: uuid.New().String(), FormID: "", Action: "return", FromStatus: "pending_verify", ToStatus: "verify_failed",
					Operator: "审核员李老师", OperatorRole: "reviewer", Comment: "[病虫害上报段] 退回补正，病斑照片缺失", CreatedAt: now},
			},
			exceptions: []model.ExceptionRecord{
				{ID: uuid.New().String(), FormID: "", ExceptionType: "missing_material",
					Reason: "病斑照片缺失，需补充高清照片和病斑分布图", Operator: "审核员李老师", CreatedAt: now},
			},
		},
		{
			form: model.PestForm{
				ID: uuid.New().String(), Title: "棉花棉铃虫-驳回待修改", Location: "北片区12号田",
				PestType: "insect", Description: "棉铃虫危害报告需修改", Severity: "medium",
				Status: "verify_failed", CurrentSection: "report", IsOverdue: false, OverdueDays: 0,
				HasException: true, ExceptionType: strPtr("returned"), CreatedBy: userIDs["registrar"],
				CreatedAt: now, UpdatedAt: now, Deadline: "2025-05-15",
			},
			report: model.ReportSection{
				ID: uuid.New().String(), FormID: "", ReporterName: "田间管理员小王",
				ReportTime: now, FieldNotes: "棉铃虫危害初步记录，描述有误需修改",
			},
			timelines: []model.TimelineEvent{
				{ID: uuid.New().String(), FormID: "", Action: "create", FromStatus: "", ToStatus: "pending_verify",
					Operator: "登记员小王", OperatorRole: "registrar", Comment: "[病虫害上报段] 提交虫害报告", CreatedAt: now},
				{ID: uuid.New().String(), FormID: "", Action: "reject", FromStatus: "pending_verify", ToStatus: "verify_failed",
					Operator: "审核员李老师", OperatorRole: "reviewer", Comment: "[病虫害上报段] 核验驳回，报告内容有误", CreatedAt: now},
			},
			exceptions: []model.ExceptionRecord{
				{ID: uuid.New().String(), FormID: "", ExceptionType: "returned",
					Reason: "报告描述不准确，危害等级与实际情况不符", Operator: "审核员李老师", CreatedAt: now},
			},
		},
		{
			form: model.PestForm{
				ID: uuid.New().String(), Title: "大豆草地贪夜蛾-退回重报", Location: "南片区6号田",
				PestType: "insect", Description: "草地贪夜蛾入侵报告需重新核实", Severity: "high",
				Status: "verify_failed", CurrentSection: "treatment", IsOverdue: false, OverdueDays: 0,
				HasException: true, ExceptionType: strPtr("returned"), CreatedBy: userIDs["registrar"],
				CreatedAt: now, UpdatedAt: now, Deadline: "2025-03-25",
			},
			report: model.ReportSection{
				ID: uuid.New().String(), FormID: "", ReporterName: "田间管理员小王",
				ReportTime: now, FieldNotes: "疑似草地贪夜蛾，需进一步确认",
			},
			treatment: &model.TreatmentSection{
				ID: uuid.New().String(), FormID: "", AdvisorName: "农技员李老师",
				AdviceTime: now, TreatmentAdvice: "建议使用氯虫苯甲酰胺防治",
			},
			timelines: []model.TimelineEvent{
				{ID: uuid.New().String(), FormID: "", Action: "create", FromStatus: "", ToStatus: "pending_verify",
					Operator: "登记员小王", OperatorRole: "registrar", Comment: "[病虫害上报段] 提交虫害报告", CreatedAt: now},
				{ID: uuid.New().String(), FormID: "", Action: "approve", FromStatus: "pending_verify", ToStatus: "pending_verify",
					Operator: "审核员李老师", OperatorRole: "reviewer", Comment: "[病虫害上报段] 通过", CreatedAt: now},
				{ID: uuid.New().String(), FormID: "", Action: "return", FromStatus: "pending_verify", ToStatus: "verify_failed",
					Operator: "审核员李老师", OperatorRole: "reviewer", Comment: "[处置建议段] 退回，物种鉴定存疑", CreatedAt: now},
			},
			exceptions: []model.ExceptionRecord{
				{ID: uuid.New().String(), FormID: "", ExceptionType: "returned",
					Reason: "物种鉴定存疑，需专业鉴定后重新上报", Operator: "审核员李老师", CreatedAt: now},
			},
		},
		{
			form: model.PestForm{
				ID: uuid.New().String(), Title: "茶园茶小绿叶蝉-并发冲突", Location: "西片区茶园B",
				PestType: "insect", Description: "茶小绿叶蝉报告与相邻区域报告数据冲突", Severity: "medium",
				Status: "verify_failed", CurrentSection: "report", IsOverdue: false, OverdueDays: 0,
				HasException: true, ExceptionType: strPtr("conflict"), CreatedBy: userIDs["registrar"],
				CreatedAt: now, UpdatedAt: now, Deadline: "2025-04-20",
			},
			report: model.ReportSection{
				ID: uuid.New().String(), FormID: "", ReporterName: "田间管理员小王",
				ReportTime: now, FieldNotes: "茶小绿叶蝉虫口密度与隔壁茶园报告差距过大",
			},
			timelines: []model.TimelineEvent{
				{ID: uuid.New().String(), FormID: "", Action: "create", FromStatus: "", ToStatus: "pending_verify",
					Operator: "登记员小王", OperatorRole: "registrar", Comment: "[病虫害上报段] 提交虫害报告", CreatedAt: now},
				{ID: uuid.New().String(), FormID: "", Action: "conflict", FromStatus: "pending_verify", ToStatus: "verify_failed",
					Operator: "审核员李老师", OperatorRole: "reviewer", Comment: "与相邻区域数据冲突，需核实", CreatedAt: now},
			},
			exceptions: []model.ExceptionRecord{
				{ID: uuid.New().String(), FormID: "", ExceptionType: "conflict",
					Reason: "与相邻茶园B区的虫口密度数据存在明显矛盾，本报告为中等密度但相邻报告为低密度，请核实调查方法是否一致", Operator: "审核员李老师", CreatedAt: now},
			},
		},
		{
			form: model.PestForm{
				ID: uuid.New().String(), Title: "葡萄霜霉病-复查未通过待补正", Location: "西片区葡萄园C",
				PestType: "disease", Description: "葡萄霜霉病防治后复查未通过，虫口密度仍偏高", Severity: "high",
				Status: "verify_failed", CurrentSection: "recheck", IsOverdue: false, OverdueDays: 0,
				HasException: true, ExceptionType: strPtr("recheck_failed"), CreatedBy: userIDs["registrar"],
				CreatedAt: now, UpdatedAt: now, Deadline: "2025-04-30",
			},
			report: model.ReportSection{
				ID: uuid.New().String(), FormID: "", ReporterName: "田间管理员小王",
				ReportTime: now, FieldNotes: "葡萄霜霉病严重发生，叶片背面白色霉层明显",
			},
			treatment: &model.TreatmentSection{
				ID: uuid.New().String(), FormID: "", AdvisorName: "农技员李老师",
				AdviceTime: now, TreatmentAdvice: "建议使用甲霜灵锰锌或烯酰吗啉防治，7天后再喷一次",
			},
			recheck: &model.RecheckSection{
				ID: uuid.New().String(), FormID: "", RecheckerName: "田间管理员小王",
				RecheckTime: now, RecheckResult: "二次施药后病叶率仍达25%，防治效果不达标", IsPassed: false,
			},
			timelines: []model.TimelineEvent{
				{ID: uuid.New().String(), FormID: "", Action: "create", FromStatus: "", ToStatus: "pending_verify",
					Operator: "登记员小王", OperatorRole: "registrar", Comment: "[病虫害上报段] 提交病害报告", CreatedAt: now},
				{ID: uuid.New().String(), FormID: "", Action: "approve", FromStatus: "pending_verify", ToStatus: "pending_verify",
					Operator: "审核员李老师", OperatorRole: "reviewer", Comment: "[病虫害上报段] 通过", CreatedAt: now},
				{ID: uuid.New().String(), FormID: "", Action: "approve", FromStatus: "pending_verify", ToStatus: "pending_verify",
					Operator: "审核员李老师", OperatorRole: "reviewer", Comment: "[处置建议段] 通过", CreatedAt: now},
				{ID: uuid.New().String(), FormID: "", Action: "approve", FromStatus: "pending_verify", ToStatus: "verify_failed",
					Operator: "审核员李老师", OperatorRole: "reviewer", Comment: "[复查登记段] 复查未通过，核验失败", CreatedAt: now},
			},
			exceptions: []model.ExceptionRecord{
				{ID: uuid.New().String(), FormID: "", ExceptionType: "recheck_failed",
					Reason: "复查未通过：二次施药后病叶率仍达25%，需调整防治方案后重新复查", Operator: "审核员李老师", CreatedAt: now},
			},
		},
		{
			form: model.PestForm{
				ID: uuid.New().String(), Title: "柑橘园锈壁虱-已完成归档", Location: "南片区柑橘园",
				PestType: "insect", Description: "柑橘锈壁虱危害，果实出现黑皮果", Severity: "medium",
				Status: "archived", CurrentSection: "recheck", IsOverdue: false, OverdueDays: 0,
				HasException: false, ExceptionType: nil, CreatedBy: userIDs["registrar"],
				CreatedAt: now, UpdatedAt: now, Deadline: "2025-02-15",
			},
			report: model.ReportSection{
				ID: uuid.New().String(), FormID: "", ReporterName: "田间管理员小王",
				ReportTime: now, FieldNotes: "锈壁虱危害导致黑皮果，影响果实品质",
			},
			treatment: &model.TreatmentSection{
				ID: uuid.New().String(), FormID: "", AdvisorName: "农技员李老师",
				AdviceTime: now, TreatmentAdvice: "建议使用螺螨酯或浏阳霉素防治，注意保护天敌",
			},
			recheck: &model.RecheckSection{
				ID: uuid.New().String(), FormID: "", RecheckerName: "田间管理员小王",
				RecheckTime: now, RecheckResult: "防治效果良好，黑皮果比例下降", IsPassed: true,
			},
			timelines: []model.TimelineEvent{
				{ID: uuid.New().String(), FormID: "", Action: "create", FromStatus: "", ToStatus: "pending_verify",
					Operator: "登记员小王", OperatorRole: "registrar", Comment: "[病虫害上报段] 提交虫害报告", CreatedAt: now},
				{ID: uuid.New().String(), FormID: "", Action: "approve", FromStatus: "pending_verify", ToStatus: "pending_verify",
					Operator: "审核员李老师", OperatorRole: "reviewer", Comment: "[病虫害上报段] 通过", CreatedAt: now},
				{ID: uuid.New().String(), FormID: "", Action: "approve", FromStatus: "pending_verify", ToStatus: "pending_verify",
					Operator: "审核员李老师", OperatorRole: "reviewer", Comment: "[处置建议段] 通过", CreatedAt: now},
				{ID: uuid.New().String(), FormID: "", Action: "approve", FromStatus: "pending_verify", ToStatus: "verify_complete",
					Operator: "审核员李老师", OperatorRole: "reviewer", Comment: "[复查登记段] 通过，核验完成", CreatedAt: now},
				{ID: uuid.New().String(), FormID: "", Action: "archive", FromStatus: "verify_complete", ToStatus: "archived",
					Operator: "审批员张主任", OperatorRole: "approver", Comment: "复核归档完成", CreatedAt: now},
			},
			audits: []model.AuditNote{
				{ID: uuid.New().String(), FormID: "", Content: "流程规范，记录完整，同意归档",
					Author: "审批员张主任", AuthorRole: "approver", CreatedAt: now},
			},
		},
	}

	for i := range forms {
		sf := &forms[i]
		formID := sf.form.ID
		sf.report.FormID = formID
		if sf.treatment != nil {
			sf.treatment.FormID = formID
		}
		if sf.recheck != nil {
			sf.recheck.FormID = formID
		}
		for j := range sf.timelines {
			sf.timelines[j].FormID = formID
		}
		for j := range sf.audits {
			sf.audits[j].FormID = formID
		}
		for j := range sf.exceptions {
			sf.exceptions[j].FormID = formID
		}

		var exceptionType sql.NullString
		if sf.form.ExceptionType != nil {
			exceptionType = sql.NullString{String: *sf.form.ExceptionType, Valid: true}
		}

		_, err := tx.Exec(`INSERT INTO pest_forms (id, title, location, pest_type, description, severity, status, current_section, is_overdue, overdue_days, has_exception, exception_type, created_by, created_at, updated_at, deadline) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			sf.form.ID, sf.form.Title, sf.form.Location, sf.form.PestType, sf.form.Description, sf.form.Severity,
			sf.form.Status, sf.form.CurrentSection, boolToInt(sf.form.IsOverdue), sf.form.OverdueDays,
			boolToInt(sf.form.HasException), exceptionType, sf.form.CreatedBy, sf.form.CreatedAt, sf.form.UpdatedAt, sf.form.Deadline)
		if err != nil {
			return fmt.Errorf("插入表单失败: %w", err)
		}

		_, err = tx.Exec(`INSERT INTO report_sections (id, form_id, reporter_name, report_time, field_notes) VALUES (?, ?, ?, ?, ?)`,
			sf.report.ID, sf.report.FormID, sf.report.ReporterName, sf.report.ReportTime, sf.report.FieldNotes)
		if err != nil {
			return fmt.Errorf("插入报告段失败: %w", err)
		}

		if sf.treatment != nil {
			_, err = tx.Exec(`INSERT INTO treatment_sections (id, form_id, advisor_name, advice_time, treatment_advice) VALUES (?, ?, ?, ?, ?)`,
				sf.treatment.ID, sf.treatment.FormID, sf.treatment.AdvisorName, sf.treatment.AdviceTime, sf.treatment.TreatmentAdvice)
			if err != nil {
				return fmt.Errorf("插入防治段失败: %w", err)
			}
		}

		if sf.recheck != nil {
			_, err = tx.Exec(`INSERT INTO recheck_sections (id, form_id, rechecker_name, recheck_time, recheck_result, is_passed) VALUES (?, ?, ?, ?, ?, ?)`,
				sf.recheck.ID, sf.recheck.FormID, sf.recheck.RecheckerName, sf.recheck.RecheckTime, sf.recheck.RecheckResult, boolToInt(sf.recheck.IsPassed))
			if err != nil {
				return fmt.Errorf("插入复核段失败: %w", err)
			}
		}

		for _, t := range sf.timelines {
			_, err = tx.Exec(`INSERT INTO timeline_events (id, form_id, action, from_status, to_status, operator, operator_role, comment, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				t.ID, t.FormID, t.Action, t.FromStatus, t.ToStatus, t.Operator, t.OperatorRole, t.Comment, t.CreatedAt)
			if err != nil {
				return fmt.Errorf("插入时间线失败: %w", err)
			}
		}

		for _, a := range sf.audits {
			_, err = tx.Exec(`INSERT INTO audit_notes (id, form_id, content, author, author_role, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
				a.ID, a.FormID, a.Content, a.Author, a.AuthorRole, a.CreatedAt)
			if err != nil {
				return fmt.Errorf("插入审核备注失败: %w", err)
			}
		}

		for _, e := range sf.exceptions {
			_, err = tx.Exec(`INSERT INTO exception_records (id, form_id, exception_type, reason, operator, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
				e.ID, e.FormID, e.ExceptionType, e.Reason, e.Operator, e.CreatedAt)
			if err != nil {
				return fmt.Errorf("插入异常记录失败: %w", err)
			}
		}
	}

	return tx.Commit()
}

func strPtr(s string) *string {
	return &s
}

func boolToInt(b bool) int {
	if b {
		return 1
	}
	return 0
}

func intToBool(i int) bool {
	return i != 0
}

func (r *Repository) GetUserByUsername(username string) (*model.User, error) {
	u := &model.User{}
	err := r.DB.QueryRow("SELECT id, username, password_hash, role, name FROM users WHERE username = ?", username).
		Scan(&u.ID, &u.Username, &u.PasswordHash, &u.Role, &u.Name)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return u, nil
}

func (r *Repository) GetUserByID(id string) (*model.User, error) {
	u := &model.User{}
	err := r.DB.QueryRow("SELECT id, username, password_hash, role, name FROM users WHERE id = ?", id).
		Scan(&u.ID, &u.Username, &u.PasswordHash, &u.Role, &u.Name)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return u, nil
}

func (r *Repository) ListForms(role, userID, status string, page, size int) ([]model.PestForm, int, error) {
	var where string
	var args []interface{}

	switch role {
	case "registrar":
		where = "WHERE created_by = ?"
		args = append(args, userID)
	case "reviewer":
		if status != "" {
			where = "WHERE status = ?"
			args = append(args, status)
		} else {
			where = "WHERE status IN ('pending_verify', 'verify_failed', 'verify_complete')"
		}
	default:
		where = ""
	}

	if status != "" && role != "reviewer" {
		if where != "" {
			where += " AND status = ?"
		} else {
			where = "WHERE status = ?"
		}
		args = append(args, status)
	}

	var total int
	countSQL := "SELECT COUNT(*) FROM pest_forms " + where
	err := r.DB.QueryRow(countSQL, args...).Scan(&total)
	if err != nil {
		return nil, 0, err
	}

	offset := (page - 1) * size
	querySQL := "SELECT id, title, location, pest_type, description, severity, status, current_section, is_overdue, overdue_days, has_exception, exception_type, created_by, created_at, updated_at, deadline FROM pest_forms " + where + " ORDER BY created_at DESC LIMIT ? OFFSET ?"
	args = append(args, size, offset)

	rows, err := r.DB.Query(querySQL, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var forms []model.PestForm
	for rows.Next() {
		var f model.PestForm
		var exceptionType sql.NullString
		err := rows.Scan(&f.ID, &f.Title, &f.Location, &f.PestType, &f.Description, &f.Severity, &f.Status, &f.CurrentSection,
			&f.IsOverdue, &f.OverdueDays, &f.HasException, &exceptionType, &f.CreatedBy, &f.CreatedAt, &f.UpdatedAt, &f.Deadline)
		if err != nil {
			return nil, 0, err
		}
		if exceptionType.Valid {
			f.ExceptionType = &exceptionType.String
		}
		forms = append(forms, f)
	}
	return forms, total, nil
}

func (r *Repository) GetFormByID(id string) (*model.PestForm, error) {
	var f model.PestForm
	var exceptionType sql.NullString
	err := r.DB.QueryRow(`SELECT id, title, location, pest_type, description, severity, status, current_section, is_overdue, overdue_days, has_exception, exception_type, created_by, created_at, updated_at, deadline FROM pest_forms WHERE id = ?`, id).
		Scan(&f.ID, &f.Title, &f.Location, &f.PestType, &f.Description, &f.Severity, &f.Status, &f.CurrentSection,
			&f.IsOverdue, &f.OverdueDays, &f.HasException, &exceptionType, &f.CreatedBy, &f.CreatedAt, &f.UpdatedAt, &f.Deadline)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if exceptionType.Valid {
		f.ExceptionType = &exceptionType.String
	}

	f.Report = r.getReportSection(f.ID)
	f.Treatment = r.getTreatmentSection(f.ID)
	f.Recheck = r.getRecheckSection(f.ID)

	return &f, nil
}

func (r *Repository) getReportSection(formID string) *model.ReportSection {
	var s model.ReportSection
	err := r.DB.QueryRow("SELECT id, form_id, reporter_name, report_time, field_notes FROM report_sections WHERE form_id = ?", formID).
		Scan(&s.ID, &s.FormID, &s.ReporterName, &s.ReportTime, &s.FieldNotes)
	if err != nil {
		return nil
	}
	s.Attachments = r.getAttachments(formID, "report")
	return &s
}

func (r *Repository) getTreatmentSection(formID string) *model.TreatmentSection {
	var s model.TreatmentSection
	err := r.DB.QueryRow("SELECT id, form_id, advisor_name, advice_time, treatment_advice FROM treatment_sections WHERE form_id = ?", formID).
		Scan(&s.ID, &s.FormID, &s.AdvisorName, &s.AdviceTime, &s.TreatmentAdvice)
	if err != nil {
		return nil
	}
	s.Attachments = r.getAttachments(formID, "treatment")
	return &s
}

func (r *Repository) getRecheckSection(formID string) *model.RecheckSection {
	var s model.RecheckSection
	err := r.DB.QueryRow("SELECT id, form_id, rechecker_name, recheck_time, recheck_result, is_passed FROM recheck_sections WHERE form_id = ?", formID).
		Scan(&s.ID, &s.FormID, &s.RecheckerName, &s.RecheckTime, &s.RecheckResult, &s.IsPassed)
	if err != nil {
		return nil
	}
	s.Attachments = r.getAttachments(formID, "recheck")
	return &s
}

func (r *Repository) getAttachments(formID, section string) []model.Attachment {
	rows, err := r.DB.Query("SELECT id, form_id, section, filename, filepath, uploaded_at FROM attachments WHERE form_id = ? AND section = ?", formID, section)
	if err != nil {
		return nil
	}
	defer rows.Close()

	var atts []model.Attachment
	for rows.Next() {
		var a model.Attachment
		if err := rows.Scan(&a.ID, &a.FormID, &a.Section, &a.Filename, &a.Filepath, &a.UploadedAt); err != nil {
			continue
		}
		atts = append(atts, a)
	}
	return atts
}

func (r *Repository) CreateForm(tx *sql.Tx, f *model.PestForm) error {
	var exceptionType sql.NullString
	if f.ExceptionType != nil {
		exceptionType = sql.NullString{String: *f.ExceptionType, Valid: true}
	}
	_, err := tx.Exec(`INSERT INTO pest_forms (id, title, location, pest_type, description, severity, status, current_section, is_overdue, overdue_days, has_exception, exception_type, created_by, created_at, updated_at, deadline) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		f.ID, f.Title, f.Location, f.PestType, f.Description, f.Severity, f.Status, f.CurrentSection,
		boolToInt(f.IsOverdue), f.OverdueDays, boolToInt(f.HasException), exceptionType,
		f.CreatedBy, f.CreatedAt, f.UpdatedAt, f.Deadline)
	return err
}

func (r *Repository) CreateReportSection(tx *sql.Tx, s *model.ReportSection) error {
	_, err := tx.Exec(`INSERT INTO report_sections (id, form_id, reporter_name, report_time, field_notes) VALUES (?, ?, ?, ?, ?)`,
		s.ID, s.FormID, s.ReporterName, s.ReportTime, s.FieldNotes)
	return err
}

func (r *Repository) CreateTreatmentSection(tx *sql.Tx, s *model.TreatmentSection) error {
	_, err := tx.Exec(`INSERT INTO treatment_sections (id, form_id, advisor_name, advice_time, treatment_advice) VALUES (?, ?, ?, ?, ?)`,
		s.ID, s.FormID, s.AdvisorName, s.AdviceTime, s.TreatmentAdvice)
	return err
}

func (r *Repository) CreateRecheckSection(tx *sql.Tx, s *model.RecheckSection) error {
	_, err := tx.Exec(`INSERT INTO recheck_sections (id, form_id, rechecker_name, recheck_time, recheck_result, is_passed) VALUES (?, ?, ?, ?, ?, ?)`,
		s.ID, s.FormID, s.RecheckerName, s.RecheckTime, s.RecheckResult, boolToInt(s.IsPassed))
	return err
}

func (r *Repository) CreateTimelineEvent(tx *sql.Tx, e *model.TimelineEvent) error {
	_, err := tx.Exec(`INSERT INTO timeline_events (id, form_id, action, from_status, to_status, operator, operator_role, comment, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		e.ID, e.FormID, e.Action, e.FromStatus, e.ToStatus, e.Operator, e.OperatorRole, e.Comment, e.CreatedAt)
	return err
}

func (r *Repository) CreateAuditNote(tx *sql.Tx, n *model.AuditNote) error {
	_, err := tx.Exec(`INSERT INTO audit_notes (id, form_id, content, author, author_role, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
		n.ID, n.FormID, n.Content, n.Author, n.AuthorRole, n.CreatedAt)
	return err
}

func (r *Repository) CreateSupplementRecord(tx *sql.Tx, s *model.SupplementRecord) error {
	_, err := tx.Exec(`INSERT INTO supplement_records (id, form_id, section, content, reason, operator, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
		s.ID, s.FormID, s.Section, s.Content, s.Reason, s.Operator, s.CreatedAt)
	return err
}

func (r *Repository) CreateExceptionRecord(tx *sql.Tx, e *model.ExceptionRecord) error {
	_, err := tx.Exec(`INSERT INTO exception_records (id, form_id, exception_type, reason, operator, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
		e.ID, e.FormID, e.ExceptionType, e.Reason, e.Operator, e.CreatedAt)
	return err
}

func (r *Repository) UpdateFormStatus(tx *sql.Tx, id, status, currentSection string, hasException bool, exceptionType *string) error {
	var excType sql.NullString
	if exceptionType != nil {
		excType = sql.NullString{String: *exceptionType, Valid: true}
	}
	_, err := tx.Exec(`UPDATE pest_forms SET status = ?, current_section = ?, has_exception = ?, exception_type = ?, updated_at = ? WHERE id = ?`,
		status, currentSection, boolToInt(hasException), excType, model.NowISO(), id)
	return err
}

func (r *Repository) UpdateReportSection(tx *sql.Tx, formID, fieldNotes string) error {
	_, err := tx.Exec(`UPDATE report_sections SET field_notes = ? WHERE form_id = ?`, fieldNotes, formID)
	return err
}

func (r *Repository) GetTimelineEvents(formID string) ([]model.TimelineEvent, error) {
	rows, err := r.DB.Query("SELECT id, form_id, action, from_status, to_status, operator, operator_role, comment, created_at FROM timeline_events WHERE form_id = ? ORDER BY created_at ASC", formID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var events []model.TimelineEvent
	for rows.Next() {
		var e model.TimelineEvent
		if err := rows.Scan(&e.ID, &e.FormID, &e.Action, &e.FromStatus, &e.ToStatus, &e.Operator, &e.OperatorRole, &e.Comment, &e.CreatedAt); err != nil {
			continue
		}
		events = append(events, e)
	}
	return events, nil
}

func (r *Repository) GetAuditNotes(formID string) ([]model.AuditNote, error) {
	rows, err := r.DB.Query("SELECT id, form_id, content, author, author_role, created_at FROM audit_notes WHERE form_id = ? ORDER BY created_at ASC", formID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var notes []model.AuditNote
	for rows.Next() {
		var n model.AuditNote
		if err := rows.Scan(&n.ID, &n.FormID, &n.Content, &n.Author, &n.AuthorRole, &n.CreatedAt); err != nil {
			continue
		}
		notes = append(notes, n)
	}
	return notes, nil
}

func (r *Repository) GetSupplementRecords(formID string) ([]model.SupplementRecord, error) {
	rows, err := r.DB.Query("SELECT id, form_id, section, content, reason, operator, created_at FROM supplement_records WHERE form_id = ? ORDER BY created_at ASC", formID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var records []model.SupplementRecord
	for rows.Next() {
		var s model.SupplementRecord
		if err := rows.Scan(&s.ID, &s.FormID, &s.Section, &s.Content, &s.Reason, &s.Operator, &s.CreatedAt); err != nil {
			continue
		}
		records = append(records, s)
	}
	return records, nil
}

func (r *Repository) GetExceptionRecords(formID string) ([]model.ExceptionRecord, error) {
	rows, err := r.DB.Query("SELECT id, form_id, exception_type, reason, operator, created_at FROM exception_records WHERE form_id = ? ORDER BY created_at ASC", formID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var records []model.ExceptionRecord
	for rows.Next() {
		var e model.ExceptionRecord
		if err := rows.Scan(&e.ID, &e.FormID, &e.ExceptionType, &e.Reason, &e.Operator, &e.CreatedAt); err != nil {
			continue
		}
		records = append(records, e)
	}
	return records, nil
}

func (r *Repository) BeginTx() (*sql.Tx, error) {
	return r.DB.Begin()
}
