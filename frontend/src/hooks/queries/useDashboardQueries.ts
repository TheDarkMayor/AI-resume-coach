import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../services/api-client';

export interface DashboardStats {
  resumes: { total: number };
  jobs: { total: number };
  latestAnalysis: { scoreOverall: number; createdAt: string } | null;
  topMatch: { score: number; jobDesc: { title: string; company: string | null } } | null;
  credits: { used: number; total: number; remaining: number };
  subscription: { plan: string; status: string; currentPeriodEnd: string | null };
  recentActivity: Array<{ action: string; entity: string | null; createdAt: string }>;
}

export const useDashboardStatsQuery = () => {
  return useQuery<DashboardStats>({
    queryKey: ['dashboard-stats'],
    queryFn: async () => {
      const response = await apiClient.get('/dashboard/stats');
      if (!response.data?.success) {
        throw new Error(response.data?.error?.message || 'Failed to load dashboard metrics');
      }
      return response.data.data;
    },
  });
};
