package utils

import (
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"freight-backend/config"
	"freight-backend/models"

	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
)

type Claims struct {
	UserID   uint        `json:"userId"`
	Username string      `json:"username"`
	RealName string      `json:"realName"`
	Role     models.Role `json:"role"`
	jwt.RegisteredClaims
}

func HashPassword(password string) (string, error) {
	bytes, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	return string(bytes), err
}

func CheckPasswordHash(password, hash string) bool {
	err := bcrypt.CompareHashAndPassword([]byte(hash), []byte(password))
	return err == nil
}

func GenerateToken(user *models.User, secret string) (string, error) {
	claims := Claims{
		UserID:   user.ID,
		Username: user.Username,
		RealName: user.RealName,
		Role:     user.Role,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(24 * time.Hour)),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
			Issuer:    "freight-backend",
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString([]byte(secret))
}

func ParseToken(tokenStr string, secret string) (*Claims, error) {
	token, err := jwt.ParseWithClaims(tokenStr, &Claims{}, func(token *jwt.Token) (interface{}, error) {
		if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("unexpected signing method: %v", token.Header["alg"])
		}
		return []byte(secret), nil
	})

	if err != nil {
		return nil, err
	}

	if claims, ok := token.Claims.(*Claims); ok && token.Valid {
		return claims, nil
	}

	return nil, errors.New("invalid token")
}

func GetRoleName(role models.Role) string {
	switch role {
	case models.RoleCustomerService:
		return "客服专员"
	case models.RoleDispatcher:
		return "调度主管"
	case models.RoleOperationsMgr:
		return "运营经理"
	default:
		return string(role)
	}
}

func GenerateOrderNo() string {
	now := time.Now()
	return fmt.Sprintf("TR%s%06d", now.Format("20060102"), now.UnixNano()%1000000)
}

func GenerateBatchNo() string {
	now := time.Now()
	return fmt.Sprintf("BATCH%s%04d", now.Format("200601021504"), now.UnixNano()%10000)
}

func DiffFieldsJSON(prev, curr interface{}) string {
	prevBytes, _ := json.Marshal(prev)
	currBytes, _ := json.Marshal(curr)
	var prevMap, currMap map[string]interface{}
	json.Unmarshal(prevBytes, &prevMap)
	json.Unmarshal(currBytes, &currMap)

	changes := map[string]map[string]interface{}{}
	for k, v := range currMap {
		if pv, ok := prevMap[k]; ok {
			pvStr := fmt.Sprintf("%v", pv)
			cvStr := fmt.Sprintf("%v", v)
			if pvStr != cvStr {
				changes[k] = map[string]interface{}{
					"before": pv,
					"after":  v,
				}
			}
		}
	}
	result, _ := json.Marshal(changes)
	return string(result)
}

func GetConfig() *config.Config {
	return config.Load()
}

func GetNextHandlerUsername(action, currentRole string) string {
	switch action {
	case "submit_review":
		return "diaodu01"
	case "submit_archive":
		return "yunying01"
	case "confirm_archive":
		return "kefu01"
	case "reject":
		return "kefu01"
	case "reopen":
		return "diaodu01"
	case "batch_submit_review":
		return "diaodu01"
	case "batch_confirm_archive":
		return "kefu01"
	default:
		return "kefu01"
	}
}
