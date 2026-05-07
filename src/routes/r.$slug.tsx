import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetTrigger, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { ShoppingBag, Plus, Minus, MapPin, Phone, Check, ImageIcon } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/r/$slug")({
  component: Storefront,
  head: ({ params }) => ({ meta: [{ title: `${params.slug} — Order online` }] }),
});

interface Profile {
  id: string;
  business_name: string | null;
  full_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  phone: string | null;
  address: string | null;
  currency: string;
  storefront_theme: Record<string, string> | null;
}
interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category: string | null;
  image_url: string | null;
}

const symbolFor = (c: string) => ({ NGN: "₦", USD: "$", EUR: "€", GBP: "£", GHS: "₵", KES: "KSh", ZAR: "R" } as Record<string, string>)[c] || c + " ";

function Storefront() {
  const { slug } = Route.useParams();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [activeCat, setActiveCat] = useState<string>("All");
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirm, setConfirm] = useState<{ orderNumber: string; total: number } | null>(null);
  const [form, setForm] = useState({ name: "", phone: "", address: "", notes: "" });

  useEffect(() => {
    (async () => {
      const { data: prof } = await supabase
        .from("profiles")
        .select("id, business_name, full_name, avatar_url, bio, phone, address, currency, storefront_theme")
        .eq("storefront_slug", slug)
        .eq("industry", "restaurant")
        .maybeSingle();
      if (!prof) { setLoading(false); return; }
      setProfile(prof as Profile);
      const { data: prods } = await supabase
        .from("products")
        .select("id, name, description, price, category, image_url")
        .eq("user_id", prof.id)
        .eq("is_available", true)
        .order("category", { ascending: true });
      setItems((prods ?? []) as MenuItem[]);
      setLoading(false);
      const saved = localStorage.getItem(`cart-${slug}`);
      if (saved) setCart(JSON.parse(saved));
    })();
  }, [slug]);

  useEffect(() => { localStorage.setItem(`cart-${slug}`, JSON.stringify(cart)); }, [cart, slug]);

  const sym = symbolFor(profile?.currency || "NGN");
  const theme = profile?.storefront_theme || {};
  const styleVars = {
    "--brand": theme.primaryColor || "#C2410C",
    "--accent": theme.accentColor || "#F59E0B",
    "--surface": theme.bgColor || "#FFFBF5",
    "--ink": theme.textColor || "#1F1300",
  } as React.CSSProperties;

  const cats = useMemo(() => ["All", ...Array.from(new Set(items.map(i => i.category).filter(Boolean) as string[]))], [items]);
  const visible = activeCat === "All" ? items : items.filter(i => i.category === activeCat);
  const cartList = items.filter(i => cart[i.id]).map(i => ({ ...i, qty: cart[i.id], total: cart[i.id] * Number(i.price) }));
  const total = cartList.reduce((s, i) => s + i.total, 0);
  const cartCount = Object.values(cart).reduce((a, b) => a + b, 0);

  const add = (id: string) => setCart(c => ({ ...c, [id]: (c[id] || 0) + 1 }));
  const sub = (id: string) => setCart(c => { const n = { ...c }; if ((n[id] || 0) <= 1) delete n[id]; else n[id]--; return n; });

  const placeOrder = async () => {
    if (!profile || cartList.length === 0) return;
    if (!form.name.trim()) return toast.error("Please enter your name");
    setSubmitting(true);
    const { data: order, error } = await supabase.from("orders").insert({
      owner_id: profile.id,
      customer_name: form.name,
      customer_phone: form.phone || null,
      customer_address: form.address || null,
      notes: form.notes || null,
      total,
      status: "new",
    }).select("id, order_number, total").single();
    if (error || !order) { setSubmitting(false); return toast.error(error?.message || "Failed to place order"); }
    const itemRows = cartList.map(i => ({
      order_id: order.id, product_id: i.id, name: i.name,
      unit_price: Number(i.price), quantity: i.qty, total: i.total,
    }));
    const { error: e2 } = await supabase.from("order_items").insert(itemRows);
    if (e2) { setSubmitting(false); return toast.error(e2.message); }
    setConfirm({ orderNumber: order.order_number, total: Number(order.total) });
    setCart({});
    setOpen(false);
    setSubmitting(false);
  };

  if (loading) return <div className="flex min-h-screen items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>;
  if (!profile) return <div className="flex min-h-screen items-center justify-center p-8 text-center"><div><h1 className="text-2xl font-bold">Restaurant not found</h1><p className="text-muted-foreground mt-2">This storefront link is invalid.</p></div></div>;

  const name = profile.business_name || profile.full_name || "Our Restaurant";

  return (
    <div className="min-h-screen" style={{ ...styleVars, background: "var(--surface)", color: "var(--ink)" }}>
      {/* Hero */}
      <header className="relative overflow-hidden">
        <div className="absolute inset-0" style={{ background: "linear-gradient(135deg, var(--brand), var(--accent))", opacity: 0.95 }} />
        <div className="absolute inset-0 opacity-20" style={{ background: "radial-gradient(circle at 20% 20%, white, transparent 50%)" }} />
        <div className="relative px-5 py-12 md:px-10 md:py-20 max-w-5xl mx-auto text-white">
          <div className="flex items-center gap-4 mb-6">
            {profile.avatar_url ? (
              <img src={profile.avatar_url} alt={name} className="h-16 w-16 md:h-20 md:w-20 rounded-2xl object-cover ring-4 ring-white/40 shadow-xl" />
            ) : (
              <div className="h-16 w-16 md:h-20 md:w-20 rounded-2xl bg-white/20 grid place-items-center text-2xl font-bold">{name[0]}</div>
            )}
            <div>
              <h1 className="text-3xl md:text-5xl font-extrabold drop-shadow leading-tight">{name}</h1>
              {theme.tagline && <p className="text-white/85 text-sm md:text-base">{theme.tagline}</p>}
            </div>
          </div>
          <h2 className="text-xl md:text-3xl font-semibold max-w-2xl drop-shadow">{theme.heroHeadline || "Fresh flavors, delivered to your door."}</h2>
          <p className="mt-2 text-white/85 max-w-xl">{theme.heroSubcopy || profile.bio || "Browse our menu and order in seconds."}</p>
          <div className="mt-4 flex flex-wrap gap-3 text-sm">
            {profile.address && <span className="inline-flex items-center gap-1.5 bg-white/15 backdrop-blur px-3 py-1.5 rounded-full"><MapPin className="h-4 w-4" /> {profile.address}</span>}
            {profile.phone && <a href={`tel:${profile.phone}`} className="inline-flex items-center gap-1.5 bg-white/15 backdrop-blur px-3 py-1.5 rounded-full"><Phone className="h-4 w-4" /> {profile.phone}</a>}
          </div>
        </div>
      </header>

      {/* Categories */}
      {cats.length > 1 && (
        <div className="sticky top-0 z-20 backdrop-blur bg-[color:var(--surface)]/85 border-b border-black/5">
          <div className="max-w-5xl mx-auto px-3 py-3 flex gap-2 overflow-x-auto no-scrollbar">
            {cats.map(c => (
              <button key={c} onClick={() => setActiveCat(c)}
                className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium transition ${activeCat === c ? "text-white shadow" : "bg-black/5 hover:bg-black/10"}`}
                style={activeCat === c ? { background: "var(--brand)" } : {}}>{c}</button>
            ))}
          </div>
        </div>
      )}

      {/* Menu */}
      <main className="max-w-5xl mx-auto px-4 py-6 pb-32">
        {visible.length === 0 ? (
          <div className="text-center py-16 opacity-70">No items available right now.</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visible.map(item => (
              <article key={item.id} className="bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-lg transition border border-black/5 flex flex-col">
                <div className="aspect-[4/3] bg-black/5 relative overflow-hidden">
                  {item.image_url ? <img src={item.image_url} alt={item.name} className="w-full h-full object-cover transition group-hover:scale-105" loading="lazy" /> : <div className="w-full h-full grid place-items-center text-black/30"><ImageIcon className="h-10 w-10" /></div>}
                  {item.category && <Badge className="absolute top-2 left-2 bg-white/90 text-black border-0">{item.category}</Badge>}
                </div>
                <div className="p-4 flex-1 flex flex-col">
                  <h3 className="font-bold text-lg leading-tight">{item.name}</h3>
                  {item.description && <p className="text-sm opacity-70 mt-1 line-clamp-2">{item.description}</p>}
                  <div className="mt-auto pt-3 flex items-center justify-between">
                    <span className="text-lg font-extrabold" style={{ color: "var(--brand)" }}>{sym}{Number(item.price).toLocaleString()}</span>
                    {cart[item.id] ? (
                      <div className="flex items-center gap-2">
                        <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => sub(item.id)}><Minus className="h-3.5 w-3.5" /></Button>
                        <span className="font-semibold w-6 text-center">{cart[item.id]}</span>
                        <Button size="icon" className="h-8 w-8" style={{ background: "var(--brand)" }} onClick={() => add(item.id)}><Plus className="h-3.5 w-3.5" /></Button>
                      </div>
                    ) : (
                      <Button size="sm" className="rounded-full" style={{ background: "var(--brand)" }} onClick={() => add(item.id)}><Plus className="h-3.5 w-3.5 mr-1" /> Add</Button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      {/* Floating cart */}
      {cartCount > 0 && (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <button className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 px-6 py-3 rounded-full text-white font-semibold shadow-2xl flex items-center gap-3" style={{ background: "var(--brand)" }}>
              <ShoppingBag className="h-5 w-5" />
              <span>{cartCount} item{cartCount !== 1 ? "s" : ""}</span>
              <span className="opacity-80">•</span>
              <span>{sym}{total.toLocaleString()}</span>
            </button>
          </SheetTrigger>
          <SheetContent side="bottom" className="rounded-t-3xl max-h-[90vh] overflow-y-auto">
            <SheetHeader><SheetTitle>Your order</SheetTitle></SheetHeader>
            <div className="space-y-3 mt-4">
              {cartList.map(i => (
                <div key={i.id} className="flex items-center gap-3 p-2 rounded-xl border">
                  {i.image_url ? <img src={i.image_url} alt={i.name} className="h-14 w-14 rounded-lg object-cover" /> : <div className="h-14 w-14 rounded-lg bg-muted" />}
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{i.name}</div>
                    <div className="text-sm text-muted-foreground">{sym}{Number(i.price).toLocaleString()} × {i.qty}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => sub(i.id)}><Minus className="h-3.5 w-3.5" /></Button>
                    <span className="w-6 text-center font-medium">{i.qty}</span>
                    <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => add(i.id)}><Plus className="h-3.5 w-3.5" /></Button>
                  </div>
                </div>
              ))}
              <div className="border-t pt-3 flex justify-between text-lg font-bold"><span>Total</span><span>{sym}{total.toLocaleString()}</span></div>

              <div className="grid gap-3 pt-2">
                <div><Label>Your name *</Label><Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></div>
                <div><Label>Phone</Label><Input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="For order updates" /></div>
                <div><Label>Delivery address (optional)</Label><Input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} placeholder="Leave blank for pickup" /></div>
                <div><Label>Notes</Label><Textarea rows={2} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} placeholder="Allergies, preferences..." /></div>
              </div>
              <Button className="w-full text-white text-base h-12 rounded-xl" style={{ background: "var(--brand)" }} onClick={placeOrder} disabled={submitting}>
                {submitting ? "Placing..." : `Place order • ${sym}${total.toLocaleString()}`}
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      )}

      {/* Confirmation */}
      {confirm && (
        <div className="fixed inset-0 z-50 bg-black/60 grid place-items-center p-4" onClick={() => setConfirm(null)}>
          <div className="bg-white rounded-3xl max-w-md w-full p-6 text-center" onClick={e => e.stopPropagation()}>
            <div className="mx-auto h-16 w-16 rounded-full grid place-items-center mb-4" style={{ background: "var(--brand)" }}><Check className="h-8 w-8 text-white" /></div>
            <h2 className="text-2xl font-bold">Order placed!</h2>
            <p className="text-muted-foreground mt-1">Reference: <span className="font-mono font-semibold">{confirm.orderNumber}</span></p>
            <p className="mt-2">{name} has been notified and will contact you shortly.</p>
            <p className="text-2xl font-extrabold mt-3" style={{ color: "var(--brand)" }}>{sym}{confirm.total.toLocaleString()}</p>
            <Button className="mt-5 w-full" onClick={() => setConfirm(null)}>Continue browsing</Button>
          </div>
        </div>
      )}

      <footer className="text-center py-8 text-sm opacity-60">Powered by Track Sales AI</footer>
    </div>
  );
}
