import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(url && anonKey && !url.includes("your-project-ref"));

// A placeholder client keeps the app rendering (landing page, setup notice) before Supabase is connected.
export const supabase = createClient(
  isSupabaseConfigured ? url! : "http://localhost:54321",
  isSupabaseConfigured ? anonKey! : "not-configured",
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } },
);

export const SCAN_BUCKET = "mri-scans";
