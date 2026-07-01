
CREATE TABLE public.security_answers (
  user_id uuid NOT NULL PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  mother_name_hash text NOT NULL,
  teacher_name_hash text NOT NULL,
  age_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.security_answers TO authenticated;
GRANT ALL ON public.security_answers TO service_role;

ALTER TABLE public.security_answers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own security answers"
  ON public.security_answers FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER update_security_answers_updated_at
  BEFORE UPDATE ON public.security_answers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
