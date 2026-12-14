/**
 * Loads the current user and exposes login, logout, and the CSRF refresh.
 * useAuth throws when a page renders outside the provider.
 * @param {{ children: import('react').ReactNode }} props Child routes.
 * @returns {import('react').JSX.Element} The provider.
 */
import { createContext, useContext } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/http.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => api("/api/auth/me"),
    retry: false,
  });
  const login = useMutation({
    mutationFn: async (body) => {
      await api("/api/auth/csrf");
      return api("/api/auth/login", { method: "POST", body });
    },
    onSuccess: (user) => {
      queryClient.setQueryData(["me"], user);
    },
  });
  const logout = useMutation({
    mutationFn: async () => {
      await api("/api/auth/csrf");
      await api("/api/auth/logout", { method: "POST" });
    },
    onSettled: () => {
      queryClient.setQueryData(["me"], null);
    },
  });

  const sessionError = me.isError && me.error?.status !== 401 ? me.error.message : "";
  const value = {
    user: me.data ?? null,
    loading: me.isPending,
    sessionError,
    login,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
