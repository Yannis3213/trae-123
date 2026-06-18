package handler

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"guide-dispatch-server/model"
	"guide-dispatch-server/service"

	"github.com/go-chi/chi/v5"
)

var allowedExtensions = map[string]bool{
	".pdf": true, ".doc": true, ".docx": true,
	".xls": true, ".xlsx": true,
	".jpg": true, ".jpeg": true, ".png": true,
	".zip": true, ".rar": true,
}

const maxFileSize int64 = 10 << 20

type AttachmentHandler struct {
	svc       *service.Service
	uploadDir string
}

func NewAttachmentHandler(svc *service.Service, uploadDir string) *AttachmentHandler {
	os.MkdirAll(uploadDir, 0755)
	return &AttachmentHandler{svc: svc, uploadDir: uploadDir}
}

func (h *AttachmentHandler) UploadAttachment(w http.ResponseWriter, r *http.Request) {
	claims, ok := r.Context().Value("claims").(*model.Claims)
	if !ok {
		model.WriteJSONError(w, model.NewAuthErrorResponse("unauthorized"))
		return
	}

	idStr := chi.URLParam(r, "id")
	dispatchID, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		model.WriteJSONError(w, model.NewBusinessErrorResponse("invalid dispatch id"))
		return
	}

	if err := r.ParseMultipartForm(maxFileSize); err != nil {
		if strings.Contains(err.Error(), "request body too large") {
			model.WriteJSONError(w, model.NewValidationErrorResponse([]model.FieldError{
				{Field: "file", Message: "文件大小超过10MB限制"},
			}))
			h.svc.CreateAttachmentFailedTrail(dispatchID, claims.UserID, "文件大小超过10MB限制")
			return
		}
		model.WriteJSONError(w, model.NewBusinessErrorResponse("请求格式错误，请使用multipart/form-data上传"))
		h.svc.CreateAttachmentFailedTrail(dispatchID, claims.UserID, "请求解析失败")
		return
	}

	file, header, err := r.FormFile("file")
	if err != nil {
		model.WriteJSONError(w, model.NewValidationErrorResponse([]model.FieldError{
			{Field: "file", Message: "未选择文件"},
		}))
		h.svc.CreateAttachmentFailedTrail(dispatchID, claims.UserID, "未选择文件")
		return
	}
	defer file.Close()

	var fieldErrors []model.FieldError

	if strings.TrimSpace(header.Filename) == "" {
		fieldErrors = append(fieldErrors, model.FieldError{Field: "file", Message: "文件名不能为空"})
	}

	ext := strings.ToLower(filepath.Ext(header.Filename))
	if ext == "" {
		fieldErrors = append(fieldErrors, model.FieldError{Field: "file", Message: "文件缺少扩展名"})
	} else if !allowedExtensions[ext] {
		allowed := make([]string, 0, len(allowedExtensions))
		for k := range allowedExtensions {
			allowed = append(allowed, k)
		}
		fieldErrors = append(fieldErrors, model.FieldError{
			Field:   "file",
			Message: fmt.Sprintf("不支持的文件类型%s，允许：%s", ext, strings.Join(allowed, "/")),
		})
	}

	if header.Size > maxFileSize {
		fieldErrors = append(fieldErrors, model.FieldError{Field: "file", Message: "文件大小超过10MB限制"})
	}

	if len(fieldErrors) > 0 {
		model.WriteJSONError(w, model.NewValidationErrorResponse(fieldErrors))
		detail := "上传附件失败："
		for _, fe := range fieldErrors {
			detail += fe.Message + "；"
		}
		h.svc.CreateAttachmentFailedTrail(dispatchID, claims.UserID, detail)
		return
	}

	fileName := fmt.Sprintf("%d_%d%s", dispatchID, time.Now().UnixNano(), ext)
	filePath := filepath.Join(h.uploadDir, fileName)

	dst, err := os.Create(filePath)
	if err != nil {
		model.WriteJSONError(w, model.NewInternalErrorResponse("failed to create file"))
		h.svc.CreateAttachmentFailedTrail(dispatchID, claims.UserID, "服务器文件创建失败")
		return
	}
	defer dst.Close()

	written, err := io.Copy(dst, file)
	if err != nil {
		os.Remove(filePath)
		model.WriteJSONError(w, model.NewInternalErrorResponse("failed to save file"))
		h.svc.CreateAttachmentFailedTrail(dispatchID, claims.UserID, "服务器文件保存失败")
		return
	}

	attachment, err := h.svc.CreateAttachment(dispatchID, header.Filename, filePath, written, claims.UserID)
	if err != nil {
		os.Remove(filePath)
		errMsg := err.Error()
		if strings.Contains(errMsg, "only ops_specialist") {
			model.WriteJSONError(w, model.NewPermissionErrorResponse("仅计调专员可上传附件"))
			return
		}
		if strings.Contains(errMsg, "only pending_correction") {
			model.WriteJSONError(w, model.NewStateConflictResponse("仅待补正状态可上传附件"))
			return
		}
		if strings.Contains(errMsg, "no rows") || strings.Contains(errMsg, "not found") {
			model.WriteJSONError(w, model.NewNotFoundResponse("派单不存在"))
			return
		}
		model.WriteJSONError(w, model.NewInternalErrorResponse("附件记录创建失败"))
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(attachment)
}
