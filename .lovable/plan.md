
# Restaurant Storefront Feature

Add an "Industry" field to business profile. When set to **Restaurant**, unlock a public, beautifully-designed, shareable storefront where customers can browse the menu, place orders, and the restaurant gets notified.

## 1. Database (migration)

- `profiles.industry` (text, nullable) — values: `restaurant`, `retail`, `services`, `other`.
- `profiles.storefront_slug` (text, unique, nullable) — used in public URL.
- `profiles.storefront_theme` (jsonb, nullable) — AI-generated colors/hero copy/tagline derived from business details + logo.
- `products.is_available` (bool, default true), `products.description` (text) — for menu display (image_url already exists).
- New table `orders`:
  - `id`, `owner_id` (restaurant), `customer_name`, `customer_phone`, `customer_address` (nullable, for delivery), `notes`, `status` (`new` | `preparing` | `ready` | `completed` | `cancelled`), `total`, `created_at`.
- New table `order_items`: `id`, `order_id`, `product_id`, `name`, `unit_price`, `quantity`, `total`.
- RLS:
  - Owners/team manage their own orders & items (via `is_member_of`).
  - Public (anon) can `INSERT` into `orders` + `order_items` only when the target `owner_id` belongs to a profile with `industry='restaurant'`.
  - Public (anon) can `SELECT` profiles where `industry='restaurant'` (limited columns via a view) and `products` where `owner_id` matches a restaurant profile and `is_available=true`.

## 2. Settings UI

In `settings.tsx`, add:
- Industry select (Restaurant / Retail / Services / Other).
- When Restaurant: show storefront slug input (auto-suggest from business name), copy-to-clipboard shareable link `{origin}/r/{slug}`, and a "Regenerate site design with AI" button.
- "Regenerate" calls a new edge function `storefront-design` that uses Lovable AI (gemini-3-flash-preview) to produce JSON `{ primaryColor, accentColor, tagline, heroHeadline, heroSubcopy, fontPair }` from business name + bio + logo description. Saved to `profiles.storefront_theme`.

## 3. Products page

Show extra fields when industry=restaurant: `description`, `is_available` toggle. Re-label as "Menu items" in nav/headings.

## 4. Public storefront route `src/routes/r.$slug.tsx`

- Loader fetches profile by slug + products via anon key.
- Beautifully designed page using `storefront_theme` tokens applied via inline CSS vars:
  - Hero with logo, headline, tagline, gradient background.
  - Sticky category chips (derived from `product.category`).
  - Menu grid: card per item with image, name, description, price, "Add" button.
  - Floating cart drawer (Sheet) with quantities, customer name/phone/address (optional), notes, "Place order".
- On submit: insert order + items via anon Supabase client, show invoice receipt with order #, items, total, and a "Save as PDF" using existing `invoicePdf` lib (light adaptation).
- Responsive mobile-first; horizontal slider for "Featured" items using existing carousel component.

## 5. Notifications

- DB trigger `notify_owner_on_new_order`: on `orders` insert, insert a `notifications` row to the restaurant owner ("New order from {customer_name} — ₦{total}").
- Existing `NotificationBell` will surface it; existing realtime channel works.

## 6. Orders management

New route `src/routes/orders.tsx` (visible in nav only when industry=restaurant):
- List orders with filters by status, click to expand items, status update buttons.
- Realtime subscription to `orders` table.

## 7. Nav

`AppShell` reads industry; if `restaurant`, shows "Menu" (→ products), "Orders" (→ /orders), "Storefront" (→ external link to `/r/{slug}`).

## Technical notes

- Public storefront uses the standard browser supabase client (anon key) — RLS enforces what's visible.
- Edge function `storefront-design` reads `LOVABLE_API_KEY`, returns JSON via tool-calling.
- Cart state kept in component state + `localStorage` keyed by slug.
- No Stripe — orders are "pay on delivery / contact" style; restaurant follows up. (Can add payments later.)

After approval I'll run the migration, then build edge function + routes + UI.
