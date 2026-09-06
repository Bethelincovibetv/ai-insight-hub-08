import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  LayoutDashboard,
  Users,
  Package,
  TrendingUp,
  Sparkles,
  LogOut,
  Menu,
  Receipt,
  Shield,
  FileText,
  BarChart3,
  UserCog,
  Bell,
  Settings as SettingsIcon,
  MessageSquare,
  MessageCircle,
  BookOpen,
  CreditCard,
  ShoppingBag,
  Store,
  Calculator,
  LifeBuoy,
  Calendar,
  Trophy,
  Users2,
  Globe2,
  Send as SendIcon,
  Truck,
  RefreshCw,
  PiggyBank,
  Target,
  BellRing,
  Wallet,
  type LucideIcon,

} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useIsAdmin } from "@/hooks/useAdmin";
import { useAccess } from "@/hooks/useAccess";
import { useSubscription } from "@/hooks/useSubscription";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { useProfile } from "@/hooks/useProfile";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { CurrencySwitcher } from "@/components/CurrencySwitcher";
import { NotificationBell } from "@/components/NotificationBell";
import { GlobalSearch } from "@/components/GlobalSearch";
import { RecoverySetupPrompt } from "@/components/RecoverySetupPrompt";
import { cn } from "@/lib/utils";
import { useOnlineUsers } from "@/hooks/useOnlineUsers";
import logo from "@/assets/logo.png";

const GRADS = ["grad-1", "grad-2", "grad-3", "grad-4", "grad-5", "grad-6", "grad-7", "grad-8"];

type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  key: string | null;
  external?: boolean;
};

type NavCategory = {
  title: string;
  items: readonly NavItem[];
};

const NAV_CATEGORIES: readonly NavCategory[] = [
  {
    title: "Overview",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, key: "dashboard" },
      { to: "/insights", label: "AI Insights", icon: Sparkles, key: "insights" },
      { to: "/reports", label: "Reports", icon: BarChart3, key: "reports" },
    ],
  },
  {
    title: "Sales & Customers",
    items: [
      { to: "/sales", label: "Sales", icon: TrendingUp, key: "sales" },
      { to: "/invoices", label: "Invoices", icon: FileText, key: "invoices" },
      { to: "/customers", label: "Customers", icon: Users, key: "customers" },
      { to: "/groups", label: "Customer Groups", icon: Users2, key: "groups" },
      { to: "/appointments", label: "Appointments", icon: Calendar, key: "appointments" },
    ],
  },
  {
    title: "Products & Stock",
    items: [
      { to: "/products", label: "Products", icon: Package, key: "products" },
      { to: "/suppliers", label: "Suppliers", icon: Truck, key: "suppliers" },
    ],
  },
  {
    title: "Finance & Accounting",
    items: [
      { to: "/expenses", label: "Expenses", icon: Receipt, key: "expenses" },
      { to: "/recurring", label: "Recurring Expenses", icon: RefreshCw, key: "recurring" },
      { to: "/budget", label: "Budget Planner", icon: PiggyBank, key: "budget" },
      { to: "/savings", label: "Savings Goals", icon: Target, key: "savings" },
      { to: "/bills", label: "Bill Reminders", icon: BellRing, key: "bills" },
      { to: "/tax", label: "Tax Calculator", icon: Calculator, key: "tax" },
    ],
  },
  {
    title: "Connect & Team",
    items: [
      { to: "/messages", label: "Messages", icon: SendIcon, key: "messages" },
      { to: "/community", label: "Community", icon: Users2, key: "community" },
      { to: "/connect", label: "Connect", icon: Globe2, key: "connect" },
      { to: "/team", label: "Team", icon: UserCog, key: "team" },
    ],
  },
  {
    title: "Support & Help",
    items: [
      { to: "/notifications", label: "Notifications", icon: Bell, key: "notifications" },
      { to: "/chat", label: "Customer Support", icon: MessageCircle, key: "chat" },
      { to: "/feedback", label: "Feedback", icon: MessageSquare, key: "feedback" },
      { to: "/help", label: "How-to Guide", icon: BookOpen, key: "help" },
    ],
  },
  {
    title: "Account",
    items: [
      { to: "/subscription", label: "Subscription", icon: CreditCard, key: "subscription" },
      { to: "/wallet", label: "Wallet", icon: Wallet, key: "wallet" },
      { to: "/settings", label: "Settings", icon: SettingsIcon, key: "settings" },
    ],
  },
];

/** Route → platform feature key. Used to block disabled features even by direct URL. */
export const ROUTE_FEATURE_KEYS: Record<string, string> = {
  "/dashboard": "dashboard",
  "/customers": "customers",
  "/groups": "groups",
  "/products": "products",
  "/sales": "sales",
  "/expenses": "expenses",
  "/invoices": "invoices",
  "/tax": "tax",
  "/appointments": "appointments",
  "/reports": "reports",
  "/team": "team",
  "/insights": "insights",
  "/notifications": "notifications",
  "/feedback": "feedback",
  "/chat": "chat",
  "/community": "community",
  "/connect": "connect",
  "/messages": "messages",
  "/help": "help",
  "/subscription": "subscription",
  "/wallet": "wallet",
  "/settings": "settings",
  "/orders": "orders",
  "/salary": "salary",
  "/suppliers": "suppliers",
  "/recurring": "recurring",
  "/budget": "budget",
  "/savings": "savings",
  "/bills": "bills",

};


function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const location = useLocation();
  const { isEnabled } = usePlatformSettings();
  const { isAdmin, loading: adminLoading } = useIsAdmin();
  const { isSupportAdmin, canUseFeature, isStaff } = useAccess();
  const { isActive, loading: subLoading } = useSubscription();
  const { isRestaurant, isSalaryEarner, profile } = useProfile();
  const authReady = !adminLoading && !subLoading;
  const allowedWhenLocked = new Set([
    "/subscription",
    "/settings",
    "/help",
    "/tax",
    "/support-inbox",
    "/salary",
    "/community",
    "/connect",
    "/messages",
  ]);

  // Build categories with dynamic items inserted into the appropriate group
  const categories = NAV_CATEGORIES.map((cat) => {
    let items = [...cat.items];

    if (cat.title === "Sales & Customers") {
      if (isRestaurant) {
        items = [
          ...items,
          { to: "/orders" as const, label: "Orders", icon: ShoppingBag, key: "orders" },
          ...(profile?.storefront_slug
            ? [
                {
                  to: `/r/${profile.storefront_slug}` as const,
                  label: "View Storefront",
                  icon: Store,
                  key: "storefront",
                  external: true as const,
                },
              ]
            : []),
        ];
      }
    } else if (cat.title === "Finance & Accounting") {
      if (isSalaryEarner) {
        items = [
          ...items,
          { to: "/salary" as const, label: "Salary Dashboard", icon: Trophy, key: "salary" },
        ];
      }
    } else if (cat.title === "Support & Help") {
      if (isSupportAdmin && !isAdmin) {
        items = [
          ...items,
          { to: "/support-inbox" as const, label: "Support Inbox", icon: LifeBuoy, key: null },
        ];
      }
    }

    return {
      title: cat.title,
      items,
    };
  });

  let colorIndex = 0;

  return (
    <nav className="flex flex-col gap-4 p-3">
      {categories.map((category) => {
        const visibleItems = category.items.filter((item) => {
          if (item.key && !isEnabled(item.key)) return false;
          if (isStaff && item.key && !canUseFeature(item.key)) return false;
          return true;
        });

        if (visibleItems.length === 0) return null;

        return (
          <div key={category.title} className="space-y-1">
            <div className="flex items-center justify-between px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/75">
              <span>{category.title}</span>
              <span className="text-[10px] tabular-nums font-normal text-muted-foreground/50">
                {visibleItems.length}
              </span>
            </div>

            <div className="flex flex-col gap-0.5">
              {visibleItems.map((item) => {
                const { to, label, icon: Icon } = item;
                const external = (item as { external?: boolean }).external;
                const active =
                  !external && (location.pathname === to || location.pathname.startsWith(to + "/"));
                const locked =
                  authReady && !isAdmin && !isStaff && !isActive && !allowedWhenLocked.has(to);
                const grad = GRADS[colorIndex++ % GRADS.length];
                const className = cn(
                  "nav-chip-hover group relative flex items-center justify-between gap-3 rounded-xl px-2.5 py-1.5 text-sm font-medium transition-all duration-150",
                  "hover:translate-x-0.5",
                  active
                    ? "bg-primary/10 font-semibold text-primary shadow-xs before:absolute before:inset-y-1.5 before:left-0 before:w-1 before:rounded-r-full before:bg-primary"
                    : "text-sidebar-foreground/80 hover:bg-accent/60 hover:text-foreground",
                );
                const inner = (
                  <>
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className={cn("nav-chip shrink-0", grad)}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="truncate">{label}</span>
                    </span>
                    {locked && <Lock className="h-3.5 w-3.5 shrink-0 opacity-70" />}
                  </>
                );
                if (external) {
                  return (
                    <a
                      key={to}
                      href={to}
                      target="_blank"
                      rel="noreferrer"
                      onClick={onNavigate}
                      className={className}
                    >
                      {inner}
                    </a>
                  );
                }
                return (
                  <Link
                    key={to}
                    to={(locked ? "/subscription" : to) as string}
                    onClick={onNavigate}
                    className={className}
                  >
                    {inner}
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );
}

function MobileNav() {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex items-center gap-2 md:hidden">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button variant="ghost" size="icon">
            <Menu className="h-5 w-5" />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="flex w-64 flex-col p-0">
          <div className="flex h-16 shrink-0 items-center gap-2 border-b px-6">
            <img
              src={logo}
              alt="Track Sales AI logo"
              width={32}
              height={32}
              className="h-8 w-8 rounded-lg object-contain"
            />
            <span className="text-lg font-semibold">Track Sales AI</span>
          </div>
          <div className="flex-1 overflow-y-auto overscroll-contain pb-6">
            <NavLinks onNavigate={() => setOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAdmin, loading: adminLoading } = useIsAdmin();
  const { isActive, loading: subLoading } = useSubscription();
  const { isStaff, canUseFeature } = useAccess();
  const { isEnabled, loading: flagsLoading } = usePlatformSettings();
  const allowedWhenLocked = new Set(["/subscription", "/settings", "/help", "/tax", "/support-inbox"]);
  const accessReady = !loading && !adminLoading && !subLoading;
  const locked = accessReady && !isAdmin && !isStaff && !isActive && !allowedWhenLocked.has(location.pathname);
  const routeKey = ROUTE_FEATURE_KEYS[location.pathname] ?? null;
  const featureBlocked =
    !flagsLoading &&
    !!routeKey &&
    (!isEnabled(routeKey) || (isStaff && !canUseFeature(routeKey)));


  useEffect(() => {
    if (!loading && !user) {
      navigate({ to: "/auth", search: { next: undefined } });
    }
  }, [user, loading, navigate]);

  useEffect(() => {
    if (locked) navigate({ to: "/subscription" });
  }, [locked, navigate]);

  if (!accessReady) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r bg-sidebar md:flex md:flex-col">
        <div className="flex h-16 items-center gap-2 border-b px-6">
          <img
            src={logo}
            alt="Track Sales AI logo"
            width={32}
            height={32}
            className="h-8 w-8 rounded-lg object-contain"
          />
          <span className="text-lg font-semibold">Track Sales AI</span>
        </div>
        <div className="flex-1 overflow-auto">
          <NavLinks />
        </div>
        <div className="border-t p-3">
          <div className="mb-2 truncate px-3 text-xs text-muted-foreground">{user.email}</div>
          <Button variant="ghost" size="sm" className="w-full justify-start" onClick={signOut}>
            <LogOut className="mr-2 h-4 w-4" /> Sign out
          </Button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-16 items-center gap-2 border-b bg-background/80 px-3 backdrop-blur md:px-6">
          <MobileNav />
          {/* Horizontally-scrollable action bar so trailing items remain reachable on small screens */}
          <div className="flex flex-1 items-center gap-2 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div className="flex-1 min-w-[140px]">
              <GlobalSearch />
            </div>
            <OnlineIndicator />
            <NotificationBell />
            <CurrencySwitcher />
            <Link
              to="/settings"
              aria-label="Profile & settings"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground text-sm font-semibold uppercase shadow-sm hover:opacity-90"
            >
              {(user.email ?? "U").charAt(0)}
            </Link>
          </div>
        </header>
        <main className="flex-1 overflow-auto p-4 pb-24 md:p-8 md:pb-8">
          {featureBlocked ? (
            <div className="mx-auto max-w-md rounded-2xl border bg-card p-8 text-center shadow-sm">
              <Lock className="mx-auto h-8 w-8 text-muted-foreground" />
              <h2 className="mt-3 text-lg font-semibold">Feature unavailable</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                This feature is currently turned off for your account.
              </p>
              <Button className="mt-4" onClick={() => navigate({ to: "/dashboard" })}>
                Back to dashboard
              </Button>
            </div>
          ) : (
            children
          )}
        </main>

        <MobileBottomNav />
      </div>
      <RecoverySetupPrompt />
    </div>
  );
}

function OnlineIndicator() {
  const count = useOnlineUsers();
  const { isEnabled } = usePlatformSettings();
  if (!isEnabled("online_count")) return null;
  return (
    <div
      className="flex shrink-0 items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs font-medium shadow-sm"
      title={`${count} user${count === 1 ? "" : "s"} online now`}
    >
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
      </span>
      <span className="tabular-nums">{count}</span>
      <span className="hidden sm:inline text-muted-foreground">online</span>
    </div>
  );
}

const bottomNav = [
  { to: "/dashboard", label: "Home", icon: LayoutDashboard },
  { to: "/sales", label: "Sales", icon: TrendingUp },
  { to: "/products", label: "Products", icon: Package },
  { to: "/insights", label: "AI", icon: Sparkles },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
] as const;

function MobileBottomNav() {
  const location = useLocation();
  const { isEnabled } = usePlatformSettings();
  const { isStaff, canUseFeature } = useAccess();
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);

  useEffect(() => {
    lastY.current = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const delta = y - lastY.current;
      if (Math.abs(delta) < 8) return;
      // Hide when scrolling DOWN (reading new content), show when scrolling UP
      setHidden(delta > 0 && y > 80);
      lastY.current = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const items = bottomNav.filter(({ to }) => {
    const key = ROUTE_FEATURE_KEYS[to];
    if (!key) return true;
    if (!isEnabled(key)) return false;
    if (isStaff && !canUseFeature(key)) return false;
    return true;
  });

  return (
    <nav
      aria-label="Quick navigation"
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 backdrop-blur transition-transform duration-300 md:hidden",
        hidden ? "translate-y-full" : "translate-y-0",
      )}
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul
        className="mx-auto grid max-w-md"
        style={{ gridTemplateColumns: `repeat(${Math.max(items.length, 1)}, minmax(0, 1fr))` }}
      >
        {items.map(({ to, label, icon: Icon }) => {

          const active = location.pathname === to || location.pathname.startsWith(to + "/");
          return (
            <li key={to}>
              <Link
                to={to}
                className={cn(
                  "flex flex-col items-center gap-1 px-1 py-2 text-[11px] font-medium transition-all duration-300",
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span className={cn("tab-3d", active && "tab-3d--active")}>
                  <Icon
                    className={cn(
                      "h-[18px] w-[18px] transition-colors",
                      active ? "stroke-[2.5] text-primary" : "text-muted-foreground",
                    )}
                  />
                </span>
                <span className="truncate">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
