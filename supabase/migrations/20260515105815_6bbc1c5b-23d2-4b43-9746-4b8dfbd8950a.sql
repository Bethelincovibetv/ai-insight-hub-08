
-- Appointments table
CREATE TABLE public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  created_by uuid NOT NULL,
  title text NOT NULL,
  description text,
  customer_name text,
  customer_phone text,
  customer_email text,
  location text,
  scheduled_at timestamptz NOT NULL,
  duration_minutes integer NOT NULL DEFAULT 30,
  kind text NOT NULL DEFAULT 'business',
  status text NOT NULL DEFAULT 'scheduled',
  reminder_sent boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_appointments_owner_time ON public.appointments(owner_id, scheduled_at);

ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage all appointments"
  ON public.appointments FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Team manage appointments"
  ON public.appointments FOR ALL TO authenticated
  USING (is_member_of(owner_id, auth.uid()))
  WITH CHECK (is_member_of(owner_id, auth.uid()));

CREATE TRIGGER update_appointments_updated_at
  BEFORE UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Notify owner when an appointment is created
CREATE OR REPLACE FUNCTION public.notify_owner_new_appointment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (title, body, audience, recipient_user_id, created_by)
  VALUES (
    'New appointment: ' || NEW.title,
    COALESCE(NEW.customer_name, 'Appointment') || ' • ' || to_char(NEW.scheduled_at, 'Mon DD, HH24:MI'),
    'user', NEW.owner_id, NEW.created_by
  );
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_notify_owner_new_appointment
  AFTER INSERT ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.notify_owner_new_appointment();

-- Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.appointments;
ALTER TABLE public.appointments REPLICA IDENTITY FULL;

-- Feature flag
INSERT INTO public.platform_settings (feature_key, label, description, enabled)
VALUES ('appointments', 'Appointments', 'Book and manage business or personal appointments', true)
ON CONFLICT (feature_key) DO NOTHING;
