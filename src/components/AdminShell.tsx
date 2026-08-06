import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import {
  Shield,
  LayoutDashboard,
  Users,
  Package,
  TrendingUp,
  Receipt,
  FileText,
  MessageSquare,
  Bell,
  Settings as SettingsIcon,
  LogOut,
  Menu,
  ArrowLeft,
  CreditCard,
  Share2,
  Globe,
  Eye,
  Images,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useIsAdmin } from "@/hooks/useAdmin";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { CurrencySwitcher } from "@/components/CurrencySwitcher";
import { NotificationBell } from "@/components/NotificationBell";
import { cn } from "@/lib/utils";

const GRADS = ["grad-1", "grad-2", "grad-3", "grad-4", "grad-5", "grad-6", "grad-7", "grad-8"];

const adminNav: { to: string; label: string; icon: typeof LayoutDashboard; exact?: boolean }[] = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { to: "/admin/users", label: "Users & Businesses", icon: Users },
  { to: "/admin/visitors", label: "Site Visitors", icon: Eye },
  { to: "/admin/products", label: "Products", icon: Package },
  { to: "/admin/sales", label: "Sales", icon: TrendingUp },
  { to: "/admin/expenses", label: "Expenses", icon: Receipt },
  { to: "/admin/invoices", label: "Invoices", icon: FileText },
  { to: "/admin/support", label: "Customer Support", icon: MessageSquare },
  { to: "/admin/subscriptions", label: "Subscriptions", icon: CreditCard },
  { to: "/admin/feedback", label: "Feedback", icon: MessageSquare },
  { to: "/admin/notifications", label: "Notifications", icon: Bell },
  { to: "/admin/social-links", label: "Social Links", icon: Share2 },
  { to: "/admin/landing", label: "Landing Page", icon: Globe },
  { to: "/admin/slides", label: "Dashboard Slides", icon: Images },
  { to: "/admin/settings", label: "Platform Settings", icon: SettingsIcon },
];

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const location = useLocation();
  return (
    <nav className="flex flex-col gap-1 p-3">
      {adminNav.map(({ to, label, icon: Icon, exact }, i) => {
        const active = exact ? location.pathname === to : location.pathname === to || location.pathname.startsWith(to + "/");
        const grad = GRADS[i % GRADS.length];
        return (
          <Link
            key={to}
            to={to as "/admin"}
            onClick={onNavigate}
            className={cn(
              "nav-chip-hover group flex items-center gap-3 rounded-lg px-2 py-2 text-sm font-medium transition-colors",
              active ? "bg-white/10 text-white" : "text-sidebar-foreground/80 hover:bg-white/5 hover:text-white",
            )}
          >
            <span className={cn("nav-chip", grad)}>
              <Icon className="h-4 w-4" />
            </span>
            <span className="truncate">{label}</span>
          </Link>
        );
      })}
      <Link
        to="/dashboard"
        onClick={onNavigate}
        className="mt-3 flex items-center gap-3 rounded-lg border-t px-3 py-2 pt-4 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Back to my business
      </Link>
    </nav>
  );
}

function MobileNav() {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex items-center gap-2 md:hidden">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button variant="ghost" size="icon"><Menu className="h-5 w-5" /></Button>
        </SheetTrigger>
        <SheetContent side="left" className="flex w-64 flex-col p-0">
          <div className="flex h-16 shrink-0 items-center gap-2 border-b px-6">
            <Shield className="h-6 w-6 text-primary" />
            <span className="text-sm font-semibold">Admin Portal</span>
          </div>
          <div className="flex-1 overflow-y-auto overscroll-contain pb-6">
            <NavLinks onNavigate={() => setOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const { user, loading, signOut } = useAuth();
  const { isAdmin, loading: roleLoading } = useIsAdmin();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/auth", search: { next: undefined } });
    else if (!loading && !roleLoading && user && !isAdmin) navigate({ to: "/dashboard" });
  }, [user, loading, roleLoading, isAdmin, navigate]);

  if (loading || roleLoading || !user || !isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden w-64 shrink-0 border-r bg-sidebar md:flex md:flex-col">
        <div className="flex h-16 items-center gap-2 border-b px-6">
          <Shield className="h-6 w-6 text-primary" />
          <div className="flex flex-col">
            <span className="text-sm font-semibold leading-tight">Admin Portal</span>
            <span className="text-[10px] text-muted-foreground">Track Sales AI</span>
          </div>
        </div>
        <div className="flex-1 overflow-auto"><NavLinks /></div>
        <div className="border-t p-3">
          <div className="mb-2 truncate px-3 text-xs text-muted-foreground">{user.email}</div>
          <Button variant="ghost" size="sm" className="w-full justify-start" onClick={signOut}>
            <LogOut className="mr-2 h-4 w-4" /> Sign out
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-3 border-b bg-background/80 px-4 backdrop-blur md:px-6">
          <div className="flex items-center gap-2">
            <MobileNav />
            <Button
              asChild
              variant="outline"
              size="sm"
              className="gap-1"
              title="Back to your business dashboard"
            >
              <Link to="/dashboard">
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Back to user portal</span>
              </Link>
            </Button>
            <span className="font-semibold md:hidden">Admin</span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <NotificationBell />
            <CurrencySwitcher />
          </div>
        </header>
        <main className="flex-1 overflow-auto p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
