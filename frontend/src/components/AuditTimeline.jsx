import { User, Clock, ArrowRight, MessageSquare } from 'lucide-react';

const roleLabels = {
  registrar: '客诉整改登记员',
  supervisor: '客诉整改审核主管',
  manager: '电子元器件工厂复核负责人',
  material: '物料员',
  quality: '品质工程师',
  production: '生产经理',
};

const actionLabels = {
  create: '创建',
  submit: '提交',
  review: '审核',
  approve: '批准',
  reject: '驳回',
  update: '更新',
  assign: '分配',
  complete: '完成',
  archive: '归档',
};

const statusLabels = {
  pending_correction: '待补正',
  under_review: '复核中',
  pending_archive: '待归档',
  completed: '办结',
  draft: '草稿',
  rejected: '已驳回',
};

const statusColors = {
  pending_correction: 'bg-yellow-500',
  under_review: 'bg-blue-500',
  pending_archive: 'bg-purple-500',
  completed: 'bg-green-500',
  draft: 'bg-gray-500',
  rejected: 'bg-red-500',
};

export default function AuditTimeline({ logs = [] }) {
  if (!logs || logs.length === 0) {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-8 text-center">
        <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <Clock size={32} className="text-gray-400" />
        </div>
        <p className="text-gray-500">暂无操作记录</p>
      </div>
    );
  }

  const formatTime = (timeStr) => {
    if (!timeStr) return '';
    const date = new Date(timeStr);
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
      <h3 className="text-lg font-semibold text-gray-800 mb-6 flex items-center">
        <Clock size={20} className="text-primary-600 mr-2" />
        审计轨迹
      </h3>

      <div className="relative">
        {logs.map((log, index) => {
          const isLast = index === logs.length - 1;
          const dotColor = statusColors[log.new_status] || 'bg-primary-600';

          return (
            <div key={log.id || index} className="relative flex animate-fadeIn">
              <div className="flex flex-col items-center mr-4">
                <div
                  className={`timeline-dot ${dotColor} shadow-md z-10 flex-shrink-0`}
                />
                {!isLast && (
                  <div className="timeline-line flex-1 min-h-[60px]" />
                )}
              </div>

              <div className="flex-1 pb-6">
                <div className="bg-gray-50 rounded-lg p-4 hover:bg-gray-100 transition-colors">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center space-x-3">
                      <div className="w-8 h-8 bg-primary-100 rounded-full flex items-center justify-center">
                        <User size={14} className="text-primary-600" />
                      </div>
                      <div>
                        <div className="flex items-center space-x-2">
                          <span className="font-medium text-gray-800">
                            {log.operator || log.operatorName || '系统'}
                          </span>
                          <span className="text-xs text-gray-500 bg-white px-2 py-0.5 rounded border border-gray-200">
                            {roleLabels[log.operatorRole || log.operator_role] || log.operatorRole || log.operator_role || '系统'}
                          </span>
                        </div>
                        <div className="text-xs text-gray-400 flex items-center mt-0.5">
                          <Clock size={12} className="mr-1" />
                          {formatTime(log.createdAt || log.created_at || log.operationTime)}
                        </div>
                      </div>
                    </div>

                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-primary-100 text-primary-700">
                      {actionLabels[log.action] || log.action || '操作'}
                    </span>
                  </div>

                  {(log.oldStatus || log.old_status || log.newStatus || log.new_status) && (
                    <div className="flex items-center space-x-2 mb-2 text-sm">
                      {(log.oldStatus || log.old_status) && (
                        <span
                          className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium text-white ${
                            statusColors[log.oldStatus || log.old_status] || 'bg-gray-500'
                          }`}
                        >
                          {statusLabels[log.oldStatus || log.old_status] || log.oldStatus || log.old_status}
                        </span>
                      )}
                      {(log.oldStatus || log.old_status) && (log.newStatus || log.new_status) && (
                        <ArrowRight size={14} className="text-gray-400" />
                      )}
                      {(log.newStatus || log.new_status) && (
                        <span
                          className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium text-white ${
                            statusColors[log.newStatus || log.new_status] || 'bg-gray-500'
                          }`}
                        >
                          {statusLabels[log.newStatus || log.new_status] || log.newStatus || log.new_status}
                        </span>
                      )}
                    </div>
                  )}

                  {(log.remark || log.comment || log.description) && (
                    <div className="flex items-start space-x-2 text-sm text-gray-600 bg-white rounded p-3 border border-gray-200">
                      <MessageSquare size={14} className="text-gray-400 mt-0.5 flex-shrink-0" />
                      <span>{log.remark || log.comment || log.description}</span>
                    </div>
                  )}

                  {log.changes && Object.keys(log.changes).length > 0 && (
                    <div className="mt-3 text-xs text-gray-500 bg-white rounded p-3 border border-gray-100">
                      <div className="font-medium text-gray-600 mb-1">变更内容：</div>
                      <ul className="space-y-1">
                        {Object.entries(log.changes).map(([key, value]) => (
                          <li key={key} className="flex items-start">
                            <span className="text-gray-400 mr-2">•</span>
                            <span>
                              <span className="font-medium text-gray-600">{key}:</span>{' '}
                              {typeof value === 'object' ? (
                                <>
                                  <span className="text-red-500 line-through">
                                    {value.old}
                                  </span>
                                  <ArrowRight size={10} className="inline mx-1" />
                                  <span className="text-green-600">{value.new}</span>
                                </>
                              ) : (
                                <span>{value}</span>
                              )}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
