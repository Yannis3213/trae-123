import React from 'react';
import { User, Crown, CircleCheckBig } from 'lucide-react';
import { AppointmentTrack, ROLE_LABELS, STATUS_LABELS } from '@/types';

interface TimelineProps {
  tracks: AppointmentTrack[];
}

const ROLE_ICONS: Record<string, React.ReactNode> = {
  front_desk: <CircleCheckBig className="w-4 h-4" />,
  dentist: <User className="w-4 h-4" />,
  director: <Crown className="w-4 h-4" />,
};

const ROLE_COLORS: Record<string, string> = {
  front_desk: 'bg-blue-500',
  dentist: 'bg-green-500',
  director: 'bg-purple-500',
};

export const Timeline: React.FC<TimelineProps> = ({ tracks }) => {
  return (
    <div className="relative pl-8">
      <div className="timeline-line" />
      {tracks.map((track, index) => (
        <div
          key={track.id}
          className="relative mb-6 animate-stagger"
          style={{ animationDelay: `${index * 0.1}s` }}
        >
          <div className={`timeline-dot ${ROLE_COLORS[track.operatorRole]}`}>
            <div className="absolute inset-0 flex items-center justify-center text-white">
              {ROLE_ICONS[track.operatorRole]}
            </div>
          </div>
          <div className="card p-4 ml-2">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="font-medium">{track.operatorName}</span>
                <span className="text-xs text-gray-500">
                  ({ROLE_LABELS[track.operatorRole]})
                </span>
              </div>
              <span className="text-xs text-gray-400">
                {new Date(track.createdAt).toLocaleString('zh-CN')}
              </span>
            </div>
            <div className="text-sm text-gray-700 mb-2">{track.action}</div>
            <div className="flex items-center gap-2 text-xs">
              {track.fromStatus && (
                <>
                  <span className="px-2 py-1 bg-gray-100 rounded">
                    {STATUS_LABELS[track.fromStatus]}
                  </span>
                  <span className="text-gray-400">→</span>
                </>
              )}
              <span className="px-2 py-1 bg-primary-100 text-primary-600 rounded">
                {STATUS_LABELS[track.toStatus]}
              </span>
            </div>
            {track.remark && (
              <div className="mt-2 pt-2 border-t border-gray-100 text-sm text-gray-600">
                备注：{track.remark}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};
