import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ChevronLeft, Upload } from 'lucide-react';
import useStore from '../store/useStore';
import type { ProcessingRecord } from '../../shared/types';
import { getAuditTrail } from '../api/client';

export default function AuditTrailPage() {
  const { id } = useParams<{ id: string }>();
  const [trail, setTrail] = useState<ProcessingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [recordNo, setRecordNo] = useState('');
  const currentRecord = useStore((s) => s.currentRecord);

  useEffect(() => {
    if (currentRecord && currentRecord.id === id) {
      setRecordNo(currentRecord.recordNo);
    }
  }, [currentRecord, id]);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    getAuditTrail(id)
      .then((data) => setTrail(data))
      .catch(() => setTrail([]))
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <Link
        to={`/records/${id}`}
        className="inline-flex items-center gap-1 text-gray-500 hover:text-gray-700 text-sm"
      >
        <ChevronLeft size={16} /> 返回记录详情
      </Link>

      <div className="flex items-center gap-3">
        <h2 className="text-xl font-bold text-gray-800">
          审计轨迹
          {recordNo && <span className="text-gray-500 font-normal ml-2">{recordNo}</span>}
        </h2>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-gray-400">加载中...</div>
      ) : trail.length === 0 ? (
        <div className="flex items-center justify-center py-20 text-gray-400">暂无处理记录</div>
      ) : (
        <div className="relative pl-8">
          <div className="absolute left-[13px] top-3 bottom-3 w-0.5 bg-gray-200" />
          <div className="space-y-6">
            {trail.map((pr) => (
              <div key={pr.id} className="relative">
                <div className="absolute -left-[19px] top-2 w-4 h-4 rounded-full bg-primary-600 border-3 border-white shadow-sm" />
                <div className="bg-white rounded-lg border border-gray-200 p-4">
                  <div className="flex items-center gap-2 text-sm mb-2 flex-wrap">
                    <span className="font-semibold text-gray-800">{pr.handlerName}</span>
                    <span className="px-2 py-0.5 rounded text-xs bg-primary-100 text-primary-700">
                      {pr.handlerRole}
                    </span>
                    <span className="px-2 py-0.5 rounded text-xs bg-blue-100 text-blue-700">
                      {pr.action}
                    </span>
                  </div>

                  {pr.opinion && (
                    <div className="text-sm text-gray-600 mb-1">
                      <span className="text-gray-500">意见：</span>{pr.opinion}
                    </div>
                  )}
                  {pr.auditNote && (
                    <div className="text-sm text-gray-600 mb-1">
                      <span className="text-gray-500">审核备注：</span>{pr.auditNote}
                    </div>
                  )}

                  {pr.attachments.length > 0 && (
                    <div className="mt-2 space-y-1">
                      <span className="text-xs text-gray-500">附件：</span>
                      {pr.attachments.map((a) => (
                        <div key={a.id} className="text-xs text-primary-600 flex items-center gap-1">
                          <Upload size={12} /> {a.fileName}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="text-xs text-gray-400 mt-2">
                    {new Date(pr.createdAt).toLocaleString('zh-CN')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
