import React from 'react';
import type { DocStats } from '../lib/types';

interface StatsCardsProps {
  stats: DocStats;
}

export default function StatsCards({ stats }: StatsCardsProps) {
  const cards = [
    { label: '待接单', value: stats.pending_count, color: 'amber', icon: '📋' },
    { label: '已接单', value: stats.accepted_count, color: 'blue', icon: '⚙️' },
    { label: '验收通过', value: stats.verified_count, color: 'green', icon: '✅' },
    { label: '逾期预警', value: stats.overdue_count, color: 'red', icon: '⚠️' },
  ];

  const colorMap: Record<string, string> = {
    amber: 'from-amber-50 to-amber-100 text-amber-700 border-amber-200',
    blue: 'from-blue-50 to-blue-100 text-blue-700 border-blue-200',
    green: 'from-green-50 to-green-100 text-green-700 border-green-200',
    red: 'from-red-50 to-red-100 text-red-700 border-red-200',
  };

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
      {cards.map((card) => (
        <div
          key={card.label}
          className={`p-4 rounded-lg border bg-gradient-to-br ${colorMap[card.color]} transition-all hover:shadow-md`}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium opacity-80">{card.label}</p>
              <p className="text-2xl font-bold mt-1">{card.value}</p>
            </div>
            <span className="text-3xl">{card.icon}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
