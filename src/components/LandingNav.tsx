import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Menu, X, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import logo from "@/assets/logo.png";

const links = [
  { to: "/", label: "Home" },
  { to: "/pricing", label: "Pricing" },
  { to: "/faq", label: "FAQ" },
  { to: "/api-docs", label: "Developers" },
  { to: "/contact", label: "Contact" },
] as const;

async function shareApp() {
  const url = typeof window !== "undefined" ? window.location.origin : "https://tracksalesai.com";
  const data = {
    title: "Track Sales AI",
    text: "Run your hustle with clarity. Track sales, expenses and stock — with an AI helper.",
    url,
  };
  try {
    if (typeof navigator !== "undefined" && (navigator as any).share) {
      await (navigator as any).share(data);
    } else {
      await navigator.clipboard.writeText(`${data.text} ${url}`);
      toast.success("Invite link copied!");
    }
  } catch { /* user cancelled */ }
}

export function LandingNav() {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
        <Link to="/" className="flex items-center gap-2">
          <img src={logo} alt="Track Sales AI logo" width={32} height={32} className="h-8 w-8 rounded-lg object-contain" />
          <span className="text-lg font-semibold">Track Sales AI</span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {links.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
              activeProps={{ className: "rounded-md px-3 py-2 text-sm font-medium text-foreground bg-accent" }}
              activeOptions={{ exact: true }}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={shareApp} className="hidden sm:inline-flex">
            <Share2 className="mr-1.5 h-4 w-4" /> Invite
          </Button>
          <Button asChild size="sm">
            <Link to="/auth">Sign in</Link>
          </Button>
          <button
            type="button"
            aria-label="Toggle menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border md:hidden"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t bg-background md:hidden">
          <nav className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-3">
            {links.map((l) => (
              <Link
                key={l.to}
                to={l.to}
                onClick={() => setOpen(false)}
                className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                activeProps={{ className: "rounded-md px-3 py-2 text-sm font-medium text-foreground bg-accent" }}
                activeOptions={{ exact: true }}
              >
                {l.label}
              </Link>
            ))}
            <button
              type="button"
              onClick={() => { setOpen(false); shareApp(); }}
              className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <Share2 className="h-4 w-4" /> Invite a friend
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
