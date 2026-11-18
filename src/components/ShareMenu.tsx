import { Share2, Copy, Mail, MessageCircle, Send } from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const TEXT = "Run your hustle with clarity. Track sales, expenses and savings with an AI helper — try Track Sales AI:";
const getUrl = () => (typeof window !== "undefined" ? window.location.origin : "https://ai-insight-hub-08.lovable.app");

function open(href: string) { window.open(href, "_blank", "noopener,noreferrer"); }

export function ShareMenu({ trigger }: { trigger: React.ReactNode }) {
  const u = () => encodeURIComponent(getUrl());
  const t = encodeURIComponent(TEXT);
  const items = [
    { label: "WhatsApp", icon: MessageCircle, go: () => open(`https://wa.me/?text=${t}%20${u()}`) },
    { label: "Facebook", icon: Share2, go: () => open(`https://www.facebook.com/sharer/sharer.php?u=${u()}`) },
    { label: "X (Twitter)", icon: Share2, go: () => open(`https://twitter.com/intent/tweet?text=${t}&url=${u()}`) },
    { label: "LinkedIn", icon: Share2, go: () => open(`https://www.linkedin.com/sharing/share-offsite/?url=${u()}`) },
    { label: "Telegram", icon: Send, go: () => open(`https://t.me/share/url?url=${u()}&text=${t}`) },
    { label: "Email", icon: Mail, go: () => { window.location.href = `mailto:?subject=${encodeURIComponent("Try Track Sales AI")}&body=${t}%20${u()}`; } },
  ];
  const copy = async () => {
    try { await navigator.clipboard.writeText(`${TEXT} ${getUrl()}`); toast.success("Invite link copied!"); }
    catch { toast.error("Could not copy link"); }
  };
  const native = async () => {
    try { await navigator.share({ title: "Track Sales AI", text: TEXT, url: getUrl() }); } catch { /* cancelled */ }
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {items.map((i) => (
          <DropdownMenuItem key={i.label} onSelect={i.go}><i.icon className="mr-2 h-4 w-4" />{i.label}</DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={copy}><Copy className="mr-2 h-4 w-4" />Copy link</DropdownMenuItem>
        {typeof navigator !== "undefined" && "share" in navigator && (
          <DropdownMenuItem onSelect={native}><Share2 className="mr-2 h-4 w-4" />More apps…</DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
