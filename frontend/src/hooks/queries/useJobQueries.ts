import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../services/api-client';

export interface Job {
  id: string;
  title: string;
  company: string | null;
  rawText: string;
  parsedSkills: string[];
  createdAt: string;
}

export const useJobsQuery = () => {
  return useQuery<Job[]>({
    queryKey: ['jobs'],
    queryFn: async () => {
      const response = await apiClient.get('/jobs');
      if (!response.data?.success) {
        throw new Error(response.data?.error?.message || 'Failed to load jobs list');
      }
      return response.data.data.jobs;
    },
  });
};

export const useCreateJobMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ title, company, rawText }: { title: string; company?: string; rawText: string }) => {
      const response = await apiClient.post('/jobs', {
        title,
        company: company || undefined,
        rawText,
      });
      if (!response.data?.success) {
        throw new Error(response.data?.error?.message || 'Failed to create job target');
      }
      return response.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
    },
  });
};

export const useDeleteJobMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await apiClient.delete(`/jobs/${id}`);
      if (!response.data?.success) {
        throw new Error(response.data?.error?.message || 'Failed to delete job description');
      }
      return response.data.data;
    },
    // OPTIMISTIC UPDATE:
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey: ['jobs'] });
      const previousJobs = queryClient.getQueryData<Job[]>(['jobs']);
      
      queryClient.setQueryData<Job[]>(['jobs'], (old) => 
        old ? old.filter((j) => j.id !== id) : []
      );
      
      return { previousJobs };
    },
    onError: (err, id, context) => {
      if (context?.previousJobs) {
        queryClient.setQueryData(['jobs'], context.previousJobs);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
    },
  });
};
