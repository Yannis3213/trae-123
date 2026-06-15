import type { Component } from 'solid-js';
import { OrderStatusLabels, OrderStatusColors } from '../types/order';
import type { OrderStatus } from '../types/order';

interface StatusBadgeProps {
  status: OrderStatus;
  size?: 'sm' | 'md';
}

const StatusBadge: Component<StatusBadgeProps> = (props) => {
  const size = props.size || 'md';
  const sizeClass = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs';

  return (
    <span class={`inline-flex items-center rounded-full font-medium ${OrderStatusColors[props.status]} ${sizeClass}`}>
      {OrderStatusLabels[props.status]}
    </span>
  );
};

export default StatusBadge;
