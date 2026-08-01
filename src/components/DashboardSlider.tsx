import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import fallbackSlide from "@/assets/slide-welcome.jpg";

interface Slide {
  id: string;
  image_url: string;
  title: string | null;
  subtitle: string | null;
  link_url: string | null;
}

const FALLBACK: Slide[] = [
  {
    id: "fallback",
    image_url: fallbackSlide,
    title: "Run your hustle with clarity",
    subtitle: "Track sales, expenses and profit in one place.",
    link_url: null,
  },
];

export function DashboardSlider() {
  const [slides, setSlides] = useState<Slide[] | null>(null);
  const [index, setIndex] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("dashboard_slides")
        .select("id, image_url, title, subtitle, link_url")
        .eq("active", true)
        .order("sort_order", { ascending: true });
      if (cancelled) return;
      setSlides((data ?? []) as Slide[]);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const items = useMemo(() => (slides && slides.length > 0 ? slides : FALLBACK), [slides]);

  useEffect(() => {
    if (items.length < 2) return;
    timer.current = setInterval(() => setIndex((i) => (i + 1) % items.length), 5500);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [items.length]);

  useEffect(() => {
    if (index >= items.length) setIndex(0);
  }, [index, items.length]);

  const current = items[Math.min(index, items.length - 1)];
  const go = (dir: 1 | -1) => setIndex((i) => (i + dir + items.length) % items.length);

  const body = (
    <div className="relative h-40 w-full overflow-hidden rounded-2xl border shadow-sm sm:h-52 md:h-60">
      {items.map((s, i) => (
        <img
          key={s.id}
          src={s.image_url}
          alt={s.title ?? "Announcement"}
          className={cn(
            "absolute inset-0 h-full w-full object-cover transition-opacity duration-700",
            i === index ? "opacity-100" : "opacity-0",
          )}
          loading={i === 0 ? "eager" : "lazy"}
        />
      ))}
      <div className="absolute inset-0 bg-gradient-to-r from-background/85 via-background/45 to-transparent" />
      <div className="absolute inset-0 flex flex-col justify-center gap-1 p-5 md:p-8">
        {current?.title && (
          <h2 className="max-w-md text-lg font-bold leading-tight md:text-2xl">{current.title}</h2>
        )}
        {current?.subtitle && (
          <p className="max-w-md text-xs text-muted-foreground md:text-sm">{current.subtitle}</p>
        )}
      </div>

      {items.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous slide"
            onClick={(e) => {
              e.preventDefault();
              go(-1);
            }}
            className="absolute left-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-card/80 shadow-sm backdrop-blur hover:bg-card"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Next slide"
            onClick={(e) => {
              e.preventDefault();
              go(1);
            }}
            className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-card/80 shadow-sm backdrop-blur hover:bg-card"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5">
            {items.map((s, i) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Go to slide ${i + 1}`}
                onClick={(e) => {
                  e.preventDefault();
                  setIndex(i);
                }}
                className={cn(
                  "h-1.5 rounded-full transition-all",
                  i === index ? "w-5 bg-primary" : "w-1.5 bg-foreground/30",
                )}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );

  if (current?.link_url) {
    return (
      <a href={current.link_url} target="_blank" rel="noreferrer" className="block">
        {body}
      </a>
    );
  }
  return body;
}
