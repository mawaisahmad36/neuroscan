import type { Session, User } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import type { Profile, Role } from "@/lib/types";

interface SignUpInput {
  fullName: string;
  email: string;
  password: string;
  role: Role;
  organization?: string;
  /** Required for doctor / MRI technician accounts; checked by the database, never in the browser. */
  staffCode?: string;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  role: Role | null;
  isStaff: boolean;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  /** `grantedRole` is the role the database actually gave (known only when no email confirmation is needed). */
  signUp: (input: SignUpInput) => Promise<{ needsConfirmation: boolean; grantedRole?: Role }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);

  const loadProfile = useCallback(async (user: User | null) => {
    if (!user) {
      setProfile(null);
      return;
    }
    const { data } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
    setProfile(
      (data as Profile | null) ?? {
        // Fallback if the profile row is missing (e.g. migration not applied yet).
        // Never trust the role in the sign-up metadata: it is what the user asked for, not what was granted.
        id: user.id,
        full_name: (user.user_metadata.full_name as string) ?? user.email ?? "",
        email: user.email ?? null,
        role: "patient",
        organization: null,
        phone: null,
        created_at: user.created_at,
      },
    );
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      await loadProfile(data.session?.user ?? null);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession);
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        // defer: calling Supabase inside this callback can deadlock the auth client
        setTimeout(() => loadProfile(newSession?.user ?? null), 0);
      }
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signIn = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    setSession(data.session);
    await loadProfile(data.user);
  };

  const signUp = async ({ fullName, email, password, role, organization, staffCode }: SignUpInput) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          role,
          organization: organization ?? "",
          ...(role !== "patient" && staffCode ? { staff_code: staffCode.trim() } : {}),
        },
        emailRedirectTo: `${window.location.origin}/dashboard`,
      },
    });
    if (error) throw error;
    if (data.session && data.user) {
      setSession(data.session);
      const { data: granted } = await supabase.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
      await loadProfile(data.user);
      return { needsConfirmation: false, grantedRole: (granted?.role as Role | undefined) ?? "patient" };
    }
    return { needsConfirmation: true };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
  };

  const role = profile?.role ?? null;

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        role,
        isStaff: role === "doctor" || role === "mri_technician",
        loading,
        signIn,
        signUp,
        signOut,
        refreshProfile: () => loadProfile(session?.user ?? null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
