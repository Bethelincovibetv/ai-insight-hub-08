import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export const CURRENCIES = [
  { code: "NGN", symbol: "₦", label: "Nigerian Naira" },
  { code: "USD", symbol: "$", label: "US Dollar" },
  { code: "EUR", symbol: "€", label: "Euro" },
  { code: "GBP", symbol: "£", label: "British Pound" },
  { code: "GHS", symbol: "₵", label: "Ghanaian Cedi" },
  { code: "KES", symbol: "KSh", label: "Kenyan Shilling" },
  { code: "ZAR", symbol: "R", label: "South African Rand" },
  { code: "CAD", symbol: "C$", label: "Canadian Dollar" },
] as const;

export type CurrencyCode = (typeof CURRENCIES)[number]["code"];

/** Amounts are stored in this currency; display converts live. */
export const BASE_CURRENCY: CurrencyCode = "NGN";

const CACHE_KEY = "tsai-fx-rates";
const CACHE_TTL = 60 * 60 * 1000; // 1 hour

interface RateCache {
  at: number;
  rates: Record<string, number>;
}

function readCache(): RateCache | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RateCache;
    if (!parsed?.rates || Date.now() - parsed.at > CACHE_TTL) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function fetchRates(): Promise<Record<string, number> | null> {
  try {
    const res = await fetch(`https://open.er-api.com/v6/latest/${BASE_CURRENCY}`);
    if (!res.ok) return null;
    const json = (await res.json()) as { result?: string; rates?: Record<string, number> };
    if (json.result !== "success" || !json.rates) return null;
    return json.rates;
  } catch {
    return null;
  }
}

interface CurrencyCtx {
  currency: CurrencyCode;
  symbol: string;
  setCurrency: (c: CurrencyCode) => Promise<void>;
  /** Convert a stored (base-currency) amount into the selected currency. */
  convert: (amount: number) => number;
  /** Format a stored (base-currency) amount in the selected currency. */
  format: (amount: number) => string;
  /** Format an amount that is already in the selected currency. */
  formatRaw: (amount: number) => string;
  rate: number;
  ratesUpdatedAt: number | null;
  refreshRates: () => Promise<void>;
}

const Ctx = createContext<CurrencyCtx | undefined>(undefined);

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [currency, setCurrencyState] = useState<CurrencyCode>(BASE_CURRENCY);
  const [rates, setRates] = useState<Record<string, number>>({ [BASE_CURRENCY]: 1 });
  const [ratesUpdatedAt, setRatesUpdatedAt] = useState<number | null>(null);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("profiles")
      .select("currency")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.currency) setCurrencyState(data.currency as CurrencyCode);
      });
  }, [user]);

  const loadRates = useCallback(async (force = false) => {
    if (typeof window === "undefined") return;
    if (!force) {
      const cached = readCache();
      if (cached) {
        setRates(cached.rates);
        setRatesUpdatedAt(cached.at);
        return;
      }
    }
    const fresh = await fetchRates();
    if (!fresh) return;
    const at = Date.now();
    setRates(fresh);
    setRatesUpdatedAt(at);
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ at, rates: fresh } satisfies RateCache));
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    loadRates();
    const id = setInterval(() => loadRates(true), CACHE_TTL);
    return () => clearInterval(id);
  }, [loadRates]);

  const setCurrency = async (c: CurrencyCode) => {
    setCurrencyState(c);
    if (user) {
      await supabase.from("profiles").update({ currency: c }).eq("id", user.id);
    }
  };

  const rate = currency === BASE_CURRENCY ? 1 : (rates[currency] ?? 1);
  const symbol = CURRENCIES.find((x) => x.code === currency)?.symbol ?? "₦";

  const convert = (amount: number) => Number(amount || 0) * rate;
  const formatRaw = (amount: number) =>
    `${symbol}${Number(amount || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  const format = (amount: number) => formatRaw(convert(amount));

  return (
    <Ctx.Provider
      value={{
        currency,
        symbol,
        setCurrency,
        convert,
        format,
        formatRaw,
        rate,
        ratesUpdatedAt,
        refreshRates: () => loadRates(true),
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useCurrency() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useCurrency must be used within CurrencyProvider");
  return v;
}
