import request from './request';
import type { StatisticsData, RoleStatistics } from '@/types';

export interface StatisticsResult {
  statusStats: StatisticsData;
  roleStats: RoleStatistics[];
}

export const getStatistics = () => {
  return request.get<StatisticsResult, StatisticsResult>('/harvest/statistics');
};
