import useStore from '../store';

export default function BatchResultModal() {
  const { batchResults } = useStore();

  if (!batchResults) return null;

  const results = Array.isArray(batchResults) ? batchResults : batchResults.results || [];

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-lg mx-4">
        <div className="px-6 py-4 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900">批量处理结果</h3>
        </div>
        <div className="px-6 py-4 max-h-96 overflow-auto">
          {results.length === 0 ? (
            <p className="text-gray-500 text-center py-4">无处理结果</p>
          ) : (
            <ul className="space-y-2">
              {results.map((r, i) => (
                <li
                  key={i}
                  className={`flex items-start gap-3 p-3 rounded-lg ${
                    r.success ? 'bg-green-50' : 'bg-red-50'
                  }`}
                >
                  <span className={`text-lg ${r.success ? 'text-[#38a169]' : 'text-[#e53e3e]'}`}>
                    {r.success ? '✓' : '✗'}
                  </span>
                  <div className="flex-1">
                    <p className={`text-sm font-medium ${r.success ? 'text-[#38a169]' : 'text-[#e53e3e]'}`}>
                      {r.applicant_name || r.application_id}
                    </p>
                    {!r.success && r.reason && (
                      <p className="text-xs text-red-600 mt-0.5">{r.reason}</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="px-6 py-4 border-t border-gray-200 flex justify-end">
          <button
            onClick={() => useStore.setState({ batchResults: null })}
            className="px-4 py-2 bg-[#1a365d] text-white rounded-lg text-sm hover:bg-[#2a4a7f] transition-colors"
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}
