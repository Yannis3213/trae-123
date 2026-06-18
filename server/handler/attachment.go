package handler

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"time"

	"guide-dispatch-server/model"
	"guide-dispatch-server/service"

	"github.com/go-chi/chi/v5"
)

type AttachmentHandler struct {
	svc        *service.Service
	uploadDir  string
}

func NewAttachmentHandler(svc *service.Service, uploadDir string) *AttachmentHandler {
	os.MkdirAll(uploadDir, 0755)
	return &AttachmentHandler{svc: svc, uploadDir: uploadDir}
}

func (h *AttachmentHandler) UploadAttachment(w http.ResponseWriter, r *http.Request) {
	claims, ok := r.Context().Value("claims").(*model.Claims)
	if !ok {
		http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
		return
	}

	idStr := chi.URLParam(r, "id")
	dispatchID, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		http.Error(w, `{"error":"invalid id"}`, http.StatusBadRequest)
		return
	}

	if err := r.ParseMultipartForm(32 << 20); err != nil {
		http.Error(w, `{"error":"failed to parse multipart form"}`, http.StatusBadRequest)
		return
	}

	file, header, err := r.FormFile("file")
	if err != nil {
		http.Error(w, `{"error":"failed to get file"}`, http.StatusBadRequest)
		return
	}
	defer file.Close()

	ext := filepath.Ext(header.Filename)
	fileName := fmt.Sprintf("%d_%d%s", dispatchID, time.Now().UnixNano(), ext)
	filePath := filepath.Join(h.uploadDir, fileName)

	dst, err := os.Create(filePath)
	if err != nil {
		http.Error(w, `{"error":"failed to create file"}`, http.StatusInternalServerError)
		return
	}
	defer dst.Close()

	written, err := io.Copy(dst, file)
	if err != nil {
		http.Error(w, `{"error":"failed to save file"}`, http.StatusInternalServerError)
		return
	}

	attachment, err := h.svc.CreateAttachment(dispatchID, header.Filename, filePath, written, claims.UserID)
	if err != nil {
		os.Remove(filePath)
		http.Error(w, `{"error":"failed to create attachment record"}`, http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(attachment)
}
