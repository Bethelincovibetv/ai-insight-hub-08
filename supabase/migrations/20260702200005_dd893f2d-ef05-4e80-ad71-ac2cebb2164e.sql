
-- Store plaintext (owner-readable) copies so users can review/prefill when updating
ALTER TABLE public.security_answers
  ADD COLUMN IF NOT EXISTS mother_name_plain text,
  ADD COLUMN IF NOT EXISTS teacher_name_plain text,
  ADD COLUMN IF NOT EXISTS age_plain text;

-- Ensure users can read their own security_answers row (needed for prefill)
DROP POLICY IF EXISTS "Users can view own security answers" ON public.security_answers;
CREATE POLICY "Users can view own security answers"
  ON public.security_answers FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Admin toggles for which security questions to require
INSERT INTO public.platform_settings (feature_key, enabled, label, description)
VALUES
  ('security_q_mother', true, 'Security Q: Mother''s name', 'Ask users their mother''s English name for password recovery.'),
  ('security_q_teacher', true, 'Security Q: Primary school teacher', 'Ask users the name of their primary school teacher.'),
  ('security_q_age', true, 'Security Q: Age', 'Ask users their current age.')
ON CONFLICT (feature_key) DO NOTHING;
