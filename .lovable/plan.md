# Plan: Staff access, realtime chats, community threads, and UI polish

This is a large multi-feature request. I'll ship it in one pass, grouped into 6 focused areas.

## 1. Staff inherit owner's plan (unlock)

- `useAccess` / `useSubscription`: when the signed-in user is a staff member of a business (`business_members.member_user_id = auth.uid()`), resolve the subscription/plan from the **owner** (`business_owner_for(auth.uid())`), not the staff user.
- Result: assigned staff can access every feature the owner has, without their own subscription. Lock screen is skipped for staff.

## 2. Admin shell polish

- `AdminShell`: make the side/nav scrollable (`overflow-y-auto` on the menu container, sticky header) so admin can scroll top ↔ bottom on long menus.
- Add a persistent "← Back to user portal" button in the admin header that routes to `/dashboard`.

## 3. Visitor tracking — verify & fix

- Confirm `VisitorTracker` fires on every route change (subscribe to router location, not just mount).
- De-dupe by `session_id + path` within a 30-min window client-side to avoid double-counting SPA transitions.
- Ensure `/admin/visitors` query orders correctly and handles empty state.

## 4. Realtime + WhatsApp-style polish for Support & AI chats

- Enable Realtime on `support_messages` (already added) and subscribe in `SupportChat` via `postgres_changes` filtered by `thread_id`, appending new rows live. Teardown in cleanup.
- Bubble styling refresh: rounded "tail" corners, tighter mobile widths (`max-w-[80%]`), timestamps inside bubble, own = `bg-primary text-primary-foreground`, other = `bg-muted`.
- **Swipe-to-reply** gesture: touch/drag a bubble > 60px right → sets `replyTo`, shows quoted preview above composer. Same component reused by `/chat` (AI) and `/support-inbox` + `/admin/support`.
- AI chat (`/chat`): apply the same `SupportChat`-style bubbles, keep messages within mobile viewport (`w-full max-w-full overflow-hidden`, `break-words`), add reply-quote support for context re-injection to the model.

## 5. Community — user-to-user chat & industry filters

- New tables:
  - `community_threads` (id, author_id, title, body, category, industry, pinned, created_at)
  - `community_replies` (id, thread_id, author_id, body, created_at)
  - `direct_messages` (id, sender_id, recipient_id, body, read_at, created_at) with Realtime enabled
- RLS:
  - Threads/replies: any authenticated user can SELECT + INSERT own; author can UPDATE/DELETE own; admins can moderate.
  - DMs: sender or recipient can SELECT; sender can INSERT.
- New routes:
  - `/community` — feed of threads, filters by industry & category, "New post" composer, admin-pinned "Updates from the team" posts appear on top.
  - `/community/$threadId` — thread detail + replies (Realtime).
  - `/connect` — browse users by industry/category (from `profiles.industry`), search by business name, "Message" button opens `/messages/$userId`.
  - `/messages` and `/messages/$userId` — WhatsApp-style DM, Realtime, reuses the chat bubble component.
- AppShell: add "Community", "Connect", "Messages" nav entries.

## 6. Small cleanups

- Remove old "record a sale" suggestion pill from AI chat suggestions (keeps the intent enabled server-side, only hides the pill).
- Fix any horizontal overflow in `/chat` on 360px viewport.

## Technical notes (for the record)

- Realtime enabled via `ALTER PUBLICATION supabase_realtime ADD TABLE ...` for `support_messages`, `direct_messages`, `community_replies`, `community_threads`.
- All new `public` tables ship with `GRANT` + RLS + policies in the same migration.
- Chat bubble + swipe-to-reply extracted into `src/components/ChatBubble.tsx` and `src/components/ChatComposer.tsx` for reuse across AI, Support, and DMs.
- Staff-plan resolution: add `useEffectivePlanOwnerId()` hook that returns `business_owner_for(auth.uid())` and feed it into `useSubscription` / `useAccess`.

## Scope check

This is ~15–20 files + 1 migration. If you'd rather split it, say "do phase 1–3 only" and I'll ship staff-unlock + admin scroll + realtime support first, then community + DMs next turn. Otherwise I proceed with everything.