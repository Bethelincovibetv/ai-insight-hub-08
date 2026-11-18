import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetTrigger, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { ShoppingBag, Plus, Minus, MapPin, Phone, Check, ImageIcon, Megaphone, Receipt } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/r/$slug")({
  component: Storefront,
  loader: async ({ params }) => {
    const { data: prof } = await supabase
      .from("profiles")
      .select("id, business_name, full_name, avatar_url, bio, phone, address, currency, storefront_theme, industry")
      .eq("storefront_slug", params.slug)
      .not("industry", "is", null)
      .maybeSingle();
    if (!prof) return { profile: null, items: [], announcements: [] };
    const [{ data: prods }, { data: anns }] = await Promise.all([
      supabase.from("products").select("id, name, description, price, category, image_url")
        .eq("user_id", prof.id).eq("is_available", true).order("category", { ascending: true }),
      supabase.from("storefront_announcements").select("id, title, body, created_at")
        .eq("owner_id", prof.id).eq("active", true).order("created_at", { ascending: false }).limit(5),
    ]);
    return { profile: prof as Profile, items: (prods ?? []) as MenuItem[], announcements: (anns ?? []) as Announcement[] };
  },
  head: ({ params, loaderData }) => {
    const p = loaderData?.profile;
    const ind = p?.industry || "other";
    const isRest = ind === "restaurant";
    const isRetail = ind === "retail";
    const isSvc = ind === "services";
    const name = p?.business_name || p?.full_name || params.slug;
    const tagline = (p?.storefront_theme as any)?.tagline || (p?.storefront_theme as any)?.heroHeadline;
    const fallbackDesc =
      isRest ? `Order delicious food online from ${name}. Browse our menu, place your order in seconds, and enjoy fast pickup or delivery.`
      : isRetail ? `Shop online at ${name}. Browse our products and order in seconds with fast delivery.`
      : isSvc ? `Book trusted services from ${name}. Choose a service online and we will confirm your booking in minutes.`
      : `Order online from ${name}. Browse our offerings and place an order in seconds.`;
    const desc = (p?.bio || tagline || fallbackDesc).slice(0, 158);
    const titleVerb = isRest ? "Order Food Online" : isRetail ? "Shop Online" : isSvc ? "Book Services Online" : "Order Online";
    const title = `${name} — ${titleVerb}${p?.address ? ` in ${p.address.split(",")[0]}` : ""}`;
    const image = p?.avatar_url || "/og-image.png";
    const url = typeof window !== "undefined" ? window.location.href : `https://tracksalesai.com/r/${params.slug}`;
    const items = loaderData?.items ?? [];
    const schemaType = isRest ? "Restaurant" : isRetail ? "Store" : "LocalBusiness";
    const ogType = isRest ? "restaurant.restaurant" : "website";
    const keywords = isRest
      ? `${name}, order food online, ${name} menu, restaurant near me, food delivery, online ordering`
      : isRetail ? `${name}, shop online, ${name} products, online store, buy online, delivery`
      : isSvc ? `${name}, book online, ${name} services, local services, appointment booking`
      : `${name}, order online, ${name} catalog`;
    const ldJson: any = {
      "@context": "https://schema.org",
      "@type": schemaType,
      name,
      description: desc,
      url,
      ...(p?.avatar_url && { image: p.avatar_url }),
      ...(p?.phone && { telephone: p.phone }),
      ...(p?.address && { address: { "@type": "PostalAddress", streetAddress: p.address } }),
      ...(isRest && items.length > 0 && {
        hasMenu: {
          "@type": "Menu",
          hasMenuSection: [{
            "@type": "MenuSection",
            name: "Menu",
            hasMenuItem: items.slice(0, 30).map(i => ({
              "@type": "MenuItem",
              name: i.name,
              ...(i.description && { description: i.description }),
              offers: { "@type": "Offer", price: Number(i.price), priceCurrency: p?.currency || "NGN" },
            })),
          }],
        },
        acceptsReservations: false,
        servesCuisine: (p?.storefront_theme as any)?.cuisine || "Restaurant",
      }),
      ...(!isRest && items.length > 0 && {
        makesOffer: items.slice(0, 30).map(i => ({
          "@type": "Offer",
          itemOffered: { "@type": isSvc ? "Service" : "Product", name: i.name, ...(i.description && { description: i.description }) },
          price: Number(i.price), priceCurrency: p?.currency || "NGN",
        })),
      }),
    };
    return {
      meta: [
        { title },
        { name: "description", content: desc },
        { name: "keywords", content: keywords },
        { name: "robots", content: "index, follow" },
        { property: "og:type", content: ogType },
        { property: "og:title", content: title },
        { property: "og:description", content: desc },
        { property: "og:image", content: image },
        { property: "og:url", content: url },
        { property: "og:site_name", content: name },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: desc },
        { name: "twitter:image", content: image },
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: [{ type: "application/ld+json", children: JSON.stringify(ldJson) }],
    };
  },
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
  industry: string | null;
}
interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category: string | null;
  image_url: string | null;
}
interface Announcement { id: string; title: string; body: string | null; created_at: string; }
interface SavedOrder { orderNumber: string; total: number; items: { name: string; qty: number; total: number }[]; placedAt: string; status?: string; id: string; }

const symbolFor = (c: string) => ({ NGN: "₦", USD: "$", EUR: "€", GBP: "£", GHS: "₵", KES: "KSh", ZAR: "R" } as Record<string, string>)[c] || c + " ";

type IndustryCopy = {
  itemNoun: string; itemNounPlural: string; addCta: string; placeCta: string;
  emptyMsg: string; defaultHero: string; defaultSub: string; orderConfirmMsg: string;
  speakLine: (biz: string) => string; addressLabel: string; addressPlaceholder: string;
  notesPlaceholder: string; ogType: string; schemaType: string;
};
const COPY: Record<string, IndustryCopy> = {
  restaurant: {
    itemNoun: "dish", itemNounPlural: "menu", addCta: "Add", placeCta: "Place order",
    emptyMsg: "No items available right now.",
    defaultHero: "Fresh flavors, delivered to your door.",
    defaultSub: "Browse our menu and order in seconds.",
    orderConfirmMsg: "has been notified and your food will be getting ready shortly.",
    speakLine: (b) => `Thank you for placing your order with ${b}. Your food will be getting ready shortly.`,
    addressLabel: "Delivery address (optional)", addressPlaceholder: "Leave blank for pickup",
    notesPlaceholder: "Allergies, preferences...", ogType: "restaurant.restaurant", schemaType: "Restaurant",
  },
  retail: {
    itemNoun: "product", itemNounPlural: "products", addCta: "Add to cart", placeCta: "Buy now",
    emptyMsg: "No products in stock right now.",
    defaultHero: "Quality products, delivered fast.",
    defaultSub: "Browse our catalog and order in seconds.",
    orderConfirmMsg: "has received your order and will process it shortly.",
    speakLine: (b) => `Thank you for shopping with ${b}. Your order has been received.`,
    addressLabel: "Shipping address", addressPlaceholder: "Where should we deliver?",
    notesPlaceholder: "Size, color, special requests...", ogType: "website", schemaType: "Store",
  },
  services: {
    itemNoun: "service", itemNounPlural: "services", addCta: "Select", placeCta: "Request booking",
    emptyMsg: "No services available right now.",
    defaultHero: "Book trusted services in seconds.",
    defaultSub: "Choose a service and we'll get back to you to confirm.",
    orderConfirmMsg: "has received your booking request and will contact you shortly to confirm.",
    speakLine: (b) => `Thank you for booking with ${b}. We will contact you shortly to confirm.`,
    addressLabel: "Service location / address", addressPlaceholder: "Where is the service needed?",
    notesPlaceholder: "Preferred date, time, details...", ogType: "website", schemaType: "LocalBusiness",
  },
  other: {
    itemNoun: "item", itemNounPlural: "items", addCta: "Add", placeCta: "Place order",
    emptyMsg: "Nothing available right now.",
    defaultHero: "Welcome to our store.",
    defaultSub: "Browse our offerings and place an order in seconds.",
    orderConfirmMsg: "has received your order and will be in touch shortly.",
    speakLine: (b) => `Thank you for ordering with ${b}.`,
    addressLabel: "Address (optional)", addressPlaceholder: "",
    notesPlaceholder: "Anything we should know?", ogType: "website", schemaType: "LocalBusiness",
  },
};
const copyFor = (industry: string | null | undefined) => COPY[industry || "other"] || COPY.other;

function playCelebration(businessName: string, speakLine: (b: string) => string) {
  try {
    const AC = (window.AudioContext || (window as any).webkitAudioContext);
    const ctx = new AC();
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = "triangle"; o.frequency.value = f;
      g.gain.setValueAtTime(0, now + i * 0.12);
      g.gain.linearRampToValueAtTime(0.25, now + i * 0.12 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.35);
      o.connect(g).connect(ctx.destination);
      o.start(now + i * 0.12); o.stop(now + i * 0.12 + 0.4);
    });
  } catch {}
  try {
    const u = new SpeechSynthesisUtterance(speakLine(businessName));
    u.rate = 1; u.pitch = 1.05;
    setTimeout(() => window.speechSynthesis.speak(u), 700);
  } catch {}
}

function Confetti() {
  const pieces = Array.from({ length: 60 });
  return (
    <div className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
      {pieces.map((_, i) => {
        const left = Math.random() * 100;
        const delay = Math.random() * 0.6;
        const duration = 2.2 + Math.random() * 1.5;
        const size = 6 + Math.random() * 8;
        const colors = ["#F59E0B", "#EF4444", "#10B981", "#3B82F6", "#EC4899", "#FACC15"];
        const bg = colors[i % colors.length];
        const rotate = Math.random() * 360;
        return (
          <span key={i} style={{
            position: "absolute", top: "-20px", left: `${left}%`, width: size, height: size * 0.4,
            background: bg, transform: `rotate(${rotate}deg)`, borderRadius: 2,
            animation: `confetti-fall ${duration}s linear ${delay}s forwards`,
          }} />
        );
      })}
      <style>{`@keyframes confetti-fall { to { transform: translateY(110vh) rotate(720deg); opacity: 0.8; } }`}</style>
    </div>
  );
}

function Storefront() {
  const { slug } = Route.useParams();
  const initial = Route.useLoaderData();
  const [profile, setProfile] = useState<Profile | null>(initial?.profile ?? null);
  const [items, setItems] = useState<MenuItem[]>(initial?.items ?? []);
  const [announcements, setAnnouncements] = useState<Announcement[]>(initial?.announcements ?? []);
  const [loading, setLoading] = useState(!initial?.profile);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [activeCat, setActiveCat] = useState<string>("All");
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirm, setConfirm] = useState<{ orderNumber: string; total: number } | null>(null);
  const [confetti, setConfetti] = useState(false);
  const [savedOrders, setSavedOrders] = useState<SavedOrder[]>([]);
  const [showOrders, setShowOrders] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", address: "", notes: "" });
  const ordersChRef = useRef<any>(null);

  useEffect(() => {
    // Hydrate localStorage-only state on the client
    if (typeof window === "undefined") return;
    const savedCart = localStorage.getItem(`cart-${slug}`);
    if (savedCart) setCart(JSON.parse(savedCart));
    const savedO = localStorage.getItem(`orders-${slug}`);
    if (savedO) setSavedOrders(JSON.parse(savedO));
    const savedForm = localStorage.getItem(`customer-${slug}`);
    if (savedForm) setForm(JSON.parse(savedForm));
  }, [slug]);

  useEffect(() => {
    // If loader didn't return data (rare), refetch on client
    if (initial?.profile) return;
    (async () => {
      const { data: prof } = await supabase
        .from("profiles")
        .select("id, business_name, full_name, avatar_url, bio, phone, address, currency, storefront_theme, industry")
        .eq("storefront_slug", slug)
        .not("industry", "is", null)
        .maybeSingle();
      if (!prof) { setLoading(false); return; }
      setProfile(prof as Profile);
      const [{ data: prods }, { data: anns }] = await Promise.all([
        supabase.from("products").select("id, name, description, price, category, image_url")
          .eq("user_id", prof.id).eq("is_available", true).order("category", { ascending: true }),
        supabase.from("storefront_announcements").select("id, title, body, created_at")
          .eq("owner_id", prof.id).eq("active", true).order("created_at", { ascending: false }).limit(5),
      ]);
      setItems((prods ?? []) as MenuItem[]);
      setAnnouncements((anns ?? []) as Announcement[]);
      setLoading(false);
    })();
  }, [slug, initial?.profile]);

  // Realtime: update saved order statuses
  useEffect(() => {
    if (!profile || savedOrders.length === 0) return;
    const ch = supabase.channel(`saved-orders-${slug}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "orders", filter: `owner_id=eq.${profile.id}` }, (payload: any) => {
        const updated = payload.new;
        setSavedOrders(prev => {
          const next = prev.map(o => o.id === updated.id ? { ...o, status: updated.status } : o);
          localStorage.setItem(`orders-${slug}`, JSON.stringify(next));
          return next;
        });
      }).subscribe();
    ordersChRef.current = ch;
    return () => { supabase.removeChannel(ch); };
  }, [profile, slug, savedOrders.length]);

  useEffect(() => { localStorage.setItem(`cart-${slug}`, JSON.stringify(cart)); }, [cart, slug]);

  const sym = symbolFor(profile?.currency || "NGN");
  const t = copyFor(profile?.industry);
  const theme = profile?.storefront_theme || {};
  const styleVars = {
    "--brand": theme.primaryColor || "#EA580C",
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
    // Storefront guests may create orders, but must not read customer order rows back.
    const orderId = crypto.randomUUID();
    const orderNumber = `ORD-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const { error } = await supabase.from("orders").insert({
      id: orderId,
      order_number: orderNumber,
      owner_id: profile.id,
      customer_name: form.name,
      customer_phone: form.phone || null,
      customer_address: form.address || null,
      notes: form.notes || null,
      total,
      status: "new",
    });
    if (error) { setSubmitting(false); return toast.error(error.message || "Failed to place order"); }
    const order = { id: orderId, order_number: orderNumber, total };
    const itemRows = cartList.map(i => ({
      order_id: order.id, product_id: i.id, name: i.name,
      unit_price: Number(i.price), quantity: i.qty, total: i.total,
    }));
    const { error: e2 } = await supabase.from("order_items").insert(itemRows);
    if (e2) { setSubmitting(false); return toast.error(e2.message); }

    const businessName = profile.business_name || profile.full_name || "our restaurant";
    const newSaved: SavedOrder = {
      id: order.id,
      orderNumber: order.order_number,
      total: Number(order.total),
      items: cartList.map(i => ({ name: i.name, qty: i.qty, total: i.total })),
      placedAt: new Date().toISOString(),
      status: "new",
    };
    const next = [newSaved, ...savedOrders].slice(0, 20);
    setSavedOrders(next);
    localStorage.setItem(`orders-${slug}`, JSON.stringify(next));
    localStorage.setItem(`customer-${slug}`, JSON.stringify({ name: form.name, phone: form.phone, address: form.address, notes: "" }));

    setConfirm({ orderNumber: order.order_number, total: Number(order.total) });
    setConfetti(true);
    playCelebration(businessName, t.speakLine);
    setTimeout(() => setConfetti(false), 4000);

    setCart({});
    setOpen(false);
    setSubmitting(false);
  };

  if (loading) return <div className="flex min-h-screen items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>;
  if (!profile) return <div className="flex min-h-screen items-center justify-center p-8 text-center"><div><h1 className="text-2xl font-bold">Storefront not found</h1><p className="text-muted-foreground mt-2">This link is invalid or no longer active.</p></div></div>;

  const name = profile.business_name || profile.full_name || "Our Restaurant";

  return (
    <div className="min-h-screen" style={{ ...styleVars, background: "var(--surface)", color: "var(--ink)" }}>
      {confetti && <Confetti />}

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
            <div className="flex-1">
              <h1 className="text-3xl md:text-5xl font-extrabold drop-shadow leading-tight">{name}</h1>
              {theme.tagline && <p className="text-white/85 text-sm md:text-base">{theme.tagline}</p>}
            </div>
            {savedOrders.length > 0 && (
              <button onClick={() => setShowOrders(true)} className="hidden md:inline-flex items-center gap-1.5 bg-white/20 hover:bg-white/30 backdrop-blur px-3 py-2 rounded-full text-sm">
                <Receipt className="h-4 w-4" /> My orders ({savedOrders.length})
              </button>
            )}
          </div>
          <h2 className="text-xl md:text-3xl font-semibold max-w-2xl drop-shadow">{theme.heroHeadline || t.defaultHero}</h2>
          <p className="mt-2 text-white/85 max-w-xl">{theme.heroSubcopy || profile.bio || t.defaultSub}</p>
          <div className="mt-4 flex flex-wrap gap-3 text-sm">
            {profile.address && <span className="inline-flex items-center gap-1.5 bg-white/15 backdrop-blur px-3 py-1.5 rounded-full"><MapPin className="h-4 w-4" /> {profile.address}</span>}
            {profile.phone && <a href={`tel:${profile.phone}`} className="inline-flex items-center gap-1.5 bg-white/15 backdrop-blur px-3 py-1.5 rounded-full"><Phone className="h-4 w-4" /> {profile.phone}</a>}
            {savedOrders.length > 0 && (
              <button onClick={() => setShowOrders(true)} className="md:hidden inline-flex items-center gap-1.5 bg-white/20 px-3 py-1.5 rounded-full">
                <Receipt className="h-4 w-4" /> My orders ({savedOrders.length})
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Announcements */}
      {announcements.length > 0 && (
        <div className="max-w-5xl mx-auto px-4 pt-4">
          {announcements.map(a => (
            <div key={a.id} className="flex gap-3 items-start rounded-xl p-3 mb-2 border-l-4 shadow-sm" style={{ borderColor: "var(--accent)", background: "rgba(245, 158, 11, 0.08)" }}>
              <Megaphone className="h-5 w-5 mt-0.5 shrink-0" style={{ color: "var(--brand)" }} />
              <div className="flex-1">
                <div className="font-semibold">{a.title}</div>
                {a.body && <div className="text-sm opacity-80 whitespace-pre-wrap">{a.body}</div>}
              </div>
            </div>
          ))}
        </div>
      )}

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
          <div className="text-center py-16 opacity-70">{t.emptyMsg}</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visible.map(item => (
              <article key={item.id} className="bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-lg transition border border-black/5 flex flex-col">
                <div className="aspect-[4/3] bg-black/5 relative overflow-hidden">
                  {item.image_url ? <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" loading="lazy" /> : <div className="w-full h-full grid place-items-center text-black/30"><ImageIcon className="h-10 w-10" /></div>}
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
                        <Button size="icon" className="h-8 w-8 text-white" style={{ background: "var(--brand)" }} onClick={() => add(item.id)}><Plus className="h-3.5 w-3.5" /></Button>
                      </div>
                    ) : (
                      <Button size="sm" className="rounded-full text-white" style={{ background: "var(--brand)" }} onClick={() => add(item.id)}><Plus className="h-3.5 w-3.5 mr-1" /> {t.addCta}</Button>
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
            <button
              className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 px-7 py-4 rounded-full text-white font-bold shadow-2xl flex items-center gap-3 ring-4 ring-orange-300/60 animate-pulse-glow"
              style={{ background: "linear-gradient(135deg, #F97316, #EA580C)" }}
            >
              <ShoppingBag className="h-5 w-5" />
              <span>View cart • {cartCount} {t.itemNoun}{cartCount !== 1 ? "s" : ""}</span>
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
                <div><Label>{t.addressLabel}</Label><Input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} placeholder={t.addressPlaceholder} /></div>
                <div><Label>Notes</Label><Textarea rows={2} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} placeholder={t.notesPlaceholder} /></div>
              </div>
              <Button
                className="w-full text-white text-base h-14 rounded-xl font-bold shadow-lg ring-2 ring-orange-300/60"
                style={{ background: "linear-gradient(135deg, #F97316, #EA580C)" }}
                onClick={placeOrder}
                disabled={submitting}
              >
                {submitting ? "Sending..." : `${t.placeCta} • ${sym}${total.toLocaleString()}`}
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      )}

      {/* My placed orders drawer */}
      <Sheet open={showOrders} onOpenChange={setShowOrders}>
        <SheetContent side="right" className="overflow-y-auto">
          <SheetHeader><SheetTitle>My orders at {name}</SheetTitle></SheetHeader>
          <div className="space-y-3 mt-4">
            {savedOrders.length === 0 ? (
              <p className="text-sm text-muted-foreground">No orders yet.</p>
            ) : savedOrders.map(o => (
              <div key={o.id} className="rounded-xl border p-3">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <div className="font-mono text-xs text-muted-foreground">{o.orderNumber}</div>
                    <div className="text-xs mt-0.5">{new Date(o.placedAt).toLocaleString()}</div>
                  </div>
                  <Badge className="capitalize" style={{ background: "var(--brand)", color: "white" }}>{o.status || "new"}</Badge>
                </div>
                <div className="mt-2 text-sm space-y-0.5">
                  {o.items.map((it, i) => <div key={i} className="flex justify-between"><span>{it.qty}× {it.name}</span><span>{sym}{it.total.toLocaleString()}</span></div>)}
                </div>
                <div className="mt-2 pt-2 border-t flex justify-between font-bold"><span>Total</span><span>{sym}{o.total.toLocaleString()}</span></div>
              </div>
            ))}
          </div>
        </SheetContent>
      </Sheet>

      {/* Confirmation */}
      {confirm && (
        <div className="fixed inset-0 z-50 bg-black/60 grid place-items-center p-4" onClick={() => setConfirm(null)}>
          <div className="bg-white rounded-3xl max-w-md w-full p-6 text-center animate-scale-in" onClick={e => e.stopPropagation()}>
            <div className="mx-auto h-16 w-16 rounded-full grid place-items-center mb-4" style={{ background: "var(--brand)" }}><Check className="h-8 w-8 text-white" /></div>
            <h2 className="text-2xl font-bold">🎉 {profile?.industry === "services" ? "Booking sent!" : "Order placed!"}</h2>
            <p className="text-muted-foreground mt-1">Reference: <span className="font-mono font-semibold">{confirm.orderNumber}</span></p>
            <p className="mt-2">Thank you! {name} {t.orderConfirmMsg}</p>
            <p className="text-2xl font-extrabold mt-3" style={{ color: "var(--brand)" }}>{sym}{confirm.total.toLocaleString()}</p>
            <Button className="mt-5 w-full" onClick={() => setConfirm(null)}>Continue browsing</Button>
          </div>
        </div>
      )}

      <style>{`@keyframes pulse-glow { 0%,100% { box-shadow: 0 10px 30px rgba(234,88,12,0.4), 0 0 0 4px rgba(253,186,116,0.5); } 50% { box-shadow: 0 14px 40px rgba(234,88,12,0.6), 0 0 0 8px rgba(253,186,116,0.3); } } .animate-pulse-glow { animation: pulse-glow 2s ease-in-out infinite; }`}</style>

      <footer className="text-center py-8 text-sm opacity-60">Powered by Track Sales AI</footer>
    </div>
  );
}
