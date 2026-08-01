CREATE TABLE public.dashboard_slides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text,
  subtitle text,
  image_url text NOT NULL,
  link_url text,
  sort_order integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.dashboard_slides TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.dashboard_slides TO authenticated;
GRANT ALL ON public.dashboard_slides TO service_role;

ALTER TABLE public.dashboard_slides ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active slides" ON public.dashboard_slides
FOR SELECT USING (active OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins manage slides" ON public.dashboard_slides
FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_dashboard_slides_updated_at
BEFORE UPDATE ON public.dashboard_slides
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE EXTENSION IF NOT EXISTS pg_cron;

SELECT cron.schedule(
  'expire-subscriptions-daily',
  '5 0 * * *',
  $$
  UPDATE public.subscriptions
  SET status = 'expired', updated_at = now()
  WHERE status = 'active'
    AND active_until IS NOT NULL
    AND active_until <= now();
  $$
);