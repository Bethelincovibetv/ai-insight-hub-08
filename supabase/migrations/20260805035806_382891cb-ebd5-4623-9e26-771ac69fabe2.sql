CREATE TABLE IF NOT EXISTS public.notification_dismissals (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.notifications(id) on delete cascade,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  unique (notification_id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_dismissals TO authenticated;
GRANT ALL ON public.notification_dismissals TO service_role;
ALTER TABLE public.notification_dismissals ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "own dismissals" ON public.notification_dismissals FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "admins delete notifications" ON public.notifications FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "users delete own reads" ON public.notification_reads FOR DELETE TO authenticated USING (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;