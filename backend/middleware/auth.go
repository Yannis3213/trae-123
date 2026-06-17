package middleware

import (
	"errors"
	"hotel-complaint-system/models"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"gorm.io/gorm"
)

type Claims struct {
	UserID   uint   `json:"user_id"`
	Username string `json:"username"`
	Role     string `json:"role"`
	jwt.RegisteredClaims
}

var (
	ErrUnauthorized = errors.New("未授权")
)

func AuthMiddleware(jwtSecret string) gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if authHeader == "" {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "缺少授权令牌"})
			c.Abort()
			return
		}

		parts := strings.SplitN(authHeader, " ", 2)
		if len(parts) != 2 || parts[0] != "Bearer" {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "授权令牌格式错误"})
			c.Abort()
			return
		}

		tokenStr := parts[1]
		claims := &Claims{}

		token, err := jwt.ParseWithClaims(tokenStr, claims, func(token *jwt.Token) (interface{}, error) {
			return []byte(jwtSecret), nil
		})

		if err != nil || !token.Valid {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "授权令牌无效或已过期"})
			c.Abort()
			return
		}

		c.Set("user_id", claims.UserID)
		c.Set("username", claims.Username)
		c.Set("role", claims.Role)

		c.Next()
	}
}

func GetCurrentUser(c *gin.Context) (uint, string, string) {
	userID, _ := c.Get("user_id")
	username, _ := c.Get("username")
	role, _ := c.Get("role")
	return userID.(uint), username.(string), role.(string)
}

func GenerateToken(userID uint, username, role, jwtSecret string) (string, error) {
	claims := Claims{
		UserID:   userID,
		Username: username,
		Role:     role,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(24 * time.Hour)),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString([]byte(jwtSecret))
}

func CheckRolePermission(currentRole string, requiredRoles ...string) bool {
	for _, r := range requiredRoles {
		if currentRole == r {
			return true
		}
	}
	return false
}

func DetermineCurrentRole(complaint *models.Complaint) string {
	if complaint.Status == models.StatusExceptionBack {
		return models.RoleRegistrar
	}

	switch complaint.CurrentPhase {
	case models.PhaseComplaint:
		if complaint.Status == models.StatusPendingSign {
			return models.RoleRegistrar
		}
		return models.RoleAuditor
	case models.PhaseRemedy:
		return models.RoleAuditor
	case models.PhaseReview:
		return models.RoleReviewer
	default:
		return models.RoleReviewer
	}
}

func DetermineRequiredActions(complaint *models.Complaint, userRole string) []string {
	actions := []string{}

	if complaint.Status == models.StatusExceptionBack {
		if userRole == models.RoleRegistrar {
			actions = append(actions, "correct")
		}
		return actions
	}

	attachmentPhases := map[string][]string{
		models.RoleRegistrar: {models.PhaseComplaint},
		models.RoleAuditor:   {models.PhaseComplaint, models.PhaseRemedy},
		models.RoleReviewer:  {models.PhaseRemedy, models.PhaseReview},
	}
	if complaint.Status != models.StatusPendingSign {
		if phases, ok := attachmentPhases[userRole]; ok && len(phases) > 0 {
			actions = append(actions, "add_attachment")
		}
	}

	switch complaint.CurrentPhase {
	case models.PhaseComplaint:
		if complaint.Status == models.StatusPendingSign && userRole == models.RoleRegistrar {
			actions = append(actions, "sign")
		}
		if complaint.Status == models.StatusSigned && userRole == models.RoleAuditor {
			actions = append(actions, "handle", "return")
		}
	case models.PhaseRemedy:
		if userRole == models.RoleAuditor {
			actions = append(actions, "handle")
		}
		if userRole == models.RoleReviewer && complaint.Status == models.StatusSigned {
			actions = append(actions, "review")
		}
	case models.PhaseReview:
		if userRole == models.RoleReviewer && complaint.Status == models.StatusSigned {
			actions = append(actions, "review", "archive")
		}
	}

	return actions
}

func ValidateStatusTransition(currentStatus, action string) (string, bool) {
	transitions := map[string]map[string]string{
		models.StatusPendingSign: {
			"sign": models.StatusSigned,
		},
		models.StatusSigned: {
			"return":  models.StatusExceptionBack,
			"handle":  models.StatusSigned,
			"review":  models.StatusSigned,
			"archive": models.StatusSigned,
		},
		models.StatusExceptionBack: {
			"correct": models.StatusSigned,
		},
	}

	if next, ok := transitions[currentStatus][action]; ok {
		return next, true
	}
	return "", false
}

func CheckRequiredAttachments(db *gorm.DB, complaintID uint, phase string) (bool, string) {
	var count int64
	db.Model(&models.Attachment{}).
		Where("complaint_id = ? AND phase = ?", complaintID, phase).
		Count(&count)

	if count == 0 {
		switch phase {
		case models.PhaseComplaint:
			return false, "缺少住客投诉阶段必要附件（投诉记录、客人信息确认材料）"
		case models.PhaseRemedy:
			return false, "缺少补救措施阶段必要附件（补救方案确认、客人满意确认单）"
		case models.PhaseReview:
			return false, "缺少经理复盘阶段必要附件（复盘报告、改进措施文档）"
		}
	}
	return true, ""
}
