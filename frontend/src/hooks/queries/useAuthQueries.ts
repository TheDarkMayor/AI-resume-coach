import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../services/api-client';

export interface UserProfile {
  fullName: string;
  avatarUrl: string | null;
  headline: string | null;
  linkedinUrl: string | null;
}

export interface User {
  id: string;
  email: string;
  emailVerified: boolean;
  createdAt: string;
  profile: UserProfile | null;
}

export const useMeQuery = () => {
  return useQuery<User>({
    queryKey: ['me'],
    queryFn: async () => {
      const response = await apiClient.get('/users/me');
      if (!response.data?.success) {
        throw new Error(response.data?.error?.message || 'Failed to fetch user profile');
      }
      return response.data.data;
    },
    retry: false, // Don't retry on auth check failure
  });
};

export const useUpdateProfileMutation = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (profileData: Partial<UserProfile>) => {
      const response = await apiClient.patch('/users/me/profile', profileData);
      if (!response.data?.success) {
        throw new Error(response.data?.error?.message || 'Failed to update profile');
      }
      return response.data.data;
    },
    onSuccess: () => {
      // Invalidate and refetch user query cache
      queryClient.invalidateQueries({ queryKey: ['me'] });
    },
  });
};
