import { createFileRoute, Outlet, useLocation } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { useCurrency } from "@/lib/currency";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Users as UsersIcon, ShoppingBag, Package, Receipt, MessageSquare, FileText, CreditCard } from "lucide-react";
import { Link } from "@tanstack/react-router";

export const Route = createFileRoute("/admin")({
  component: AdminOverview,
});

function AdminOverview() {
  const location = useLocation();
  const { format } = useCurrency();
  const [stats, setStats] = useState({ users: 0, customers: 0, products: 0, sales: 0, expenses: 0, invoices: 0, feedback: 0 });

  if (location.pathname !== "/admin") {
    return <Outlet />;
  }

  useEffect(() => {
    (async () => {
      const [u, c, p, s, e, i, f] = await Promise.all([
        supabase.from("profiles").select("id", { count: "exact", head: true }),
        supabase.from("customers").select("id", { count: "exact", head: true }),
        supabase.from("products").select("id", { count: "exact", head: true }),
        supabase.from("sales").select("total"),
        supabase.from("expenses").select("amount"),
        supabase.from("invoices").select("id", { count: "exact", head: true }),
        supabase.from("feedback").select("id", { count: "exact", head: true }),
      ]);
      setStats({
        users: u.count ?? 0,
        customers: c.count ?? 0,
        products: p.count ?? 0,
        sales: (s.data ?? []).reduce((acc, x: { total: number }) => acc + Number(x.total ?? 0), 0),
        expenses: (e.data ?? []).reduce((acc, x: { amount: number }) => acc + Number(x.amount ?? 0), 0),
        invoices: i.count ?? 0,
        feedback: f.count ?? 0,
      });
    })();
  }, []);

  const cards = [
    { to: "/admin/users", label: "Users", icon: UsersIcon, value: stats.users.toString() },
    { to: "/admin/users", label: "Customers", icon: UsersIcon, value: stats.customers.toString() },
    { to: "/admin/products", label: "Products", icon: Package, value: stats.products.toString() },
    { to: "/admin/sales", label: "Total Sales", icon: ShoppingBag, value: format(stats.sales) },
    { to: "/admin/expenses", label: "Total Expenses", icon: Receipt, value: format(stats.expenses) },
    { to: "/admin/invoices", label: "Invoices", icon: FileText, value: stats.invoices.toString() },
    { to: "/admin/feedback", label: "Feedback", icon: MessageSquare, value: stats.feedback.toString() },
    { to: "/admin/subscriptions", label: "Subscriptions", icon: CreditCard, value: "Manage" },
  ];

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Platform Overview</h1>
          <p className="text-sm text-muted-foreground">Full-platform statistics and quick links to manage every business.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((c) => (
            <Link key={c.label} to={c.to as "/admin/users"}>
              <Card className="transition hover:shadow-md">
                <CardContent className="p-4">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground"><c.icon className="h-4 w-4" />{c.label}</div>
                  <div className="mt-1 text-2xl font-bold">{c.value}</div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </AdminShell>
  );
}
