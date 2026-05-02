DROP TRIGGER IF EXISTS subscriptions_notify_user ON public.subscriptions;

CREATE OR REPLACE FUNCTION public.notify_user_subscription_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'active' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'active') THEN
    INSERT INTO public.notifications (title, body, audience, recipient_user_id, created_by)
    VALUES ('Subscription activated',
            'Your subscription is active until ' || COALESCE(to_char(NEW.active_until, 'YYYY-MM-DD'), 'n/a'),
            'user', NEW.user_id, NEW.activated_by);
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER subscriptions_notify_user AFTER INSERT OR UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.notify_user_subscription_change();