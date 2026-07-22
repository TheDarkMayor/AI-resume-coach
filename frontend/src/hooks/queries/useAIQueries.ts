import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../services/api-client';

export interface AIAnalysis {
  id: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  scoreOverall: number | null;
  skillsFound: string[];
  gaps: string[];
  suggestions: Array<{ section: string; suggestion: string; priority: 'HIGH' | 'MEDIUM' | 'LOW' }> | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface MatchScore {
  id: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  score: number | null;
  breakdown: { skills: number; experience: number; keywords: number; formatting: number } | null;
  suggestions: Array<{ priority: 'HIGH' | 'MEDIUM' | 'LOW'; text: string }> | null;
  errorMessage: string | null;
  createdAt: string;
}

export const useAnalysisQuery = (analysisId: string | null) => {
  return useQuery<AIAnalysis>({
    queryKey: ['analysis', analysisId],
    queryFn: async () => {
      const response = await apiClient.get(`/analyses/${analysisId}`);
      if (!response.data?.success) {
        throw new Error(response.data?.error?.message || 'Failed to load analysis details');
      }
      return response.data.data;
    },
    enabled: !!analysisId,
    // Dynamic polling: Refetch every 2s if status is PENDING or PROCESSING
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status === 'PENDING' || status === 'PROCESSING') {
        return 2000;
      }
      return false;
    },
  });
};

export const useTriggerAnalysisMutation = (resumeId: string, versionId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const response = await apiClient.post(`/resumes/${resumeId}/versions/${versionId}/analyses`);
      if (!response.data?.success) {
        throw new Error(response.data?.error?.message || 'Failed to trigger AI Analysis');
      }
      return response.data.data; // Returns { analysisId, status }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['versions', resumeId] });
      queryClient.invalidateQueries({ queryKey: ['resumes'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
    },
  });
};

export const useMatchQuery = (matchId: string | null) => {
  return useQuery<MatchScore>({
    queryKey: ['match', matchId],
    queryFn: async () => {
      const response = await apiClient.get(`/match/${matchId}`);
      if (!response.data?.success) {
        throw new Error(response.data?.error?.message || 'Failed to load match details');
      }
      return response.data.data;
    },
    enabled: !!matchId,
    // Dynamic polling: Refetch every 2s if status is PENDING or PROCESSING
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status === 'PENDING' || status === 'PROCESSING') {
        return 2000;
      }
      return false;
    },
  });
};

export const useTriggerMatchMutation = (versionId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ title, company, rawText }: { title: string; company?: string; rawText: string }) => {
      // 1. Register the Job Description first
      const jobResponse = await apiClient.post('/jobs', {
        title,
        company: company || undefined,
        rawText,
      });

      if (!jobResponse.data?.success) {
        throw new Error(jobResponse.data?.error?.message || 'Failed to save job requirements');
      }

      const jobId = jobResponse.data.data.id;

      // 2. Trigger the match scoring job
      const matchResponse = await apiClient.post('/match', {
        versionId,
        jobDescId: jobId,
      });

      if (!matchResponse.data?.success) {
        throw new Error(matchResponse.data?.error?.message || 'Failed to trigger match scoring');
      }

      return matchResponse.data.data; // Returns { matchId, status }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
    },
  });
};
