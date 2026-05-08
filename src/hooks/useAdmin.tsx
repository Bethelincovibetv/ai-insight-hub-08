import { useAccess } from "@/hooks/useAccess";

export function useIsAdmin() {
  const { isAdmin, loading } = useAccess();
  return { isAdmin, loading };
}
