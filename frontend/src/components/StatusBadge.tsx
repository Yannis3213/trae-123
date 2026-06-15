import { Component } from 'solid-js';
import { getStatusColor, getStatusText } from '../lib/status';

interface StatusBadgeProps {
  status: string;
  size?: 'sm' | 'md';
}

export const StatusBadge: Component<StatusBadgeProps> = (props) => {
  const color = getStatusColor(props.status);
  const text = getStatusText(props.status);
  const size = props.size || 'md';
  
  const padding = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm';
  
  return (
    <span 
      class={`inline-flex items-center font-medium rounded-full ${padding}`}
      style={{ backgroundColor: `${color}20`, color: color }}
    >
      <span class="w-1.5 h-1.5 rounded-full mr-1.5" style={{ backgroundColor: color }}></span>
      {text}
    </span>
  );
};

export default StatusBadge;
