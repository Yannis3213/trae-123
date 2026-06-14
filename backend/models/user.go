package models

import (
	"time"

	"gorm.io/gorm"
)

type UserRole string

const (
	RoleCustomerService  UserRole = "customer_service"
	RoleQualitySupervisor UserRole = "quality_supervisor"
	RoleServiceManager    UserRole = "service_manager"
)

type User struct {
	ID       uint     `gorm:"primaryKey" json:"id"`
	Username string   `gorm:"uniqueIndex;size:50;not null" json:"username"`
	Password string   `gorm:"size:255;not null" json:"-"`
	Name     string   `gorm:"size:50;not null" json:"name"`
	Role     UserRole `gorm:"size:30;not null" json:"role"`
	Status   string   `gorm:"size:20;default:active" json:"status"`

	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}
