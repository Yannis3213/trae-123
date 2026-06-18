import { useState, useEffect } from "react";

interface CorrectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (correctionNote: string, remark?: string) => void;
  initialNote?: string;
  initialRemark?: string;
  ticketNo?: string;
  isSubmitting?: boolean;
  errorMessage?: string | null;
}

export function CorrectionModal({
  isOpen,
  onClose,
  onSubmit,
  initialNote = "",
  initialRemark = "",
  ticketNo,
  isSubmitting = false,
  errorMessage = null,
}: CorrectionModalProps) {
  const [correctionNote, setCorrectionNote] = useState(initialNote);
  const [remark, setRemark] = useState(initialRemark);

  useEffect(() => {
    setCorrectionNote(initialNote);
    setRemark(initialRemark);
  }, [initialNote, initialRemark, isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(correctionNote, remark || undefined);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex items-center justify-center min-h-screen px-4 pt-4 pb-20 text-center sm:p-0">
        <div
          className="fixed inset-0 bg-gray-500 bg-opacity-75 transition-opacity"
          onClick={onClose}
        />

        <div className="relative inline-block w-full max-w-md p-6 my-8 text-left align-middle bg-white rounded-lg shadow-xl transform transition-all">
          <div className="mb-4">
            <h3 className="text-lg font-semibold text-gray-900">
              补录信息
              {ticketNo && <span className="text-sm font-normal text-gray-500 ml-2">{ticketNo}</span>}
            </h3>
          </div>

          <form onSubmit={handleSubmit}>
            {errorMessage && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md">
                <p className="text-sm text-red-600">{errorMessage}</p>
              </div>
            )}

            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                补正备注 <span className="text-red-500">*</span>
              </label>
              <textarea
                value={correctionNote}
                onChange={(e) => setCorrectionNote(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                rows={3}
                placeholder="请输入补正说明..."
                required
                disabled={isSubmitting}
              />
            </div>

            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                审核备注
              </label>
              <textarea
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                rows={2}
                placeholder="可选，输入审核备注..."
                disabled={isSubmitting}
              />
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
              >
                {isSubmitting ? "提交中..." : "提交补正"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export default CorrectionModal;
