package handlers

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"spare-parts-system/middleware"

	"github.com/go-chi/chi/v5"
)

type AttachmentHandler struct {
	DB          *sql.DB
	UploadDir   string
}

func (h *AttachmentHandler) Upload(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r)
	if user == nil {
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]string{"error": "未认证"})
		return
	}

	requisitionID := chi.URLParam(r, "id")

	var exists int
	err := h.DB.QueryRow("SELECT 1 FROM spare_part_requisitions WHERE id = ?", requisitionID).Scan(&exists)
	if err != nil {
		w.WriteHeader(http.StatusNotFound)
		json.NewEncoder(w).Encode(map[string]string{"error": "领用单不存在"})
		return
	}

	err = r.ParseMultipartForm(32 << 20)
	if err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "解析上传文件失败"})
		return
	}

	file, handler, err := r.FormFile("file")
	if err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "未找到上传文件"})
		return
	}
	defer file.Close()

	if err := os.MkdirAll(h.UploadDir, 0755); err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "创建上传目录失败"})
		return
	}

	ext := filepath.Ext(handler.Filename)
	filename := fmt.Sprintf("%d_%d%s", time.Now().UnixNano(), user.ID, ext)
	filePath := filepath.Join(h.UploadDir, filename)

	dst, err := os.Create(filePath)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "保存文件失败"})
		return
	}
	defer dst.Close()

	if _, err := io.Copy(dst, file); err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "写入文件失败"})
		return
	}

	dbPath := "./uploads/" + filename
	_, err = h.DB.Exec(
		`INSERT INTO requisition_attachments (requisition_id, filename, file_path, uploaded_by) VALUES (?, ?, ?, ?)`,
		requisitionID, handler.Filename, dbPath, user.ID,
	)
	if err != nil {
		os.Remove(filePath)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "保存附件记录失败"})
		return
	}

	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(map[string]string{
		"message":  "上传成功",
		"filename": handler.Filename,
		"path":     dbPath,
	})
}

func (h *AttachmentHandler) List(w http.ResponseWriter, r *http.Request) {
	requisitionID := chi.URLParam(r, "id")

	rows, err := h.DB.Query(
		`SELECT id, requisition_id, filename, file_path, uploaded_by, uploaded_at
		FROM requisition_attachments WHERE requisition_id = ? ORDER BY uploaded_at DESC`,
		requisitionID,
	)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "查询附件列表失败"})
		return
	}
	defer rows.Close()

	var attachments []map[string]interface{}
	for rows.Next() {
		var id, requisitionID, uploadedBy int
		var filename, filePath string
		var uploadedAt time.Time
		err := rows.Scan(&id, &requisitionID, &filename, &filePath, &uploadedBy, &uploadedAt)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			json.NewEncoder(w).Encode(map[string]string{"error": "解析附件数据失败"})
			return
		}
		attachments = append(attachments, map[string]interface{}{
			"id":             id,
			"requisition_id": requisitionID,
			"filename":       filename,
			"file_path":      filePath,
			"uploaded_by":    uploadedBy,
			"uploaded_at":    uploadedAt,
		})
	}
	if attachments == nil {
		attachments = []map[string]interface{}{}
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(attachments)
}
