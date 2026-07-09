This is a large, multi-part request. I'll group it into phases so we can ship reliably. Please confirm or reprioritize before I start building.

## Phase 1 — Quick wins (UI/cleanup)

1. Remove the "Developer" link from the landing page navigation.
2. Remove the profile photo upload step from registration.
3. Make the main app sidebar menu buttons colorful / 3D-styled (gradient + shadow + hover lift), keeping current brand palette.
4. Apply the same colorful/3D treatment to the Admin sidebar menu.
5. Fix AI chat (Insights) mobile layout so bubbles/input never overflow horizontally on 360px screens; restyle bubbles WhatsApp-style (tail, tight spacing, own-message right aligned in primary, others left in muted).

##  Visitor tracking

- New `site_visits` table (id, path, session_id, user_id nullable, referrer, user_agent, country nullable, created_at) with RLS: insert allowed for anon+auth, select only for admins.
- Lightweight client tracker in `__root.tsx` that logs one row per route change (dedupes per session+path within 30 min).
- New admin route `/admin/visitors` with:
  - KPI cards: Total visits, Unique sessions, Signed-in visits, Today / 7d / 30d.
  - Line chart of visits over time (recharts).
  - Top pages, top referrers, device breakdown.
- Link added to Admin sidebar.

## Phase 2 — Real-time online users

- New `presence` channel via Supabase Realtime (`supabase.channel('online', { config: { presence: { key: userId } } })`).
- Small "N online" indicator in AppShell header for every signed-in user.
- Admin toggle in `platform_settings` (`show_online_count boolean`) — when off, hide the indicator for everyone.
- Toggle lives in `/admin/settings`.

## Phase 2 — Support desk (WhatsApp-style)

- In `support_messages`, add: `reply_to_id uuid null`, `attachment_url text null`, `attachment_type text null`.
- New storage bucket `support-attachments` (private, signed URLs).
- Rework support agent inbox (`/admin/support` or `/support-inbox`) into two-pane WhatsApp layout:
  - Left: thread list showing business avatar (profiles.avatar_url), business_name, last message preview, unread badge, timestamp.
  - Right: chat pane — bubbles left/right, own = primary, other = muted, message tails, timestamps, read receipts.
- Features:
  - Swipe-to-reply on mobile (touch drag) + click-to-reply on desktop; quoted message shown above composer and as a quoted block in the sent message.
  - Emoji picker (emoji-mart or emoji-picker-react).
  - Image/file upload with preview and inline rendering.
  - Auto-scroll, "typing…" indicator (presence-based), realtime new-message subscription already exists — extend it.
- Apply same bubble styling to the user-facing `/chat` view.

## Phase 3— Staff login + row-level scoping

- Staff already provisioned via `manage-staff` edge function. Confirm staff can sign in with their provided password (they can — Supabase auth user is created). Add a "Staff Login" hint on `/auth`.
- Audit RLS on all business tables (sales, expenses, customers, products, invoices, orders, appointments) to ensure staff see only the owner's rows via `is_member_of(owner_id, auth.uid())`. Add missing policies where needed.
- Verify `useAccess` gates UI features by `staffMembership.allowed_features`.

## Phase 4— Expanded role management

- Extend `app_role` enum: add `support_admin` (exists), plus granular admin scopes: `admin_users`, `admin_billing`, `admin_content`, `admin_support`, `admin_visitors`.
- New admin page `/admin/roles` where a full `admin` can:
  - Search users, assign/revoke any role from the enum.
  - See a matrix of who has what.
- Update `AdminShell` nav gating so each admin page requires its specific role via `has_role`.

## Technical notes

- All schema changes in one migration per phase with proper GRANTs.
- Realtime: enable publication on new tables that need it (`support_messages` already, add `notifications` if not, `site_visits` not needed).
- Colorful menu = new CSS token set (`--menu-grad-1..N`) mapped to nav items; no hardcoded colors in components.
- Storage bucket for support attachments = private + signed URLs, with RLS policies scoping by thread ownership.

## Questions before I start

1. Should I do all 6 phases in this turn (large change, ~15–20 files), or ship Phase 1+2+3 now and the rest next turn?
2. For the colorful/3D menu — do you want a **vibrant multi-color** look (each menu item a different gradient) or **single brand gradient** with 3D depth? I'll default to multi-color per item since you said "colorful".
3. For visitor tracking, is anonymous (no cookie consent banner) OK, or do you need a consent prompt first? Defaulting to anonymous session-id in localStorage.
4. New admin roles — is the list above (`admin_users`, `admin_billing`, `admin_content`, `admin_support`, `admin_visitors`) the right split, or do you want different scopes? 

Do  phase aside from 6🙏