import { useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Clock, AlertTriangle, MessageSquare } from 'lucide-react';
import { useDeclarationStore } from '@/store/declarationStore';
import { STATUS_MAP } from '@/lib/constants';
import { cn } from '@/lib/utils';

export default function AuditTrail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const declId = id || '';
  const { auditData, currentDetail, fetchAudit, fetchDetail } = useDeclarationStore();

  useEffect(() => {
    if (declId) {
      fetchAudit(declId as any);
      fetchDetail(declId as any);
    }
  }, [declId]);

  const records = auditData?.process_records || [];
  const notes = auditData?.audit_notes || [];
  const exceptions = auditData?.exception_reasons || [];

  const allEvents = [
    ...records.map((r) => ({ type: 'record' as const, data: r, time: r.created_at })),
    ...notes.map((n) => ({ type: 'note' as const, data: n, time: n.created_at })),
    ...exceptions.map((e) => ({ type: 'exception' as const, data: e, time: (e as any).recorded_at || (e as any).created_at })),
  ].sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-1 text-gray-500 hover:text-primary mb-4"
      >
        <ArrowLeft className="w-4 h-4" />
        返回
      </button>

      <h2 className="text-2xl font-bold text-primary mb-2">
        审计追踪 - {currentDetail?.serial_no || id}
      </h2>
      {currentDetail && (
        <p className="text-gray-500 mb-6">{currentDetail.title}</p>
      )}

      {allEvents.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <Clock className="w-12 h-12 mx-auto mb-3" />
          <p>暂无审计记录</p>
        </div>
      ) : (
        <div className="relative pl-8">
          <div className="absolute left-3 top-0 bottom-0 w-0.5 bg-gray-200" />
          <div className="space-y-6">
            {allEvents.map((event, idx) => (
              <div key={idx} className="relative">
                <div
                  className={cn(
                    'absolute -left-5 w-4 h-4 rounded-full border-2 border-white',
                    event.type === 'record' && 'bg-primary',
                    event.type === 'note' && 'bg-blue-500',
                    event.type === 'exception' && 'bg-red-500'
                  )}
                />

                {event.type === 'record' && (
                  <div className="card">
                    <div className="flex items-center gap-2 mb-2">
                      <Clock className="w-4 h-4 text-primary" />
                      <span className="font-medium text-primary">{event.data.operator_name}</span>
                      <span className="text-gray-400 text-xs">{event.data.created_at}</span>
                    </div>
                    <p className="text-sm text-gray-700">
                      {STATUS_MAP[event.data.from_status] || event.data.from_status}
                      <span className="mx-2">→</span>
                      {STATUS_MAP[event.data.to_status] || event.data.to_status}
                    </p>
                    <p className="text-sm text-gray-500">{event.data.action}</p>
                    {event.data.remark && (
                      <p className="text-sm text-gray-400 mt-1 italic">"{event.data.remark}"</p>
                    )}
                  </div>
                )}

                {event.type === 'note' && (
                  <div className="bg-blue-50 border border-blue-100 rounded-lg p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <MessageSquare className="w-4 h-4 text-blue-500" />
                      <span className="font-medium text-blue-800">{event.data.author_name}</span>
                      <span className="text-blue-400 text-xs">{event.data.created_at}</span>
                    </div>
                    <p className="text-sm text-blue-700">{event.data.content}</p>
                  </div>
                )}

                {event.type === 'exception' && (
                  <div className="bg-red-50 border border-red-100 rounded-lg p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <AlertTriangle className="w-4 h-4 text-red-500" />
                      <span className="font-medium text-red-800">{(event.data as any).recorder_name || (event.data as any).operator_name}</span>
                      <span className="text-red-400 text-xs">{(event.data as any).recorded_at || (event.data as any).created_at}</span>
                    </div>
                    <p className="text-sm text-red-700">{event.data.reason}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
