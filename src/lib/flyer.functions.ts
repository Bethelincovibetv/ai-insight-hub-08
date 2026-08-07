import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Generates a promotional flyer image for a notification.
 * Admin-only: the caller's admin role is verified before spending AI credits.
 */
export const generateNotificationFlyer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { title: string; body?: string }) => {
    const title = (data?.title ?? "").trim();
    if (title.length < 3) throw new Error("Add a notification title first");
    return { title: title.slice(0, 120), body: (data.body ?? "").trim().slice(0, 300) };
  })
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Forbidden");

    const key = process.env["LOVABLE_API_KEY"];
    if (!key) throw new Error("AI is not configured");

    const prompt = `Design a clean, premium fintech announcement flyer for the app "Track Sales AI".
Headline text: "${data.title}".${data.body ? ` Supporting line: "${data.body}".` : ""}
Style: modern SaaS marketing graphic, deep blue and violet gradient, soft glow, subtle 3D shapes,
generous spacing, crisp legible typography, no watermark, no lorem ipsum, square composition.`;

    const res = await fetch("https://ai.gateway.lovable.dev/v1/images/generations", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-image-1-mini",
        prompt,
        size: "1024x1024",
        quality: "low",
        n: 1,
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error(`Flyer generation failed [${res.status}]: ${body}`);
      throw new Error(`Could not generate the flyer [${res.status}]`);
    }

    const json = (await res.json()) as { data?: { b64_json?: string }[] };
    const b64 = json.data?.[0]?.b64_json;
    if (!b64) throw new Error("The image service returned no image");
    return { b64 };
  });
