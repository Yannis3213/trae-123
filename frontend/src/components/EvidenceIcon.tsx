import { FileText, Car, PenTool, File } from 'lucide-react';
import { EvidenceType, EVIDENCE_TYPE_LABELS } from '../types';

interface EvidenceIconProps {
  type: EvidenceType;
  showLabel?: boolean;
}

export function EvidenceIcon({ type, showLabel = false }: EvidenceIconProps) {
  const icons: Record<EvidenceType, React.ReactNode> = {
    id_card: <FileText className="w-4 h-4" />,
    driving_license: <Car className="w-4 h-4" />,
    signature: <PenTool className="w-4 h-4" />,
    other: <File className="w-4 h-4" />,
  };

  return (
    <div className="inline-flex items-center gap-1">
      <span className="text-primary-600">{icons[type]}</span>
      {showLabel && <span className="text-xs text-gray-600">{EVIDENCE_TYPE_LABELS[type]}</span>}
    </div>
  );
}
