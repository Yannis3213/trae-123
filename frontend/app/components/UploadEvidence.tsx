import { useState, useRef } from "react";
import { api, showToast } from "~/utils/api";
import type { EvidenceType } from "~/utils/types";

type UploadEvidenceProps = {
  recordId?: string | number;
  planId?: string | number;
  onSuccess?: () => void;
  evidenceType?: EvidenceType;
  type?: "plan" | "record" | "recheck";
};

export default function UploadEvidence({
  recordId,
  planId,
  onSuccess,
  evidenceType,
  type = "record",
}: UploadEvidenceProps) {
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    const maxSize = 50 * 1024 * 1024;
    if (file.size > maxSize) {
      showToast("文件大小不能超过 50MB", "error");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (recordId !== undefined) {
        formData.append("record_id", String(recordId));
      }
      if (planId !== undefined) {
        formData.append("plan_id", String(planId));
      }
      if (evidenceType) {
        formData.append("evidence_type", evidenceType);
      }
      if (type) {
        formData.append("type", type);
      }

      await api.uploadAttachment(formData);
      showToast("上传成功", "success");
      onSuccess?.();
    } catch (e: any) {
      showToast(e.message || "上传失败", "error");
    } finally {
      setUploading(false);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFile(file);
    }
  };

  return (
    <>
      <button
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        className="btn btn-primary inline-flex items-center gap-1.5"
      >
        {uploading ? (
          <>
            <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              ></circle>
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              ></path>
            </svg>
            上传中...
          </>
        ) : (
          <>
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
              />
            </svg>
            选择文件上传
          </>
        )}
      </button>

      <input
        ref={inputRef}
        type="file"
        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv"
        onChange={handleChange}
        className="hidden"
        disabled={uploading}
      />
    </>
  );
}
