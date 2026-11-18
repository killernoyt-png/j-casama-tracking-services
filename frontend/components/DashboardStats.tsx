'use client';

import { Stats } from '@/lib/api';

interface DashboardStatsProps {
  stats: Stats | null;
  isLoading: boolean;
}

export default function DashboardStats({ stats, isLoading }: DashboardStatsProps) {
  if (isLoading) {
    return <div className="text-center py-8">Loading statistics...</div>;
  }

  if (!stats) {
    return null;
  }

  const totalCount = stats.total[0]?.count || 0;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
      {/* Total Items */}
      <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg p-6 text-white">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium opacity-90">Total Items</p>
            <p className="text-3xl font-bold mt-2">{totalCount}</p>
          </div>
          <div className="text-5xl opacity-20">📊</div>
        </div>
      </div>

      {/* Status Breakdown */}
      <div className="bg-gradient-to-br from-purple-500 to-purple-600 rounded-lg p-6 text-white">
        <p className="text-sm font-medium opacity-90 mb-3">By Status</p>
        <div className="space-y-1 text-sm">
          {stats.by_status.map((stat) => (
            <div key={stat.status} className="flex justify-between">
              <span className="capitalize">{stat.status.replace('_', ' ')}</span>
              <span className="font-semibold">{stat.count}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Priority Breakdown */}
      <div className="bg-gradient-to-br from-orange-500 to-orange-600 rounded-lg p-6 text-white">
        <p className="text-sm font-medium opacity-90 mb-3">By Priority</p>
        <div className="space-y-1 text-sm">
          {stats.by_priority.map((stat) => (
            <div key={stat.priority} className="flex justify-between">
              <span className="capitalize">{stat.priority}</span>
              <span className="font-semibold">{stat.count}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
