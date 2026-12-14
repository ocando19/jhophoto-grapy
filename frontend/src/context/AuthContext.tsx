"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { useTheme } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import type { LanguageCode, RolNombre, ThemeMode, TokenResponse, Usuario } from "@/types/studio";

const TOKEN_STORAGE_KEY = "jhophoto_token";
const USER_STORAGE_KEY = "jhophoto_user";

export interface RegisterClienteInput {
  correo: string;
  password: string;
  nombre: string;
  telefono?: string;
  idioma: LanguageCode;
  tema: ThemeMode;
  turnstile_token: string;
}

export interface ProfileUpdateInput {
  nombre?: string;
  telefono?: string | null;
  avatar_url?: string | null;
  idioma?: LanguageCode;
  tema?: ThemeMode;
}

interface AuthContextValue {
  user: Usuario | null;
  token: string | null;
  role: RolNombre | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isLoading: boolean;
  login: (correo: string, password: string, redirectTo?: string | null) => Promise<Usuario>;
  registerCliente: (
    payload: RegisterClienteInput,
    redirectTo?: string | null,
  ) => Promise<Usuario>;
  logout: () => void;
  refreshProfile: () => Promise<Usuario | null>;
  updateProfile: (payload: ProfileUpdateInput) => Promise<Usuario>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { setTheme } = useTheme();
  const { setLanguage } = useLanguage();

  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<Usuario | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const persistSession = useCallback(
    (nextToken: string, nextUser: Usuario) => {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
      window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser));
      setToken(nextToken);
      setUser(nextUser);
      setTheme(nextUser.tema);
      setLanguage(nextUser.idioma);
    },
    [setTheme, setLanguage],
  );

  const clearSession = useCallback(() => {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    window.localStorage.removeItem(USER_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const redirectByRole = useCallback(
    (usuario: Usuario, explicitRedirect?: string | null) => {
      if (explicitRedirect && explicitRedirect.startsWith("/")) {
        router.push(explicitRedirect);
        return;
      }
      if (usuario.rol?.nombre === "admin") {
        router.push("/admin");
      } else {
        router.push("/");
      }
    },
    [router],
  );

  useEffect(() => {
    let active = true;
    const hydrateAuth = async () => {
      const savedToken = window.localStorage.getItem(TOKEN_STORAGE_KEY);
      const savedUserRaw = window.localStorage.getItem(USER_STORAGE_KEY);

      if (!savedToken) {
        if (active) {
          setIsLoading(false);
        }
        return;
      }

      if (savedUserRaw) {
        try {
          const parsedUser = JSON.parse(savedUserRaw) as Usuario;
          if (active) {
            setToken(savedToken);
            setUser(parsedUser);
          }
        } catch {
          // Ignora caché corrupta y valida contra /auth/me
        }
      }

      try {
        const freshUser = await apiFetch<Usuario>("/auth/me", { token: savedToken });
        if (active) {
          persistSession(savedToken, freshUser);
        }
      } catch {
        if (active) {
          clearSession();
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    void hydrateAuth();
    return () => {
      active = false;
    };
  }, [clearSession, persistSession]);

  const login = useCallback(
    async (correo: string, password: string, redirectTo?: string | null): Promise<Usuario> => {
      const data = await apiFetch<TokenResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ correo, password }),
      });
      persistSession(data.access_token, data.usuario);
      redirectByRole(data.usuario, redirectTo);
      return data.usuario;
    },
    [persistSession, redirectByRole],
  );

  const registerCliente = useCallback(
    async (payload: RegisterClienteInput, redirectTo?: string | null): Promise<Usuario> => {
      const data = await apiFetch<TokenResponse>("/auth/registro", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      persistSession(data.access_token, data.usuario);
      redirectByRole(data.usuario, redirectTo);
      return data.usuario;
    },
    [persistSession, redirectByRole],
  );

  const logout = useCallback(() => {
    clearSession();
    router.push("/");
  }, [clearSession, router]);

  const refreshProfile = useCallback(async (): Promise<Usuario | null> => {
    if (!token) return null;
    try {
      const freshUser = await apiFetch<Usuario>("/auth/me", { token });
      persistSession(token, freshUser);
      return freshUser;
    } catch {
      clearSession();
      return null;
    }
  }, [token, persistSession, clearSession]);

  const updateProfile = useCallback(
    async (payload: ProfileUpdateInput): Promise<Usuario> => {
      if (!token) {
        throw new Error("No hay una sesión activa.");
      }
      const updated = await apiFetch<Usuario>("/auth/me", {
        method: "PATCH",
        token,
        body: JSON.stringify(payload),
      });
      persistSession(token, updated);
      return updated;
    },
    [token, persistSession],
  );

  const role = user?.rol?.nombre ?? null;

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        role,
        isAuthenticated: Boolean(token && user),
        isAdmin: role === "admin",
        isLoading,
        login,
        registerCliente,
        logout,
        refreshProfile,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth debe usarse dentro de AuthProvider.");
  }
  return ctx;
}
