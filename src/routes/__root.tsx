import { Outlet, Link, createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";
import { AuthProvider } from "@/hooks/useAuth";
import { AccessProvider, useAccess } from "@/hooks/useAccess";
import { CurrencyProvider } from "@/lib/currency";
import { PlatformSettingsProvider } from "@/hooks/usePlatformSettings";
import { Toaster } from "@/components/ui/sonner";
import { PWAInstallPrompt } from "@/components/PWAInstallPrompt";
import { PWARegister } from "@/components/PWARegister";
import { VisitorTracker } from "@/components/VisitorTracker";

import appCss from "../styles.css?url";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#2563eb" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "apple-mobile-web-app-title", content: "Track Sales AI" },
      { name: "mobile-web-app-capable", content: "yes" },
      { title: "Track Sales AI — AI-Powered CRM & Sales Tracker for Small Business" },
      {
        name: "description",
        content:
          "Track Sales AI is the AI-powered CRM and sales tracker for small businesses. Manage customers, products, stock, invoices and get smart insights — all in one app.",
      },
      {
        name: "keywords",
        content:
          "AI CRM, sales tracker, small business CRM, inventory management, customer management, sales analytics, AI business insights, TracksalesAI",
      },
      { name: "author", content: "Track Sales AI" },
      { name: "robots", content: "index, follow" },
      { property: "og:title", content: "Track Sales AI — AI-Powered CRM & Sales Tracker" },
      {
        property: "og:description",
        content:
          "Smarter Insights. Stronger Relationships. Better Growth — for every small business.",
      },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Track Sales AI" },
      { property: "og:image", content: "/og-image.png" },
      { property: "og:image:width", content: "1536" },
      { property: "og:image:height", content: "1024" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Track Sales AI — AI-Powered CRM & Sales Tracker" },
      {
        name: "twitter:description",
        content: "Smarter Insights. Stronger Relationships. Better Growth.",
      },
      { name: "twitter:image", content: "/og-image.png" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  return (
    <AuthProvider>
      <AccessProvider>
        <CurrencyProvider>
          <PlatformSettingsProvider>
            <GlobalAccessGate>
              <VisitorTracker />
              <Outlet />
            </GlobalAccessGate>
            <Toaster richColors position="top-right" />
            <PWAInstallPrompt />
            <PWARegister />
          </PlatformSettingsProvider>
        </CurrencyProvider>
      </AccessProvider>
    </AuthProvider>
  );
}

function GlobalAccessGate({ children }: { children: React.ReactNode }) {
  const { loading } = useAccess();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return <>{children}</>;
}
