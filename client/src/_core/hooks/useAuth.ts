import { useEffect, useMemo, useCallback, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { User } from "@/lib/api";

export function useAuth() {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const meQuery = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => api.me(),
    retry: false,
    refetchOnWindowFocus: true,
    enabled: typeof window !== "undefined",
  });

  useEffect(() => {
    setLoading(meQuery.isLoading);
    setUser(meQuery.data ?? null);
  }, [meQuery.data, meQuery.isLoading]);

  const logoutMutation = useMutation({
    mutationFn: () => api.logout(),
    onSuccess: () => {
      setUser(null);
      queryClient.clear();
    },
  });

  const logout = useCallback(async () => {
    await logoutMutation.mutateAsync();
  }, [logoutMutation]);

  const isAuthenticated = Boolean(user);
  const state = useMemo(
    () => ({
      user,
      loading,
      error: meQuery.error ?? logoutMutation.error ?? null,
      isAuthenticated,
    }),
    [user, loading, meQuery.error, logoutMutation.error, isAuthenticated]
  );

  return { ...state, refresh: () => meQuery.refetch(), logout };
}