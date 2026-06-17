import { User, Phone, Calendar, Clock, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { TestDriveApplication } from '../types';
import { StatusBadge } from './StatusBadge';
import { EvidenceIcon } from './EvidenceIcon';

interface ApplicationCardProps {
  application: TestDriveApplication;
  selectable?: boolean;
  selected?: boolean;
  onSelect?: () => void;
  onClick?: () => void;
  showRectifyButton?: boolean;
  onRectify?: () => void;
}

export function ApplicationCard({
  application,
  selectable = false,
  selected = false,
  onSelect,
  onClick,
  showRectifyButton = false,
  onRectify,
}: ApplicationCardProps) {
  const hasMissingEvidence = application.exceptionReason?.includes('missing_evidence');
  const hasAllEvidence = application.evidences.length >= 2;

  return (
    <div
      className={`bg-white rounded-lg border shadow-sm p-4 transition-all duration-200 hover:shadow-md animate-fade-in cursor-pointer ${
        selected ? 'border-primary-500 ring-2 ring-primary-200' : 'border-gray-200'
      }`}
      onClick={onClick}
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          {selectable && (
            <input
              type="checkbox"
              checked={selected}
              onChange={(e) => {
                e.stopPropagation();
                onSelect?.();
              }}
              className="w-4 h-4 text-primary-600 rounded focus:ring-primary-500"
            />
          )}
          <div>
            <h4 className="font-semibold text-gray-900 flex items-center gap-1">
              <User className="w-4 h-4 text-primary-600" />
              {application.customerName}
            </h4>
            <p className="text-sm text-gray-500 flex items-center gap-1">
              <Phone className="w-3 h-3" />
              {application.phone}
            </p>
          </div>
        </div>
        <StatusBadge status={application.status} />
      </div>

      <div className="mb-3">
        <p className="text-sm font-medium text-gray-700">{application.carModel}</p>
        <p className="text-xs text-gray-500 flex items-center gap-2 mt-1">
          <Calendar className="w-3 h-3" />
          {application.testDriveDate}
          <Clock className="w-3 h-3 ml-2" />
          {application.testDriveTime}
        </p>
      </div>

      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <span className="text-gray-500">证据:</span>
          <div className="flex items-center gap-1">
            {application.evidences.map((e) => (
              <span key={e.id} title={e.name}>
                <EvidenceIcon type={e.type} />
              </span>
            ))}
            {hasAllEvidence ? (
              <CheckCircle2 className="w-4 h-4 text-success-500 ml-1" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-accent-500 ml-1" />
            )}
          </div>
        </div>

        {showRectifyButton && hasMissingEvidence && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onRectify?.();
            }}
            className="px-2 py-1 bg-accent-500 text-white text-xs rounded hover:bg-accent-600 transition-colors"
          >
            补正
          </button>
        )}
      </div>

      {application.exceptionReason && (
        <div className="mt-3 p-2 bg-red-50 border border-red-200 rounded text-xs text-red-700">
          <AlertTriangle className="w-3 h-3 inline mr-1" />
          {application.exceptionReason}
        </div>
      )}
    </div>
  );
}
