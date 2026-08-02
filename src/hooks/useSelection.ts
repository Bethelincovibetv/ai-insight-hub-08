import { useCallback, useMemo, useState } from "react";

/** Reusable multi-select state for tables and card grids. */
export function useSelection(allIds: string[]) {
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const toggle = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const clear = useCallback(() => setSelected(new Set()), []);

  const allSelected = allIds.length > 0 && allIds.every((id) => selected.has(id));

  const toggleAll = useCallback(() => {
    setSelected((prev) => {
      const everySelected = allIds.length > 0 && allIds.every((id) => prev.has(id));
      return everySelected ? new Set<string>() : new Set(allIds);
    });
  }, [allIds]);

  const ids = useMemo(() => Array.from(selected).filter((id) => allIds.includes(id)), [selected, allIds]);

  return { selected, ids, count: ids.length, toggle, toggleAll, allSelected, clear, isSelected: (id: string) => selected.has(id) };
}
