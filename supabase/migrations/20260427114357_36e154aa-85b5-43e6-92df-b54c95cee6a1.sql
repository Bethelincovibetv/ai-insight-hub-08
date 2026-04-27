
-- Team messages
CREATE TABLE public.team_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  sender_id uuid NOT NULL,
  recipient_id uuid NOT NULL,
  content text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.team_messages ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_team_messages_owner ON public.team_messages(owner_id, created_at DESC);
CREATE INDEX idx_team_messages_recipient ON public.team_messages(recipient_id);

CREATE POLICY "Team members can view messages in their business"
  ON public.team_messages FOR SELECT TO authenticated
  USING (
    auth.uid() = sender_id
    OR auth.uid() = recipient_id
    OR auth.uid() = owner_id
    OR public.has_role(auth.uid(), 'admin')
  );

CREATE POLICY "Members can send messages within business"
  ON public.team_messages FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = sender_id
    AND public.is_member_of(owner_id, auth.uid())
    AND (public.is_member_of(owner_id, recipient_id))
  );

CREATE POLICY "Recipients can mark read"
  ON public.team_messages FOR UPDATE TO authenticated
  USING (auth.uid() = recipient_id);

CREATE POLICY "Admins manage team messages"
  ON public.team_messages FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

ALTER PUBLICATION supabase_realtime ADD TABLE public.team_messages;

-- Feedback replies
CREATE TABLE public.feedback_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  feedback_id uuid NOT NULL REFERENCES public.feedback(id) ON DELETE CASCADE,
  admin_id uuid NOT NULL,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.feedback_replies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Feedback author or admin can view replies"
  ON public.feedback_replies FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR EXISTS (SELECT 1 FROM public.feedback f WHERE f.id = feedback_id AND f.user_id = auth.uid())
  );

CREATE POLICY "Admins create feedback replies"
  ON public.feedback_replies FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin') AND auth.uid() = admin_id);

CREATE POLICY "Admins manage feedback replies"
  ON public.feedback_replies FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

ALTER PUBLICATION supabase_realtime ADD TABLE public.feedback_replies;

-- Notify admins when feedback created
CREATE OR REPLACE FUNCTION public.notify_admins_new_feedback()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  admin_record RECORD;
  business text;
BEGIN
  SELECT COALESCE(business_name, full_name, 'A user') INTO business
    FROM public.profiles WHERE id = NEW.user_id;
  FOR admin_record IN SELECT user_id FROM public.user_roles WHERE role = 'admin' LOOP
    INSERT INTO public.notifications (title, body, audience, recipient_user_id, created_by)
    VALUES (
      'New feedback from ' || COALESCE(business, 'a user'),
      LEFT(NEW.message, 200),
      'user',
      admin_record.user_id,
      NEW.user_id
    );
  END LOOP;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_admins_new_feedback
  AFTER INSERT ON public.feedback
  FOR EACH ROW EXECUTE FUNCTION public.notify_admins_new_feedback();

-- Notify user when admin replies
CREATE OR REPLACE FUNCTION public.notify_user_feedback_reply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  fb_user uuid;
BEGIN
  SELECT user_id INTO fb_user FROM public.feedback WHERE id = NEW.feedback_id;
  IF fb_user IS NOT NULL THEN
    INSERT INTO public.notifications (title, body, audience, recipient_user_id, created_by)
    VALUES (
      'Support replied to your feedback',
      LEFT(NEW.message, 200),
      'user',
      fb_user,
      NEW.admin_id
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_user_feedback_reply
  AFTER INSERT ON public.feedback_replies
  FOR EACH ROW EXECUTE FUNCTION public.notify_user_feedback_reply();

-- Add help feature flag and chat flag
INSERT INTO public.platform_settings (feature_key, label, description, enabled)
VALUES
  ('help', 'How-to Guide', 'Show the how-to guide page in navigation.', true),
  ('chat', 'Team Chat', 'Allow business owners and members to chat in-app.', true)
ON CONFLICT (feature_key) DO NOTHING;
