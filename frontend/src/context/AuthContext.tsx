import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { clearAcademicCache } from "../utils/academicCache";
import { clearAllAttendanceDrafts } from "../utils/attendanceDraft";
import { registerAuthInterceptors } from "../services/api";
import {
  type AuthUser,
  type ChangeLoginIdPayload,
  type ChangePasswordPayload,
  type LoginPayload,
  type UserProfile,
  changeAdminLoginIdRequest,
  changePasswordRequest,
  fetchMeRequest,
  loginRequest,
  logoutRequest,
} from "../services/authService";

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (payload: LoginPayload) => Promise<AuthUser>;
  logout: () => Promise<void>;
  changePassword: (payload: ChangePasswordPayload) => Promise<AuthUser>;
  changeAdminLoginId: (
    payload: ChangeLoginIdPayload
  ) => Promise<{ user: AuthUser; profile: UserProfile }>;
  refreshUser: () => Promise<AuthUser | null>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const currentUser = await fetchMeRequest();
      setUser(currentUser);
      return currentUser;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchMeRequest()
      .then((currentUser) => {
        if (active) setUser(currentUser);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    registerAuthInterceptors({
      onUnauthorized: () => {
        clearAcademicCache();
        clearAllAttendanceDrafts();
        setUser(null);
      },
      onPasswordChangeRequired: () => {
        setUser((prev) =>
          prev ? { ...prev, must_change_password: true } : prev
        );
      },
    });
  }, []);

  const login = useCallback(async (payload: LoginPayload): Promise<AuthUser> => {
    const loggedInUser = await loginRequest(payload);
    setUser(loggedInUser);
    return loggedInUser;
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    try {
      await logoutRequest();
    } finally {
      clearAcademicCache();
      clearAllAttendanceDrafts();
      setUser(null);
    }
  }, []);

  const changePassword = useCallback(
    async (payload: ChangePasswordPayload): Promise<AuthUser> => {
      const updatedUser = await changePasswordRequest(payload);
      setUser(updatedUser);
      return updatedUser;
    },
    []
  );

  const changeAdminLoginId = useCallback(
    async (
      payload: ChangeLoginIdPayload
    ): Promise<{ user: AuthUser; profile: UserProfile }> => {
      const res = await changeAdminLoginIdRequest(payload);
      setUser(res.user);
      return res;
    },
    []
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      login,
      logout,
      changePassword,
      changeAdminLoginId,
      refreshUser,
    }),
    [
      user,
      loading,
      login,
      logout,
      changePassword,
      changeAdminLoginId,
      refreshUser,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
