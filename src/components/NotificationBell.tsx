import { Bell, Check, CheckCheck, Trash2, Undo2, Volume2, VolumeX } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useNotifications, NOTIFICATION_PING_EVENT } from "@/hooks/useNotifications";
import { formatDistanceToNow } from "date-fns";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export function NotificationBell() {
  const { items, unreadCount, markRead, markUnread, markAllRead, remove, soundEnabled, setSoundEnabled, playTestSound } = useNotifications();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [ping, setPing] = useState(false);

  useEffect(() => {
    const onPing = () => {
      setPing(true);
      window.setTimeout(() => setPing(false), 1200);
    };
    window.addEventListener(NOTIFICATION_PING_EVENT, onPing);
    return () => window.removeEventListener(NOTIFICATION_PING_EVENT, onPing);
  }, []);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
          className={cn(
            "bell-3d relative grid h-10 w-10 shrink-0 place-items-center rounded-xl text-primary",
            "transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-95",
            unreadCount > 0 && "bell-3d--alert",
          )}
        >
          <Bell className={cn("h-5 w-5", ping && "animate-bell-ring")} />
          {unreadCount > 0 && (
            <>
              <span className="absolute -right-1 -top-1 h-4 min-w-4 animate-ping rounded-full bg-primary/40" />
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground shadow-md">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            </>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[22rem] max-w-[92vw] overflow-hidden p-0">
        <div className="flex items-center justify-between border-b bg-muted/40 p-3">
          <div className="flex items-center gap-1.5">
            <h4 className="text-sm font-semibold">Notifications</h4>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 text-muted-foreground hover:text-foreground"
              title={soundEnabled ? "Notification sound enabled (click to mute)" : "Notification sound muted (click to unmute)"}
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playTestSound();
              }}
            >
              {soundEnabled ? <Volume2 className="h-3.5 w-3.5 text-primary" /> : <VolumeX className="h-3.5 w-3.5" />}
            </Button>
          </div>
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" onClick={markAllRead}>
                <CheckCheck className="mr-1 h-3.5 w-3.5" /> Mark all
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-xs"
              onClick={() => {
                setOpen(false);
                navigate({ to: "/notifications" });
              }}
            >
              See all
            </Button>
          </div>
        </div>
        <ScrollArea className="max-h-96">
          {items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 p-8 text-center">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-primary/10 text-primary">
                <Bell className="h-5 w-5" />
              </span>
              <p className="text-sm font-medium">You're all caught up</p>
              <p className="text-xs text-muted-foreground">New activity will show up here.</p>
            </div>
          ) : (
            <ul className="divide-y">
              {items.map((n) => (
                <li
                  key={n.id}
                  className={cn(
                    "group relative cursor-pointer p-3 transition-colors hover:bg-accent/50",
                    !n.read && "bg-primary/5",
                  )}
                  onClick={() => {
                    if (!n.read) markRead(n.id);
                    setOpen(false);
                    navigate({ to: "/notifications/$id", params: { id: n.id } });
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className={cn("text-sm", n.read ? "font-medium" : "font-semibold")}>{n.title}</p>
                    {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />}
                  </div>
                  {n.body && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{n.body}</p>}
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <p className="text-[10px] text-muted-foreground">
                      {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                    </p>
                    <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        title={n.read ? "Mark as unread" : "Mark as read"}
                        onClick={(e) => {
                          e.stopPropagation();
                          n.read ? markUnread(n.id) : markRead(n.id);
                        }}
                      >
                        {n.read ? <Undo2 className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive"
                        title="Delete"
                        onClick={(e) => {
                          e.stopPropagation();
                          remove(n.id);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
