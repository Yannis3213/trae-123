import { route } from 'preact-router';
import useStore from '../store';

const STATUS_MAP = {
  pending_review: { label: '待确认', color: 'text-blue-600', icon: '📋' },
  credit_checking: { label: '征信核查中', color: 'text-purple-600', icon: '🔍' },
  abnormal: { label: '异常', color: 'text-red-600', icon: '⚠' },
  returned: { label: '退回补正', color: 'text-orange-600', icon: '↩' },
  reviewed: { label: '已复查', color: 'text-green-600', icon: '✓' },
  pending_confirm: { label: '待确认放款', color: 'text-teal-600', icon: '📋' },
  disbursed: { label: '已放款', color: 'text-emerald-600', icon: '✅' },
};

const CARDS = [
  {
    key: 'loan',
    title: '贷款进件',
    icon: '📋',
    getStatus: (app) => app.status,
    getInfo: (app) => ({
      main: `¥${Number(app.loan_amount || 0).toLocaleString()}`,
      sub: app.loan_purpose || '',
    }),
  },
  {
    key: 'credit',
    title: '征信核查',
    icon: '🔍',
    getStatus: (app) => {
      const ec = app.evidence_credit;
      if (ec && ec.check_result) return 'reviewed';
      if (app.status === 'credit_checking') return 'credit_checking';
      return 'pending_review';
    },
    getInfo: (app) => {
      const ec = app.evidence_credit;
      return {
        main: ec && ec.credit_score ? `评分: ${ec.credit_score}` : '待核查',
        sub: ec && ec.check_result ? ec.check_result : '',
      };
    },
  },
  {
    key: 'disbursement',
    title: '放款确认',
    icon: '✅',
    getStatus: (app) => (app.status === 'disbursed' ? 'disbursed' : 'pending_review'),
    getInfo: (app) => ({
      main: app.status === 'disbursed' ? '已放款' : '待确认',
      sub: '',
    }),
  },
];

export default function EvidenceSidebar() {
  const { applications, selectedApp } = useStore();
  const displayApps = selectedApp ? [selectedApp] : applications.slice(0, 5);

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold text-gray-700 px-1">证据概览</h3>
      {displayApps.map((app) => (
        <div key={app.id} className="space-y-2">
          <div className="text-xs font-medium text-gray-500 px-1">{app.applicant_name}</div>
          {CARDS.map((card) => {
            const status = card.getStatus(app);
            const info = card.getInfo(app);
            const statusInfo = STATUS_MAP[status] || STATUS_MAP.pending_review;

            return (
              <div
                key={card.key}
                onClick={() => route(`/detail/${app.id}?tab=${card.key}`)}
                className="bg-white border border-gray-200 rounded-lg p-3 hover:border-[#1a365d] hover:shadow-sm transition-all cursor-pointer"
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-sm font-medium text-gray-800">
                    {card.icon} {card.title}
                  </span>
                  <span className={`text-xs font-medium ${statusInfo.color}`}>
                    {statusInfo.icon} {statusInfo.label}
                  </span>
                </div>
                <div className="text-xs text-gray-600">
                  <span className="font-medium">{info.main}</span>
                  {info.sub && <span className="ml-2 text-gray-400">{info.sub}</span>}
                </div>
              </div>
            );
          })}
        </div>
      ))}
      {displayApps.length === 0 && (
        <div className="text-center py-8 text-gray-400 text-sm">暂无数据</div>
      )}
    </div>
  );
}
