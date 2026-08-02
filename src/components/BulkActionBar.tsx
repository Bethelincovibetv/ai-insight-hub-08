import { useState } from "react";
import { Trash2, X, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface Props {
  count: number;
  label?: string;
  onClear: () => void;
  onDelete: () => unknown | Promise<unknown>;
}

/** Sticky bulk-action bar shown when one or more rows are selected. */
export function BulkActionBar({ count, label = "item", onClear, onDelete }: Props) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  if (count === 0) return null;

  const run = async () => {
    setBusy(true);
    try {
      await onDelete();
    } finally {
      setBusy(false);
      setOpen(false);
    }
  };

  return (
    <>
      <div className="sticky bottom-3 z-30 mx-auto flex w-full max-w-xl items-center gap-2 rounded-xl border bg-card/95 p-2 shadow-lg backdrop-blur sm:bottom-4">
        <Button variant="ghost" size="icon" onClick={onClear} aria-label="Clear selection">
          <X className="h-4 w-4" />
        </Button>
        <span className="flex-1 truncate text-sm font-medium">
          {count} {label}
          {count > 1 ? "s" : ""} selected
        </span>
        <Button variant="destructive" size="sm" onClick={() => setOpen(true)} disabled={busy}>
          {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
          Delete
        </Button>
      </div>

      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {count} {label}
              {count > 1 ? "s" : ""}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This cannot be undone. The selected records will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); run(); }} disabled={busy}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
