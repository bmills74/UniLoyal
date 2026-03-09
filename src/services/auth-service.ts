import { AuthSession } from "@supabase/supabase-js";

import { supabase } from "@/src/lib/supabase";

export const authService = {
  async getSession(): Promise<AuthSession | null> {
    const { data, error } = await supabase.auth.getSession();

    if (error) {
      throw error;
    }

    return data.session;
  },

  async signIn({ email, password }: { email: string; password: string }) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      throw error;
    }
  },

  async signUp({ email, password }: { email: string; password: string }) {
    const result = await supabase.auth.signUp({ email, password });

    if (result.error) {
      throw result.error;
    }
  },

  async signOut() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      throw error;
    }
  },

  onAuthStateChange(callback: (session: AuthSession | null) => void) {
    return supabase.auth.onAuthStateChange((_event, session) => {
      callback(session);
    });
  },
};
