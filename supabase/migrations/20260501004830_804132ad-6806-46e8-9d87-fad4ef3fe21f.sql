
-- Support threads
CREATE TABLE IF NOT EXISTS public.support_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  subject text NOT NULL DEFAULT 'Support request',
  status text NOT NULL DEFAULT 'open',
  last_message_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.support_threads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner can manage own thread" ON public.support_threads
  FOR ALL TO authenticated
  USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Support and admins manage all threads" ON public.support_threads
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'support_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'support_admin'));

-- Support messages
CREATE TABLE IF NOT EXISTS public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES public.support_threads(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL,
  sender_role text NOT NULL DEFAULT 'business',
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Thread participants view messages" ON public.support_messages
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'support_admin')
    OR EXISTS (SELECT 1 FROM public.support_threads t WHERE t.id = thread_id AND t.owner_id = auth.uid())
  );

CREATE POLICY "Owner posts to own thread" ON public.support_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = sender_id AND EXISTS (
      SELECT 1 FROM public.support_threads t WHERE t.id = thread_id AND t.owner_id = auth.uid()
    )
  );

CREATE POLICY "Support and admins post any thread" ON public.support_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = sender_id AND (
      public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'support_admin')
    )
  );

CREATE OR REPLACE FUNCTION public.support_message_after_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  thread_owner uuid;
  admin_rec record;
BEGIN
  UPDATE public.support_threads SET last_message_at = now(), status = 'open' WHERE id = NEW.thread_id;
  SELECT owner_id INTO thread_owner FROM public.support_threads WHERE id = NEW.thread_id;
  IF NEW.sender_role IN ('support','ai') AND thread_owner IS NOT NULL AND thread_owner <> NEW.sender_id THEN
    INSERT INTO public.notifications (title, body, audience, recipient_user_id, created_by)
    VALUES ('Support replied to you', LEFT(NEW.content, 200), 'user', thread_owner, NEW.sender_id);
  END IF;
  IF NEW.sender_role = 'business' THEN
    FOR admin_rec IN SELECT user_id FROM public.user_roles WHERE role IN ('admin','support_admin') LOOP
      INSERT INTO public.notifications (title, body, audience, recipient_user_id, created_by)
      VALUES ('New support message', LEFT(NEW.content, 200), 'user', admin_rec.user_id, NEW.sender_id);
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_support_message_after_insert ON public.support_messages;
CREATE TRIGGER trg_support_message_after_insert
AFTER INSERT ON public.support_messages
FOR EACH ROW EXECUTE FUNCTION public.support_message_after_insert();

ALTER PUBLICATION supabase_realtime ADD TABLE public.support_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.support_threads;

-- Customer groups
CREATE TABLE IF NOT EXISTS public.customer_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  description text,
  color text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.customer_groups ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Team manage customer groups" ON public.customer_groups
  FOR ALL TO authenticated
  USING (public.is_member_of(user_id, auth.uid()))
  WITH CHECK (public.is_member_of(user_id, auth.uid()));

CREATE POLICY "Admins view all customer groups" ON public.customer_groups
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_customer_groups_updated_at
BEFORE UPDATE ON public.customer_groups
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.customer_group_members (
  group_id uuid NOT NULL REFERENCES public.customer_groups(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, customer_id)
);
ALTER TABLE public.customer_group_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Team manage group members" ON public.customer_group_members
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.customer_groups g WHERE g.id = group_id AND public.is_member_of(g.user_id, auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.customer_groups g WHERE g.id = group_id AND public.is_member_of(g.user_id, auth.uid())));

-- Restock tracking
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS last_restocked_at timestamptz;

CREATE TABLE IF NOT EXISTS public.product_restock_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  quantity integer NOT NULL,
  restocked_at timestamptz NOT NULL DEFAULT now(),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.product_restock_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Team manage restock logs" ON public.product_restock_logs
  FOR ALL TO authenticated
  USING (public.is_member_of(user_id, auth.uid()))
  WITH CHECK (public.is_member_of(user_id, auth.uid()));

CREATE POLICY "Admins view all restock logs" ON public.product_restock_logs
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
