package services

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"water-workorder/internal/config"
	"water-workorder/internal/database"
	"water-workorder/internal/models"
)

type AuthService struct{}

func NewAuthService() *AuthService {
	return &AuthService{}
}

func (s *AuthService) Login(req *models.LoginRequest) (*models.LoginResponse, error) {
	var user models.User
	var passwordHash string

	err := database.DB.QueryRow(`
		SELECT id, username, name, role, password_hash FROM users WHERE username = ?
	`, req.Username).Scan(&user.ID, &user.Username, &user.Name, &user.Role, &passwordHash)

	if err != nil {
		if err == sql.ErrNoRows {
			return nil, errors.New("用户名或密码错误")
		}
		return nil, err
	}

	err = bcrypt.CompareHashAndPassword([]byte(passwordHash), []byte(req.Password))
	if err != nil {
		return nil, errors.New("用户名或密码错误")
	}

	user.RoleName = user.Role.Name()

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"id":       user.ID,
		"username": user.Username,
		"name":     user.Name,
		"role":     user.Role,
		"roleName": user.RoleName,
		"iat":      time.Now().Unix(),
		"exp":      time.Now().Add(time.Duration(config.AppConfig.JWTExpireHours) * time.Hour).Unix(),
	})

	tokenStr, err := token.SignedString([]byte(config.AppConfig.JWTSecret))
	if err != nil {
		return nil, err
	}

	return &models.LoginResponse{
		Token: tokenStr,
		User:  user,
	}, nil
}

func GetUserByID(id string) (*models.User, error) {
	var user models.User
	err := database.DB.QueryRow(`
		SELECT id, username, name, role FROM users WHERE id = ?
	`, id).Scan(&user.ID, &user.Username, &user.Name, &user.Role)

	if err != nil {
		if err == sql.ErrNoRows {
			return nil, nil
		}
		return nil, err
	}

	user.RoleName = user.Role.Name()
	return &user, nil
}

func GetUserNameByID(id string) string {
	if id == "" {
		return ""
	}
	var name string
	err := database.DB.QueryRow("SELECT name FROM users WHERE id = ?", id).Scan(&name)
	if err != nil {
		return ""
	}
	return name
}

func toJSON(v interface{}) string {
	if v == nil {
		return "[]"
	}
	b, err := json.Marshal(v)
	if err != nil {
		return "[]"
	}
	return string(b)
}

func fromJSON(s string, v interface{}) {
	if s == "" || s == "null" {
		return
	}
	json.Unmarshal([]byte(s), v)
}

func parseEvidence(s sql.NullString) []models.EvidenceItem {
	if !s.Valid || s.String == "" {
		return []models.EvidenceItem{}
	}
	var items []models.EvidenceItem
	fromJSON(s.String, &items)
	return items
}

func evidenceToJSON(items []models.EvidenceItem) string {
	if len(items) == 0 {
		return "[]"
	}
	return toJSON(items)
}

func newID() string {
	return uuid.New().String()
}

func checkEvidenceExists(evidence []models.EvidenceItem, requiredTypes []string) ([]string, bool) {
	missing := []string{}
	evidenceTypes := make(map[string]bool)
	for _, e := range evidence {
		evidenceTypes[e.Type] = true
	}
	for _, req := range requiredTypes {
		if !evidenceTypes[req] {
			missing = append(missing, req)
		}
	}
	return missing, len(missing) == 0
}

func canEditWorkOrder(wo *models.WorkOrder, user *models.User) bool {
	if wo.Status == models.StatusSynced {
		return false
	}
	switch user.Role {
	case models.RoleWindowStaff:
		return wo.Status == models.StatusPendingReview || wo.Status == models.StatusReturned
	case models.RoleMeterSupervisor:
		return wo.Status == models.StatusPendingReview || wo.Status == models.StatusReviewPassed
	case models.RoleBusinessManager:
		return wo.Status == models.StatusPendingReview || wo.Status == models.StatusReviewPassed
	}
	return false
}

func canApproveWorkOrder(wo *models.WorkOrder, user *models.User) bool {
	switch user.Role {
	case models.RoleMeterSupervisor:
		return wo.Status == models.StatusPendingReview
	case models.RoleBusinessManager:
		return wo.Status == models.StatusReviewPassed
	}
	return false
}

func canReturnWorkOrder(wo *models.WorkOrder, user *models.User) bool {
	switch user.Role {
	case models.RoleMeterSupervisor:
		return wo.Status == models.StatusPendingReview
	case models.RoleBusinessManager:
		return wo.Status == models.StatusReviewPassed
	}
	return false
}

func checkMaterialsComplete(wo *models.WorkOrder) (bool, []string) {
	missing := []string{}

	if wo.ReportVerified != 1 || len(wo.ReportEvidence) == 0 {
		missing = append(missing, "报漏报修")
	}
	if wo.DispatchVerified != 1 || len(wo.RepairEvidence) == 0 || wo.RepairContent == "" {
		missing = append(missing, "抢修派单")
	}
	if wo.VisitVerified != 1 || len(wo.VisitEvidence) == 0 || wo.VisitResult == "" {
		missing = append(missing, "用户回访")
	}

	return len(missing) == 0, missing
}

type execer interface {
	Exec(query string, args ...interface{}) (sql.Result, error)
}

func getExecer(tx *sql.Tx) execer {
	if tx != nil {
		return tx
	}
	return database.DB
}

func createProcessingRecord(tx *sql.Tx, woID string, action, module, fromStatus, toStatus string, user *models.User, evidenceCheck interface{}, remarks string) error {
	id := newID()
	evidenceJSON := "{}"
	if evidenceCheck != nil {
		evidenceJSON = toJSON(evidenceCheck)
	}
	_, err := getExecer(tx).Exec(`
		INSERT INTO processing_records (id, work_order_id, action, module, from_status, to_status, operator, operator_role, evidence_check, remarks)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, id, woID, action, module, fromStatus, toStatus, user.ID, user.Role, evidenceJSON, remarks)
	return err
}

func createException(tx *sql.Tx, woID, batchID string, exType models.ExceptionType, code, reason, module string, user *models.User) error {
	id := newID()
	handlerID := ""
	handlerRole := ""
	if user != nil {
		handlerID = user.ID
		handlerRole = string(user.Role)
	}
	_, err := getExecer(tx).Exec(`
		INSERT INTO exception_reasons (id, work_order_id, batch_id, exception_type, exception_code, reason, module, handler, handler_role)
		VALUES (?, NULLIF(?, ''), NULLIF(?, ''), ?, ?, ?, ?, NULLIF(?, ''), ?)
	`, id, woID, batchID, exType, code, reason, module, handlerID, handlerRole)
	return err
}

func createAuditNote(tx *sql.Tx, woID, note string, user *models.User) error {
	id := newID()
	_, err := getExecer(tx).Exec(`
		INSERT INTO audit_notes (id, work_order_id, note, operator, operator_role)
		VALUES (?, ?, ?, ?, ?)
	`, id, woID, note, user.ID, user.Role)
	return err
}

func createBatchAuditNote(tx *sql.Tx, batchID string, note string, user *models.User) error {
	id := newID()
	_, err := getExecer(tx).Exec(`
		INSERT INTO audit_notes (id, batch_id, note, operator, operator_role)
		VALUES (?, ?, ?, ?, ?)
	`, id, batchID, note, user.ID, user.Role)
	return err
}

func validateStatusTransition(currentStatus models.Status, targetStatus models.Status, user *models.User) error {
	validTransitions := map[models.Role]map[models.Status][]models.Status{
		models.RoleWindowStaff: {
			models.StatusReturned:       {models.StatusPendingReview},
			models.StatusPendingReview: {},
		},
		models.RoleMeterSupervisor: {
			models.StatusPendingReview: {models.StatusReviewPassed, models.StatusReturned},
		},
		models.RoleBusinessManager: {
			models.StatusReviewPassed: {models.StatusSynced, models.StatusReturned},
		},
	}

	roleTransitions, ok := validTransitions[user.Role]
	if !ok {
		return fmt.Errorf("角色%v无状态转换权限", user.Role.Name())
	}

	allowedTargets, ok := roleTransitions[currentStatus]
	if !ok {
		return fmt.Errorf("当前状态%v不允许转换", currentStatus.Name())
	}

	for _, allowed := range allowedTargets {
		if allowed == targetStatus {
			return nil
		}
	}

	return fmt.Errorf("无法从状态%v转换到%v", currentStatus.Name(), targetStatus.Name())
}
