package repository

import (
	"account-review-system/internal/model"
	"time"

	"gorm.io/gorm"
)

type UserRepository struct {
	db *gorm.DB
}

func NewUserRepository(db *gorm.DB) *UserRepository {
	return &UserRepository{db: db}
}

func (r *UserRepository) GetByUsername(username, password string) (*model.User, error) {
	var user model.User
	err := r.db.Where("username = ? AND password = ?", username, password).First(&user).Error
	if err != nil {
		return nil, err
	}
	return &user, nil
}

func (r *UserRepository) GetByUsernameOnly(username string) (*model.User, error) {
	var user model.User
	err := r.db.Where("username = ?", username).First(&user).Error
	if err != nil {
		return nil, err
	}
	return &user, nil
}

type ReviewRepository struct {
	db *gorm.DB
}

func NewReviewRepository(db *gorm.DB) *ReviewRepository {
	return &ReviewRepository{db: db}
}

func (r *ReviewRepository) List(status, priority, handler, exceptionTag string, page, pageSize int) ([]model.AccountReview, int64, error) {
	var reviews []model.AccountReview
	var total int64

	query := r.db.Model(&model.AccountReview{})

	if status != "" {
		query = query.Where("status = ?", status)
	}
	if priority != "" {
		query = query.Where("priority = ?", priority)
	}
	if handler != "" {
		query = query.Where("current_handler = ?", handler)
	}
	if exceptionTag != "" {
		query = query.Where("exception_tags LIKE ?", "%"+exceptionTag+"%")
	}

	query.Count(&total)

	offset := (page - 1) * pageSize
	err := query.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&reviews).Error

	return reviews, total, err
}

func (r *ReviewRepository) GetByID(id int) (*model.AccountReview, error) {
	var review model.AccountReview
	err := r.db.Where("id = ?", id).First(&review).Error
	if err != nil {
		return nil, err
	}
	return &review, nil
}

func (r *ReviewRepository) Create(review *model.AccountReview) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(review).Error; err != nil {
			return err
		}

		materials := &model.AccountMaterials{ReviewID: review.ID}
		if err := tx.Create(materials).Error; err != nil {
			return err
		}

		images := &model.ImageMaterials{ReviewID: review.ID}
		if err := tx.Create(images).Error; err != nil {
			return err
		}

		archive := &model.ReviewArchive{ReviewID: review.ID}
		if err := tx.Create(archive).Error; err != nil {
			return err
		}

		return nil
	})
}

func (r *ReviewRepository) UpdateStatus(id int, oldVersion int, status, rejectReason, exceptionTags string, newVersion int, currentHandler string) error {
	result := r.db.Model(&model.AccountReview{}).
		Where("id = ? AND version = ?", id, oldVersion).
		Updates(map[string]interface{}{
			"status":          status,
			"reject_reason":   rejectReason,
			"exception_tags":  exceptionTags,
			"version":         newVersion,
			"current_handler": currentHandler,
			"updated_at":      time.Now(),
		})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (r *ReviewRepository) UpdateExceptionTags(id int, exceptionTags string) error {
	return r.db.Model(&model.AccountReview{}).
		Where("id = ?", id).
		Updates(map[string]interface{}{
			"exception_tags": exceptionTags,
			"updated_at":     time.Now(),
		}).Error
}

func (r *ReviewRepository) UpdateAuditRemark(id int, remark string) error {
	return r.db.Model(&model.AccountReview{}).
		Where("id = ?", id).
		Updates(map[string]interface{}{
			"audit_remark": remark,
			"updated_at":   time.Now(),
		}).Error
}

func (r *ReviewRepository) GetMaterials(id int) (*model.AccountMaterials, error) {
	var materials model.AccountMaterials
	err := r.db.Where("review_id = ?", id).First(&materials).Error
	if err != nil {
		return nil, err
	}
	return &materials, nil
}

func (r *ReviewRepository) SaveMaterials(id int, data *model.AccountMaterials) error {
	return r.db.Model(&model.AccountMaterials{}).
		Where("review_id = ?", id).
		Updates(map[string]interface{}{
			"id_card_front":       data.IDCardFront,
			"id_card_back":        data.IDCardBack,
			"bank_card":           data.BankCard,
			"risk_assessment":     data.RiskAssessment,
			"account_application": data.AccountApplication,
			"updated_at":          time.Now(),
		}).Error
}

func (r *ReviewRepository) GetImages(id int) (*model.ImageMaterials, error) {
	var images model.ImageMaterials
	err := r.db.Where("review_id = ?", id).First(&images).Error
	if err != nil {
		return nil, err
	}
	return &images, nil
}

func (r *ReviewRepository) SaveImages(id int, data *model.ImageMaterials) error {
	return r.db.Model(&model.ImageMaterials{}).
		Where("review_id = ?", id).
		Updates(map[string]interface{}{
			"signature_photo":     data.SignaturePhoto,
			"scene_photo":         data.ScenePhoto,
			"id_card_hold_photo":  data.IDCardHoldPhoto,
			"bank_card_hold_photo": data.BankCardHoldPhoto,
			"updated_at":          time.Now(),
		}).Error
}

func (r *ReviewRepository) GetArchive(id int) (*model.ReviewArchive, error) {
	var archive model.ReviewArchive
	err := r.db.Where("review_id = ?", id).First(&archive).Error
	if err != nil {
		return nil, err
	}
	return &archive, nil
}

func (r *ReviewRepository) SaveArchive(id int, data *model.ReviewArchive) error {
	updates := map[string]interface{}{
		"review_opinion":   data.ReviewOpinion,
		"archive_status":   data.ArchiveStatus,
		"archive_number":   data.ArchiveNumber,
		"archive_location": data.ArchiveLocation,
		"updated_at":       time.Now(),
	}
	if data.Reviewer != "" {
		updates["reviewer"] = data.Reviewer
	}
	if data.ReviewTime != nil {
		updates["review_time"] = data.ReviewTime
	}
	return r.db.Model(&model.ReviewArchive{}).
		Where("review_id = ?", id).
		Updates(updates).Error
}

func (r *ReviewRepository) GetAttachments(id int) ([]model.Attachment, error) {
	var attachments []model.Attachment
	err := r.db.Where("review_id = ?", id).Order("created_at DESC").Find(&attachments).Error
	return attachments, err
}

func (r *ReviewRepository) UpdateStatusV2(id int, oldVersion int, updates map[string]interface{}) error {
	result := r.db.Model(&model.AccountReview{}).
		Where("id = ? AND version = ?", id, oldVersion).
		Updates(updates)
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (r *ReviewRepository) GetAuditLogs(id int) ([]model.AuditLog, error) {
	var logs []model.AuditLog
	err := r.db.Where("review_id = ?", id).Order("created_at ASC").Find(&logs).Error
	return logs, err
}

func (r *ReviewRepository) CreateAuditLog(log *model.AuditLog) error {
	return r.db.Create(log).Error
}

type BatchRepository struct {
	db *gorm.DB
}

func NewBatchRepository(db *gorm.DB) *BatchRepository {
	return &BatchRepository{db: db}
}

func (r *BatchRepository) Create(batch *model.BatchImport) error {
	return r.db.Create(batch).Error
}

func (r *BatchRepository) GetByID(id int) (*model.BatchImport, error) {
	var batch model.BatchImport
	err := r.db.Where("id = ?", id).First(&batch).Error
	if err != nil {
		return nil, err
	}
	return &batch, nil
}

func (r *BatchRepository) Update(batch *model.BatchImport) error {
	return r.db.Model(&model.BatchImport{}).
		Where("id = ?", batch.ID).
		Updates(map[string]interface{}{
			"success_count": batch.SuccessCount,
			"fail_count":    batch.FailCount,
			"status":        batch.Status,
			"fail_details":  batch.FailDetails,
			"updated_at":    time.Now(),
		}).Error
}

type AuditRepository struct {
	db *gorm.DB
}

func NewAuditRepository(db *gorm.DB) *AuditRepository {
	return &AuditRepository{db: db}
}

func (r *AuditRepository) GetStats() (total, pending, processing, closed int64, err error) {
	r.db.Model(&model.AccountReview{}).Count(&total)
	r.db.Model(&model.AccountReview{}).Where("status = ?", "pending").Count(&pending)
	r.db.Model(&model.AccountReview{}).Where("status = ?", "processing").Count(&processing)
	r.db.Model(&model.AccountReview{}).Where("status = ?", "closed").Count(&closed)
	return
}

func (r *AuditRepository) CountByExceptionTag(tag string) (int64, error) {
	var count int64
	err := r.db.Model(&model.AccountReview{}).
		Where("exception_tags LIKE ?", "%"+tag+"%").
		Count(&count).Error
	return count, err
}

func (r *AuditRepository) GetLogs(operator, startTime, endTime string, page, pageSize int) ([]model.AuditLog, int64, error) {
	var logs []model.AuditLog
	var total int64

	query := r.db.Model(&model.AuditLog{})

	if operator != "" {
		query = query.Where("operator = ?", operator)
	}
	if startTime != "" {
		query = query.Where("created_at >= ?", startTime)
	}
	if endTime != "" {
		query = query.Where("created_at <= ?", endTime)
	}

	query.Count(&total)

	offset := (page - 1) * pageSize
	err := query.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&logs).Error

	return logs, total, err
}

func (r *AuditRepository) GetReviewByID(id int) (*model.AccountReview, error) {
	var review model.AccountReview
	err := r.db.Where("id = ?", id).First(&review).Error
	if err != nil {
		return nil, err
	}
	return &review, nil
}
