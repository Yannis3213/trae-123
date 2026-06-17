import React from 'react';
import { Calendar, CheckCircle, XCircle, FileText } from 'lucide-react';
import { EvidenceSummary, EvidenceType, EVIDENCE_TYPE_LABELS } from '@/types';

interface EvidenceCardProps {
  type: EvidenceType;
  summary?: EvidenceSummary;
  onClick: () => void;
}

const TYPE_ICONS: Record<EvidenceType, React.ReactNode> = {
  schedule: <Calendar className="w-5 h-5" />,
  arrival: <CheckCircle className="w-5 h-5" />,
  no_show: <XCircle className="w-5 h-5" />,
  other: <FileText className="w-5 h-5" />,
};

const TYPE_COLORS: Record<EvidenceType, string> = {
  schedule: 'bg-blue-50 text-blue-600 hover:bg-blue-100',
  arrival: 'bg-green-50 text-green-600 hover:bg-green-100',
  no_show: 'bg-orange-50 text-orange-600 hover:bg-orange-100',
  other: 'bg-gray-50 text-gray-600 hover:bg-gray-100',
};

export const EvidenceCard: React.FC<EvidenceCardProps> = ({ type, summary, onClick }) => {
  return (
    <div
      className={`card p-4 cursor-pointer ${TYPE_COLORS[type]} transition-all duration-200`}
      onClick={onClick}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          {TYPE_ICONS[type]}
          <div>
            <div className="font-medium text-sm">{EVIDENCE_TYPE_LABELS[type]}</div>
            <div className="text-xs opacity-75">
              {summary?.lastUpdated || '暂无更新'}
            </div>
          </div>
        </div>
        <div className="relative">
          <div className="w-8 h-8 rounded-full bg-white/50 flex items-center justify-center font-bold">
            {summary?.count || 0}
          </div>
          {summary?.hasRequired && (
            <div className="absolute -top-1 -right-1 w-3 h-3 bg-green-500 rounded-full border-2 border-white" />
          )}
        </div>
      </div>
    </div>
  );
};
