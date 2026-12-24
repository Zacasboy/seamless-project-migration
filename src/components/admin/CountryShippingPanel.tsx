import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Panel } from "@/components/admin/AdminHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { OUTSIDE_EU, countryName, type CountryCode } from "@/lib/countries";
import { quoteCountryShipping } from "@/lib/suppliers.functions";

const money = (value: number, currency: string) =>
  new Intl.NumberFormat("pt-PT", { style: "currency", currency }).format(value);

/** Mercados que a loja quer abrir fora de Portugal. */
const ABROAD = OUTSIDE_EU;

/** Definições › Entregas na União Europeia: custo no fornecedor e portes a cobrar, por país. */
export function CountryShippingPanel() {
  const qc = useQueryClient();
  const [country, setCountry] = useState<CountryCode>("US");
  const [price, setPrice] = useState<string | null>(null);
  const saved = useQuery({
    queryKey: ["admin", "shipping-countries"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("shipping_countries")
        .select("code, cost, vat_rate, active, max_goods");
      if (error) throw new Error(error.message);
      return data;
    },
  });
  const quote = useMutation({
    mutationFn: (code: CountryCode) => quoteCountryShipping({ data: { country: code } }),
    onError: (e: Error) => toast.error(e.message),
  });
  const row = saved.data?.find((c) => c.code === country);
  const shown = price ?? (row?.cost != null ? String(row.cost).replace(".", ",") : "");
  const value = Number(shown.replace(",", "."));
  const valid = shown.trim() !== "" && Number.isFinite(value) && value >= 0 && value <= 200;

  const save = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase
        .from("shipping_countries")
        .update({ cost: Math.round(value * 100) / 100, updated_at: new Date().toISOString() })
        .eq("code", country)
        .select("code");
      if (error) throw new Error(error.message);
      if (!data.length)
        throw new Error("Nada foi gravado. Confirme que tem sessão de administrador.");
    },
    onSuccess: () => {
      toast.success(`Portes para ${countryName(country)} guardados`);
      setPrice(null);
      void qc.invalidateQueries({ queryKey: ["admin", "shipping-countries"] });
    },
    onError: (e: Error) => toast.error(`Não foi possível guardar: ${e.message}`),
  });

  const quotes = quote.data?.quotes ?? [];
  const delivered = quotes.flatMap((q) =>
    q.cost !== null && q.currency ? [{ ...q, cost: q.cost, currency: q.currency }] : [],
  );
  const refused = quotes.filter((q) => q.cost === null);
  const currencies = [...new Set(delivered.map((q) => q.currency))];
  const days = Math.max(0, ...delivered.map((q) => q.daysMax ?? 0));

  return (
    <Panel>
      <h2 className="text-xl">Entregas fora de Portugal</h2>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
        Veja quanto custa ao fornecedor enviar para cada país e guarde os portes que quer cobrar.
        Guardar um preço não abre o país: abrir faz-se à parte, quando os portes estiverem certos.
      </p>
      {saved.isError ? (
        <p className="mt-4 text-sm text-destructive">
          Falta aplicar a atualização da base de dados 20261224210000_shipping_us_br.sql.
        </p>
      ) : (
        <div className="mt-4 grid items-end gap-4 sm:grid-cols-[minmax(0,1fr)_auto_140px_auto]">
          <div>
            <Label htmlFor="eu-country">País</Label>
            <select
              id="eu-country"
              value={country}
              disabled={quote.isPending || save.isPending}
              onChange={(e) => {
                const next = ABROAD.find((c) => c === e.target.value);
                if (next) setCountry(next);
                setPrice(null);
                quote.reset();
              }}
              className="mt-1 h-10 w-full border bg-card px-3"
            >
              {ABROAD.map((c) => {
                const r = saved.data?.find((x) => x.code === c);
                return (
                  <option key={c} value={c}>
                    {countryName(c)}
                    {r?.cost != null && ` · ${money(r.cost, "EUR")}`}
                    {r?.active && " · aberto"}
                  </option>
                );
              })}
            </select>
          </div>
          <Button
            variant="outline"
            onClick={() => quote.mutate(country)}
            disabled={quote.isPending}
          >
            {quote.isPending ? "A consultar…" : "Ver custo no fornecedor"}
          </Button>
          <div>
            <Label htmlFor="eu-price">Portes a cobrar (€)</Label>
            <Input
              id="eu-price"
              inputMode="decimal"
              value={shown}
              onChange={(e) => setPrice(e.target.value)}
              className="mt-1"
            />
          </div>
          <Button
            onClick={() => save.mutate()}
            disabled={price === null || !valid || save.isPending}
          >
            Guardar
          </Button>
        </div>
      )}
      <div className="mt-4 space-y-1 text-sm" aria-live="polite">
        {row && (
          <p className="text-muted-foreground">
            {row.vat_rate > 0
              ? `IVA do país: ${row.vat_rate}%.`
              : "Sem IVA. O cliente paga os direitos de importação à entrega."}
          </p>
        )}
        {quote.isPending && <p>Pode demorar até 4 minutos, porque pergunta produto a produto.</p>}
        {quote.data && (
          <>
            <p>
              {delivered.length} produtos têm envio para {countryName(country)}
              {days > 0 && `, com prazo até ${days} dias`}.
            </p>
            {currencies.map((currency) => {
              const costs = delivered
                .filter((q) => q.currency === currency)
                .map((q) => q.cost)
                .sort((a, b) => a - b);
              const mean = costs.reduce((t, c) => t + c, 0) / costs.length;
              return (
                <p key={currency}>
                  {costs.length} em {currency}: de {money(costs[0]!, currency)} a{" "}
                  {money(costs.at(-1)!, currency)}, em média {money(mean, currency)}.
                </p>
              );
            })}
            {refused.length > 0 && (
              <p>Sem envio para este país: {refused.map((q) => q.title).join(", ")}.</p>
            )}
            {quote.data.failed > 0 && (
              <p className="text-destructive">
                {quote.data.failed} produtos ficaram sem resposta do fornecedor.
              </p>
            )}
          </>
        )}
      </div>
    </Panel>
  );
}
