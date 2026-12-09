"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiSchemas } from "@/lib/api-client";

export type AuthUser = ApiSchemas["UserDto"];

export function useAuth() {
  const queryClient = useQueryClient();

  const query = useQuery<AuthUser | null>({
    queryKey: ["auth", "me"],
    queryFn: async () => {
      const { data, response } = await api.GET("/api/v1/auth/me");
      if (response.status === 401 || response.status === 403) {
        return null;
      }
      return data?.data ?? null;
    },
    staleTime: 60_000,
    retry: false,
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      await api.POST("/api/v1/auth/logout");
    },
    onSuccess: () => {
      queryClient.setQueryData(["auth", "me"], null);
      queryClient.removeQueries({ queryKey: ["cart"] });
      queryClient.invalidateQueries();
    },
  });

  return {
    user: query.data ?? null,
    isLoading: query.isLoading,
    isAuthenticated: Boolean(query.data),
    isAdmin: query.data?.role === "ADMIN",
    refetch: query.refetch,
    logout: logoutMutation.mutateAsync,
  };
}
