import { Link, Navigate, useNavigate, useRouterState } from "@tanstack/react-router";
import { Brain, LayoutDashboard, Upload, History, User, LogOut, Users, FileText, Loader2, ShieldX, DatabaseZap, BookOpen, Compass, CircleHelp } from "lucide-react";
import { ReactNode, useCallback, useEffect, useState } from "react";
import { GuidedTour } from "@/components/GuidedTour";
import { appTour, type TourStep } from "@/lib/tours";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase";
import { ROLE_LABELS, type Role } from "@/lib/types";
import { Button } from "@/components/ui/button";

type NavItem = { to: "/dashboard" | "/upload" | "/history" | "/patients" | "/about-ai" | "/profile"; label: string; icon: typeof Brain };

const staffNav: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/upload", label: "Upload & Analyze", icon: Upload },
  { to: "/history", label: "Scan History", icon: History },
  { to: "/patients", label: "Patients", icon: Users },
  { to: "/about-ai", label: "About the AI", icon: BookOpen },
  { to: "/profile", label: "Profile", icon: User },
];

const patientNav: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/history", label: "My Reports", icon: FileText },
  { to: "/about-ai", label: "About the AI", icon: BookOpen },
  { to: "/profile", label: "Profile", icon: User },
];

const tourDoneKey = (userId: string) => `neuroscan:tour-done:${userId}`;

export function AppLayout({ children, title, subtitle, actions, allow, tour }: {
  children: ReactNode;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  /** Roles allowed on this page (default: any signed-in user). */
  allow?: Role[];
  /** Steps for this page's "Page guide" button. */
  tour?: TourStep[];
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const { session, user, profile, role, loading, signOut } = useAuth();
  const [activeTour, setActiveTour] = useState<TourStep[] | null>(null);
  const ready = isSupabaseConfigured && !loading && !!session && !!profile;

  // First sign-in on this browser: start the app tour once
  useEffect(() => {
    if (!ready || !user) return;
    let done = true;
    try { done = localStorage.getItem(tourDoneKey(user.id)) === "1"; } catch { /* storage blocked: never auto-start */ }
    if (done) return;
    const t = setTimeout(() => setActiveTour(appTour(role, profile?.full_name)), 600);
    return () => clearTimeout(t);
  }, [ready, user, role, profile?.full_name]);

  const closeTour = useCallback(() => {
    setActiveTour(null);
    if (user) {
      try { localStorage.setItem(tourDoneKey(user.id), "1"); } catch { /* ignore */ }
    }
  }, [user]);

  if (!isSupabaseConfigured) return <SetupNotice />;
  if (loading || (session && !profile)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }
  if (!session) return <Navigate to="/login" />;

  const nav = role === "patient" ? patientNav : staffNav;
  // a report page belongs to the history section (desktop sidebar and mobile bar)
  const isActive = (to: NavItem["to"]) => pathname === to || (to === "/history" && pathname.startsWith("/scans/"));
  const forbidden = allow && role && !allow.includes(role);
  const initials = (profile?.full_name || "?").split(" ").map((w) => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();

  const handleSignOut = async () => {
    await signOut();
    navigate({ to: "/login" });
  };

  return (
    <div className="min-h-screen bg-background flex">
      <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar sticky top-0 h-screen print:hidden">
        <Link to="/" className="h-16 flex items-center gap-2 px-6 border-b border-sidebar-border">
          <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
            <Brain className="h-5 w-5 text-primary" />
          </div>
          <span className="font-semibold tracking-tight">NeuroScan</span>
        </Link>
        <nav className="flex-1 p-4 space-y-1">
          {nav.map((item) => {
            const active = isActive(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                data-tour={`nav-${item.to.slice(1)}`}
                className={cn(
                  "flex items-center gap-3 px-3 py-2 rounded-md text-sm transition",
                  active
                    ? "bg-primary/10 text-primary font-medium"
                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                )}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t border-sidebar-border space-y-2">
          <div className="flex items-center gap-3 px-3 py-2">
            <div
              className="h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold text-primary-foreground shrink-0"
              style={{ background: "var(--gradient-hero)" }}
            >
              {initials}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-medium truncate">{profile?.full_name}</div>
              <div className="text-xs text-muted-foreground">{role ? ROLE_LABELS[role] : ""}</div>
            </div>
          </div>
          <button
            data-tour="tour-restart"
            onClick={() => setActiveTour(appTour(role, profile?.full_name))}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm text-sidebar-foreground/70 hover:bg-sidebar-accent transition"
          >
            <Compass className="h-4 w-4" /> Take the tour
          </button>
          <button
            data-tour="sign-out"
            onClick={handleSignOut}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm text-sidebar-foreground/70 hover:bg-sidebar-accent transition"
          >
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-border flex items-center justify-between gap-4 px-6 md:px-10 bg-background/80 backdrop-blur sticky top-0 z-40 print:hidden">
          <div className="min-w-0">
            <h1 className="font-semibold tracking-tight truncate">{title}</h1>
            {subtitle && <p className="text-xs text-muted-foreground truncate">{subtitle}</p>}
          </div>
          {!forbidden && (
            <div className="flex items-center gap-2 shrink-0">
              {tour && tour.length > 0 && (
                <Button data-tour="page-guide" variant="ghost" size="sm" onClick={() => setActiveTour(tour)} title="Explain the buttons on this page">
                  <CircleHelp className="h-4 w-4" /> <span className="hidden sm:inline">Page guide</span>
                </Button>
              )}
              {actions}
            </div>
          )}
        </header>

        {/* Mobile navigation (sidebar is hidden below md) */}
        <nav className="md:hidden flex gap-1 overflow-x-auto px-4 py-2 border-b border-border bg-sidebar print:hidden">
          {nav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              data-tour={`nav-${item.to.slice(1)}`}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs whitespace-nowrap",
                isActive(item.to) ? "bg-primary/10 text-primary font-medium" : "text-muted-foreground"
              )}
            >
              <item.icon className="h-3.5 w-3.5" /> {item.label}
            </Link>
          ))}
          <button data-tour="tour-restart" onClick={() => setActiveTour(appTour(role, profile?.full_name))} className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-muted-foreground whitespace-nowrap">
            <Compass className="h-3.5 w-3.5" /> Tour
          </button>
          <button data-tour="sign-out" onClick={handleSignOut} className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-muted-foreground whitespace-nowrap">
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </nav>

        <main className="flex-1 p-6 md:p-10">
          {forbidden ? (
            <div className="max-w-md mx-auto text-center py-20">
              <ShieldX className="h-12 w-12 mx-auto text-muted-foreground/50" />
              <h2 className="mt-4 text-lg font-semibold">No access</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                This page is available to {allow!.map((r) => ROLE_LABELS[r]).join(" and ")} accounts only.
              </p>
              <Button asChild className="mt-6"><Link to="/dashboard">Back to dashboard</Link></Button>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
      {activeTour && <GuidedTour key={activeTour === tour ? "page" : "app"} steps={activeTour} onClose={closeTour} />}
    </div>
  );
}

function SetupNotice() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6">
      <div className="max-w-lg rounded-xl border border-border bg-card p-8" style={{ boxShadow: "var(--shadow-clinical)" }}>
        <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center mb-4">
          <DatabaseZap className="h-5 w-5 text-primary" />
        </div>
        <h1 className="text-xl font-semibold">Connect Supabase to continue</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Create a <code className="font-mono text-xs bg-muted px-1 py-0.5 rounded">.env</code> file in the frontend folder
          (copy <code className="font-mono text-xs bg-muted px-1 py-0.5 rounded">.env.example</code>), set
          <code className="font-mono text-xs bg-muted px-1 py-0.5 rounded mx-1">VITE_SUPABASE_URL</code> and
          <code className="font-mono text-xs bg-muted px-1 py-0.5 rounded mx-1">VITE_SUPABASE_ANON_KEY</code>,
          run the SQL migration in <code className="font-mono text-xs bg-muted px-1 py-0.5 rounded">supabase/migrations</code>,
          then restart <code className="font-mono text-xs bg-muted px-1 py-0.5 rounded">npm run dev</code>.
        </p>
        <Button asChild variant="outline" className="mt-6"><Link to="/">Back to home</Link></Button>
      </div>
    </div>
  );
}
