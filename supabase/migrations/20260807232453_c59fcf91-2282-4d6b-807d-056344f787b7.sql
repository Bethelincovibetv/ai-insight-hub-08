ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS image_url text;

ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS receipt_url text;
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS receipt_fingerprint text;

CREATE UNIQUE INDEX IF NOT EXISTS expenses_user_receipt_fingerprint_idx
  ON public.expenses (user_id, receipt_fingerprint)
  WHERE receipt_fingerprint IS NOT NULL;

INSERT INTO public.platform_settings (feature_key, enabled, label, description)
VALUES
  ('receipt_scanner', true, 'Receipt Scanner', 'Let users scan or upload receipts and auto-fill expenses with AI.'),
  ('notification_images', true, 'Notification Images', 'Allow admins to attach an image or flyer to notifications.')
ON CONFLICT (feature_key) DO NOTHING;