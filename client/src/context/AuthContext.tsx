import React, { createContext, useContext, useEffect, useState, useCallback } from "react";

export interface User {
  id: string;
  name: string;
  email: string;
  created_at: string;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  guestLogin: (name: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me");
      if (res.ok) {
        const data = (await res.json()) as { user: User };
        setUser(data.user);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const authenticate = async (
    endpoint: string,
    payload: Record<string, string>,
    fallbackMessage: string,
  ) => {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errData = (await res.json()) as { error?: { message?: string } };
      throw new Error(errData.error?.message || fallbackMessage);
    }

    const data = (await res.json()) as { user: User };
    setUser(data.user);
  };

  const login = (email: string, password: string) =>
    authenticate(
      "/api/auth/login",
      { email, password },
      "Couldn't sign in. Check your connection and try again.",
    );

  const register = (name: string, email: string, password: string) =>
    authenticate(
      "/api/auth/register",
      { name, email, password },
      "Couldn't create your account. Check your connection and try again.",
    );

  const guestLogin = (name: string) =>
    authenticate(
      "/api/auth/guest",
      { name },
      "Couldn't join as guest. Check your connection and try again.",
    );

  const logout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, guestLogin, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
