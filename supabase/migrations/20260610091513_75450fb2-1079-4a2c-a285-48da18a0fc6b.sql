
CREATE TABLE public.landing_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  hero_video_url text,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.landing_settings TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.landing_settings TO authenticated;
GRANT ALL ON public.landing_settings TO service_role;
ALTER TABLE public.landing_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read landing settings" ON public.landing_settings FOR SELECT USING (true);
CREATE POLICY "Admins manage landing settings" ON public.landing_settings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
INSERT INTO public.landing_settings (id) VALUES (true);
