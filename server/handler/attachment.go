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
		model.WriteJSONError(w, model.NewAuthErrorResponse("unauthorized"))
		return
	}

	idStr := chi.URLParam(r, "id")
	dispatchID, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		model.WriteJSONError(w, model.NewBusinessErrorResponse("invalid id"))
		return
	}

	if err := r.ParseMultipartForm(32 << 20); err != nil {
		model.WriteJSONError(w, model.NewBusinessErrorResponse("failed to parse multipart form"))
		return
	}

	file, header, err := r.FormFile("file")
	if err != nil {
		model.WriteJSONError(w, model.NewBusinessErrorResponse("failed to get file"))
		return
	}
	defer file.Close()

	ext := filepath.Ext(header.Filename)
	fileName := fmt.Sprintf("%d_%d%s", dispatchID, time.Now().UnixNano(), ext)
	filePath := filepath.Join(h.uploadDir, fileName)

	dst, err := os.Create(filePath)
	if err != nil {
		model.WriteJSONError(w, model.NewInternalErrorResponse("failed to create file"))
		return
	}
	defer dst.Close()

	written, err := io.Copy(dst, file)
	if err != nil {
		model.WriteJSONError(w, model.NewInternalErrorResponse("failed to save file"))
		return
	}

	attachment, err := h.svc.CreateAttachment(dispatchID, header.Filename, filePath, written, claims.UserID)
	if err != nil {
		os.Remove(filePath)
		errMsg := err.Error()
		if strings.Contains(errMsg, "only ops_specialist") {
			model.WriteJSONError(w, model.NewPermissionErrorResponse(errMsg))
			return
		}
		if strings.Contains(errMsg, "only pending_correction") {
			model.WriteJSONError(w, model.NewStateConflictResponse(errMsg))
			return
		}
		if strings.Contains(errMsg, "no rows") || strings.Contains(errMsg, "not found") {
			model.WriteJSONError(w, model.NewNotFoundResponse(errMsg))
			return
		}
		model.WriteJSONError(w, model.NewInternalErrorResponse("failed to create attachment record"))
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(attachment)
}
