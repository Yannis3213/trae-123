'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BatchResultItem } from '@/lib/types';

const ACTION_LABELS: Record<string, string> = {
  submit: '批量提交',
  return: '批量退回',
  archive: '批量归档',
  overdue_process: '逾期批量推进',
};

export default function BatchResultPage() {
  const searchParams = useSearchParams();
  const [results, setResults] = useState<BatchResultItem[]>([]);
  const [action, setAction] = useState('');

  useEffect(() => {
    const resultsParam = searchParams.get('results');
    const actionParam = searchParams.get('action');
    if (resultsParam) {
      try {
        const parsed = JSON.parse(decodeURIComponent(resultsParam));
        setResults(parsed);
      } catch (e) {
        console.error('Failed to parse batch results');
      }
    }
    if (actionParam) {
      setAction(actionParam);
    }
  }, [searchParams]);

  const successCount = results.filter(r => r.success).length;
  const failCount = results.filter(r => !r.success).length;

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Link href="/records">← 返回列表</Link>
          <h1 className="page-title" style={{ margin: 0 }}>
            {ACTION_LABELS[action] || '批量操作'}结果
          </h1>
        </div>
      </div>

      <div className="batch-summary">
        <div className="batch-summary-item">
          <div className="batch-summary-num" style={{ color: '#1890ff' }}>
            {results.length}
          </div>
          <div className="batch-summary-label">总记录数</div>
        </div>
        <div className="batch-summary-item">
          <div className="batch-summary-num success-num">{successCount}</div>
          <div className="batch-summary-label">成功</div>
        </div>
        <div className="batch-summary-item">
          <div className="batch-summary-num fail-num">{failCount}</div>
          <div className="batch-summary-label">失败</div>
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">详细结果</h2>
        {results.length === 0 ? (
          <div className="empty">暂无结果数据</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>记录编号</th>
                <th>结果</th>
                <th>说明</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {results.map(item => (
                <tr key={item.id}>
                  <td>
                    <Link href={`/records/${item.id}`}>{item.record_no}</Link>
                  </td>
                  <td>
                    <span className={`tag ${item.success ? 'tag-green' : 'tag-red'}`}>
                      {item.success ? '成功' : '失败'}
                    </span>
                  </td>
                  <td>{item.message}</td>
                  <td>
                    {!item.success && (
                      <Link href={`/records/${item.id}`}>查看详情并补正</Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {failCount > 0 && (
        <div className="alert alert-warning">
          ⚠️ 有 {failCount} 条记录操作失败，请点击"查看详情并补正"进入详情页处理
        </div>
      )}
    </div>
  );
}
