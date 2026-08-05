import { Phone, MessageCircle, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Props {
  phone?: string | null;
  email?: string | null;
  /** Prefilled WhatsApp message */
  message?: string;
  size?: "sm" | "default";
}

/** Normalise a phone number for tel:/wa.me links. */
function digits(p: string) {
  return p.replace(/[^\d+]/g, "").replace(/^\+/, "");
}

/** Quick call / WhatsApp / email action buttons for a contact. */
export function ContactActions({ phone, email, message, size = "sm" }: Props) {
  const hasPhone = !!phone?.trim();
  const hasEmail = !!email?.trim();
  if (!hasPhone && !hasEmail) return null;
  const wa = hasPhone
    ? `https://wa.me/${digits(phone!)}${message ? `?text=${encodeURIComponent(message)}` : ""}`
    : "";

  return (
    <div className="flex flex-wrap gap-2">
      {hasPhone && (
        <Button asChild variant="outline" size={size} className="gap-1.5">
          <a href={`tel:${digits(phone!)}`} aria-label="Call contact">
            <Phone className="h-3.5 w-3.5 text-primary" /> Call
          </a>
        </Button>
      )}
      {hasPhone && (
        <Button asChild variant="outline" size={size} className="gap-1.5">
          <a href={wa} target="_blank" rel="noopener noreferrer" aria-label="Message on WhatsApp">
            <MessageCircle className="h-3.5 w-3.5 text-emerald-600" /> WhatsApp
          </a>
        </Button>
      )}
      {hasEmail && (
        <Button asChild variant="outline" size={size} className="gap-1.5">
          <a href={`mailto:${email}`} aria-label="Email contact">
            <Mail className="h-3.5 w-3.5 text-sky-600" /> Email
          </a>
        </Button>
      )}
    </div>
  );
}
