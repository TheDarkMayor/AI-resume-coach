import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../services/api-client';

export interface ResumeVersion {
  id: string;
  versionNumber: number;
  fileSize: number;
  mimeType: string;
  createdAt: string;
}

export interface Resume {
  id: string;
  title: string;
  isActive: boolean;
  versionCount: number;
  latestVersion: { versionNumber: number; createdAt: string; scoreOverall?: number | null } | null;
  createdAt: string;
  scoreOverall?: number;
}

export const useResumesQuery = () => {
  return useQuery<Resume[]>({
    queryKey: ['resumes'],
    queryFn: async () => {
      const response = await apiClient.get('/resumes');
      if (!response.data?.success) {
        throw new Error(response.data?.error?.message || 'Failed to load resumes');
      }
      return response.data.data.resumes;
    },
  });
};

export const useCreateResumeMutation = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (title: string) => {
      const response = await apiClient.post('/resumes', { title });
      if (!response.data?.success) {
        throw new Error(response.data?.error?.message || 'Failed to create resume profile');
      }
      return response.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resumes'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
    },
  });
};

export const useDeleteResumeMutation = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (id: string) => {
      const response = await apiClient.delete(`/resumes/${id}`);
      if (!response.data?.success) {
        throw new Error(response.data?.error?.message || 'Failed to delete resume');
      }
      return response.data.data;
    },
    // OPTIMISTIC UPDATE:
    onMutate: async (id: string) => {
      // Cancel any outgoing refetches to prevent overwriting our optimistic update
      await queryClient.cancelQueries({ queryKey: ['resumes'] });

      // Snapshot the previous resumes list state
      const previousResumes = queryClient.getQueryData<Resume[]>(['resumes']);

      // Optimistically update the list by filtering out the deleted item
      queryClient.setQueryData<Resume[]>(['resumes'], (old) => 
        old ? old.filter((r) => r.id !== id) : []
      );

      // Return context to rollback on error
      return { previousResumes };
    },
    onError: (err, id, context) => {
      // Rollback cache state if deletion failed
      if (context?.previousResumes) {
        queryClient.setQueryData(['resumes'], context.previousResumes);
      }
    },
    onSettled: () => {
      // Re-sync with server state regardless of outcome
      queryClient.invalidateQueries({ queryKey: ['resumes'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
    },
  });
};

export const useVersionsQuery = (resumeId: string) => {
  return useQuery<ResumeVersion[]>({
    queryKey: ['versions', resumeId],
    queryFn: async () => {
      const response = await apiClient.get(`/resumes/${resumeId}/versions`);
      if (!response.data?.success) {
        throw new Error(response.data?.error?.message || 'Failed to load versions');
      }
      return response.data.data.versions;
    },
    enabled: !!resumeId,
  });
};

export const useUploadVersionMutation = (resumeId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('file', file);
      
      const response = await apiClient.post(`/resumes/${resumeId}/versions`, formData);
      
      if (!response.data?.success) {
        throw new Error(response.data?.error?.message || 'Failed to upload resume version');
      }
      return response.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['versions', resumeId] });
      queryClient.invalidateQueries({ queryKey: ['resumes'] });
    },
  });
};
