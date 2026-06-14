import { useState, useRef, useCallback, useEffect } from "react";
import type { UploadFile, EvidenceTypeConfig } from "~/utils/types";
import { EvidenceType } from "~/utils/constants";
import { formatFileSize, getEvidenceTypeName, evidenceTypeNameMap } from "~/utils/helpers";

interface EvidenceUploaderProps {
  evidenceTypes: EvidenceTypeConfig[];
  onUpload?: (files: UploadFile[]) => void;
  maxFiles?: number;
  maxSize?: number;
  disabled?: boolean;
}

const DEFAULT_EVIDENCE_TYPES: EvidenceTypeConfig[] = [
  { type: EvidenceType.ID_CARD, name: "身份证", required: true },
  { type: EvidenceType.DRIVER_LICENSE, name: "驾驶证", required: false },
  { type: EvidenceType.VEHICLE_REGISTRATION, name: "行驶证", required: false },
  { type: EvidenceType.VISIT_FORM, name: "来访单", required: true },
  { type: EvidenceType.SECURITY_CHECK, name: "安检记录", required: false },
  { type: EvidenceType.OTHER, name: "其他", required: false },
];

export function EvidenceUploader({
  evidenceTypes = DEFAULT_EVIDENCE_TYPES,
  onUpload,
  maxFiles = 10,
  maxSize = 10 * 1024 * 1024,
  disabled = false,
}: EvidenceUploaderProps) {
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const generateId = () => Math.random().toString(36).substring(2, 9);

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) setIsDragging(true);
  }, [disabled]);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled) return;

    const droppedFiles = Array.from(e.dataTransfer.files);
    processFiles(droppedFiles);
  }, [disabled, maxFiles, maxSize]);

  const processFiles = (fileList: File[]) => {
    if (files.length + fileList.length > maxFiles) {
      alert(`最多只能上传 ${maxFiles} 个文件`);
      return;
    }

    const newFiles: UploadFile[] = fileList.map((file) => {
      const uploadFile: UploadFile = {
        id: generateId(),
        file,
        name: file.name,
        size: file.size,
        type: file.type,
        evidence_type: EvidenceType.OTHER,
        progress: 0,
        status: "pending",
      };

      if (file.type.startsWith("image/")) {
        uploadFile.preview = URL.createObjectURL(file);
      }

      return uploadFile;
    });

    setFiles((prev) => [...prev, ...newFiles]);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      processFiles(Array.from(e.target.files));
    }
  };

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const updateEvidenceType = (id: string, type: string) => {
    setFiles((prev) =>
      prev.map((f) => (f.id === id ? { ...f, evidence_type: type } : f))
    );
  };

  const simulateUpload = async (file: UploadFile) => {
    return new Promise<UploadFile>((resolve) => {
      setFiles((prev) =>
        prev.map((f) => (f.id === file.id ? { ...f, status: "uploading" as const, progress: 0 } : f))
      );

      let progress = 0;
      const interval = setInterval(() => {
        progress += Math.random() * 30;
        if (progress >= 100) {
          progress = 100;
          clearInterval(interval);
          const updatedFile = { ...file, status: "success" as const, progress: 100 };
          setFiles((prev) =>
            prev.map((f) => (f.id === file.id ? updatedFile : f))
          );
          resolve(updatedFile);
        } else {
          setFiles((prev) =>
            prev.map((f) => (f.id === file.id ? { ...f, progress } : f))
          );
        }
      }, 200);
    });
  };

  const handleUpload = async () => {
    const pendingFiles = files.filter((f) => f.status === "pending");
    const uploadedFiles = await Promise.all(pendingFiles.map(simulateUpload));
    onUpload?.(uploadedFiles);
  };

  const uploadedCount = files.filter((f) => f.status === "success").length;
  const requiredTypes = evidenceTypes.filter((t) => t.required);
  const uploadedRequiredTypes = new Set(
    files.filter((f) => f.status === "success").map((f) => f.evidence_type)
  );
  const completedRequiredCount = requiredTypes.filter((t) =>
    uploadedRequiredTypes.has(t.type)
  ).length;

  useEffect(() => {
    return () => {
      files.forEach((f) => {
        if (f.preview) URL.revokeObjectURL(f.preview);
      });
    };
  }, [files]);

  const getStatusIcon = (status: UploadFile["status"]) => {
    switch (status) {
      case "success":
        return (
          <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        );
      case "uploading":
        return (
          <svg className="w-5 h-5 text-primary-500 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        );
      case "error":
        return (
          <svg className="w-5 h-5 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        );
      default:
        return (
          <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
          </svg>
        );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <span className="text-sm text-gray-500">
            上传进度：
            <span className="font-medium text-gray-900">{uploadedCount}/{files.length}</span>
          </span>
          <span className="text-sm text-gray-500">
            必填材料：
            <span className={`font-medium ${completedRequiredCount === requiredTypes.length ? 'text-green-600' : 'text-orange-600'}`}>
              {completedRequiredCount}/{requiredTypes.length}
            </span>
          </span>
        </div>
        {files.some((f) => f.status === "pending") && (
          <button
            onClick={handleUpload}
            disabled={disabled}
            className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors text-sm font-medium"
          >
            开始上传
          </button>
        )}
      </div>

      <div
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        onClick={() => !disabled && fileInputRef.current?.click()}
        className={`relative border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
          isDragging
            ? "border-primary-500 bg-primary-50"
            : disabled
            ? "border-gray-200 bg-gray-50 cursor-not-allowed"
            : "border-gray-300 hover:border-primary-400 hover:bg-gray-50"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={handleFileSelect}
          className="hidden"
          disabled={disabled}
        />
        <div className="flex flex-col items-center gap-3">
          <div className={`w-16 h-16 rounded-full flex items-center justify-center ${isDragging ? 'bg-primary-100' : 'bg-gray-100'}`}>
            <svg className={`w-8 h-8 ${isDragging ? 'text-primary-600' : 'text-gray-400'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-medium text-gray-900">
              {isDragging ? "松开鼠标上传文件" : "拖拽文件到此处，或点击选择文件"}
            </p>
            <p className="text-xs text-gray-500 mt-1">
              支持图片、PDF等格式，单个文件不超过 {maxSize / 1024 / 1024}MB
            </p>
          </div>
        </div>
      </div>

      {files.length > 0 && (
        <div className="space-y-3">
          {files.map((file) => (
            <div
              key={file.id}
              className="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-4 hover:shadow-md transition-shadow"
            >
              {file.preview ? (
                <div className="w-16 h-16 rounded-lg overflow-hidden bg-gray-100 flex-shrink-0">
                  <img
                    src={file.preview}
                    alt={file.name}
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div className="w-16 h-16 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0">
                  <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
              )}

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <p className="text-sm font-medium text-gray-900 truncate">{file.name}</p>
                  {evidenceTypes.find((t) => t.type === file.evidence_type)?.required && (
                    <span className="text-red-500 text-xs">*</span>
                  )}
                </div>
                <div className="flex items-center gap-3 text-xs text-gray-500">
                  <span>{formatFileSize(file.size)}</span>
                  <span className="text-gray-300">|</span>
                  <span>{file.type || "未知类型"}</span>
                </div>

                {file.status === "uploading" && (
                  <div className="mt-2">
                    <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary-500 transition-all duration-200"
                        style={{ width: `${file.progress}%` }}
                      ></div>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">{Math.round(file.progress)}%</p>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3">
                <select
                  value={file.evidence_type}
                  onChange={(e) => updateEvidenceType(file.id, e.target.value)}
                  disabled={file.status !== "pending"}
                  className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent disabled:bg-gray-100"
                >
                  {evidenceTypes.map((type) => (
                    <option key={type.type} value={type.type}>
                      {type.name}
                      {type.required ? " *" : ""}
                    </option>
                  ))}
                </select>

                {getStatusIcon(file.status)}

                {file.status === "pending" && !disabled && (
                  <button
                    onClick={() => removeFile(file.id)}
                    className="p-1 text-gray-400 hover:text-red-500 transition-colors"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="bg-blue-50 rounded-lg p-3">
        <p className="text-xs text-blue-700 font-medium mb-2">材料说明：</p>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
          {evidenceTypes.map((type) => (
            <div key={type.type} className="flex items-center gap-1.5 text-xs">
              <span className={`w-2 h-2 rounded-full ${uploadedRequiredTypes.has(type.type) ? 'bg-green-500' : type.required ? 'bg-red-500' : 'bg-gray-300'}`}></span>
              <span className={type.required ? 'text-gray-900' : 'text-gray-600'}>
                {type.name}
              </span>
              {type.required && <span className="text-red-500">*</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
