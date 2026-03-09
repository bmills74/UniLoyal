import { AuthSession, AuthUser } from "@supabase/supabase-js";
import { createContext, PropsWithChildren, useContext, useEffect, useState } from "react";

import { authService } from "@/src/services/auth-service";

type AuthContextValue = {
  initialized: boolean;
  session: AuthSession | null;
  user: AuthUser | null;
  signIn: (values: { email: string; password: string }) => Promise<void>;
  signUp: (values: { email: string; password: string }) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [initialized, setInitialized] = useState(false);
  const [session, setSession] = useState<AuthSession | null>(null);

  useEffect(() => {
    let mounted = true;

    authService
      .getSession()
      .then((currentSession) => {
        if (!mounted) {
          return;
        }

        setSession(currentSession);
      })
      .catch(() => {
        if (!mounted) {
          return;
        }

        setSession(null);
      })
      .finally(() => {
        if (!mounted) {
          return;
        }

        setInitialized(true);
      });

    const { data } = authService.onAuthStateChange((nextSession) => {
      setSession(nextSession);
      setInitialized(true);
    });

    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return (
    <AuthContext.Provider
      value={{
        initialized,
        session,
        user: session?.user ?? null,
        signIn: authService.signIn,
        signUp: authService.signUp,
        signOut: authService.signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }

  return context;
}
