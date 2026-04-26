import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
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

interface CurrencyCtx {
  currency: CurrencyCode;
  symbol: string;
  setCurrency: (c: CurrencyCode) => Promise<void>;
  format: (amount: number) => string;
}

const Ctx = createContext<CurrencyCtx | undefined>(undefined);

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [currency, setCurrencyState] = useState<CurrencyCode>("NGN");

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

  const setCurrency = async (c: CurrencyCode) => {
    setCurrencyState(c);
    if (user) {
      await supabase.from("profiles").update({ currency: c }).eq("id", user.id);
    }
  };

  const symbol = CURRENCIES.find((x) => x.code === currency)?.symbol ?? "₦";
  const format = (amount: number) =>
    `${symbol}${Number(amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return <Ctx.Provider value={{ currency, symbol, setCurrency, format }}>{children}</Ctx.Provider>;
}

export function useCurrency() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useCurrency must be used within CurrencyProvider");
  return v;
}
