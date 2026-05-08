import { useAccess } from "@/hooks/useAccess";

export function useSubscription() {
  const {
    loading,
    isSubscriptionActive: isActive,
    subscriptionStatus: status,
    activeUntil,
  } = useAccess();
  return { loading, isActive, status, activeUntil };
}
