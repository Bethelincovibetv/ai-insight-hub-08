import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BASE_CURRENCY, CURRENCIES, useCurrency } from "@/lib/currency";

export function CurrencySwitcher() {
  const { currency, setCurrency, rate, ratesUpdatedAt } = useCurrency();
  const live = currency !== BASE_CURRENCY && ratesUpdatedAt !== null;

  return (
    <div className="flex items-center gap-2">
      <Select value={currency} onValueChange={(v) => setCurrency(v as typeof currency)}>
        <SelectTrigger className="h-9 w-[110px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {CURRENCIES.map((c) => (
            <SelectItem key={c.code} value={c.code}>
              {c.symbol} {c.code}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {live && (
        <span
          className="hidden items-center gap-1 rounded-full bg-success/10 px-2 py-1 text-[10px] font-medium text-success lg:inline-flex"
          title={`Live rate: 1 ${BASE_CURRENCY} = ${rate.toFixed(4)} ${currency}`}
        >
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success" />
          Live rate
        </span>
      )}
    </div>
  );
}
