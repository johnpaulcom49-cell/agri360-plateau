"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, type SessionUser } from "./api";

interface AuthValue {
  user: SessionUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [pendingLogin, setPendingLogin] = useState(false);

  const session = useQuery({
    queryKey: ["session"],
    queryFn: async () => {
      const result = await apiFetch<SessionUser>("/v1/auth/me");
      return result.data;
    },
    retry: false,
    staleTime: 60_000,
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      await fetch("/api/auth/logout", { method: "POST" });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["session"] });
    },
  });

  const login = useCallback(
    async (email: string, password: string) => {
      setPendingLogin(true);
      try {
        const response = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const payload = (await response.json()) as { success: boolean; error?: { message: string } };
        if (!response.ok || !payload.success) {
          throw new Error(payload.error?.message ?? "Login failed.");
        }
        await queryClient.invalidateQueries({ queryKey: ["session"] });
      } finally {
        setPendingLogin(false);
      }
    },
    [queryClient],
  );

  const value = useMemo<AuthValue>(
    () => ({
      user: session.data ?? null,
      isLoading: session.isLoading || pendingLogin,
      isAuthenticated: Boolean(session.data),
      login,
      logout: async () => {
        await logoutMutation.mutateAsync();
      },
    }),
    [session.data, session.isLoading, pendingLogin, login, logoutMutation],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider.");
  return value;
}
