import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { MessageSquare, Star, Send } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { useIsAdmin } from "@/hooks/useAdmin";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/feedback")({
  component: () => (
    <AppShell>
      <FeedbackPage />
    </AppShell>
  ),
});

interface FeedbackItem {
  id: string;
  user_id: string;
  category: string;
  rating: number | null;
  message: string;
  status: string;
  created_at: string;
}

function FeedbackPage() {
  const { user } = useAuth();
  const { isAdmin } = useIsAdmin();
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [category, setCategory] = useState("general");
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    if (!user) return;
    const query = supabase
      .from("feedback")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    const { data } = isAdmin ? await query : await query.eq("user_id", user.id);
    setItems((data as FeedbackItem[]) ?? []);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isAdmin]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !message.trim()) return;
    setSubmitting(true);
    const { error } = await supabase.from("feedback").insert({
      user_id: user.id,
      category,
      rating,
      message: message.trim(),
    });
    setSubmitting(false);
    if (error) return toast.error(error.message);
    toast.success("Thanks for your feedback!");
    setMessage("");
    setRating(5);
    setCategory("general");
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <MessageSquare className="h-6 w-6" /> Feedback
        </h1>
        <p className="text-sm text-muted-foreground">
          Tell us what's working and what isn't. We read every message.
        </p>
      </div>

      <Card className="p-5">
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="general">General</SelectItem>
                  <SelectItem value="bug">Bug report</SelectItem>
                  <SelectItem value="feature">Feature request</SelectItem>
                  <SelectItem value="praise">Praise</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Rating</Label>
              <div className="mt-2 flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(n)}
                    className="transition-transform hover:scale-110"
                    aria-label={`${n} star${n === 1 ? "" : "s"}`}
                  >
                    <Star
                      className={`h-6 w-6 ${
                        n <= rating
                          ? "fill-yellow-400 text-yellow-400"
                          : "text-muted-foreground"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div>
            <Label>Message</Label>
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="What's on your mind?"
              rows={4}
              required
            />
          </div>
          <Button type="submit" disabled={submitting}>
            <Send className="mr-1 h-4 w-4" />
            {submitting ? "Sending..." : "Send feedback"}
          </Button>
        </form>
      </Card>

      <Card>
        <div className="border-b p-4">
          <h2 className="font-semibold">
            {isAdmin ? "All feedback" : "Your feedback"}
          </h2>
        </div>
        {items.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            No feedback yet.
          </p>
        ) : (
          <ul className="divide-y">
            {items.map((f) => (
              <li key={f.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">{f.category}</Badge>
                    {f.rating != null && (
                      <span className="flex items-center gap-0.5">
                        {Array.from({ length: f.rating }).map((_, i) => (
                          <Star
                            key={i}
                            className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400"
                          />
                        ))}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {formatDistanceToNow(new Date(f.created_at), {
                      addSuffix: true,
                    })}
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm">{f.message}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
