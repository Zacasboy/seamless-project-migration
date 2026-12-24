import { track } from "@/lib/track";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { StoreLayout } from "@/components/StoreLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { euro, useCart } from "@/lib/cart";
import { HOME_COUNTRY, US_STATES, countryName, countryOf, outsideEu } from "@/lib/countries";
import { SHIPPING_COST } from "@/lib/shipping";
import { useDeliveryCountries } from "@/lib/delivery-countries";
import { orderInputSchema, placeOrder } from "@/lib/orders.functions";
import { paymentInfo, payOrder } from "@/lib/payments.functions";
import { seo } from "@/lib/site";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/checkout")({
  ssr: false,
  head: () =>
    seo({
      title: "Concluir encomenda",
      description: "Indique os dados de entrega para concluir a sua encomenda Pallessiani.",
      noindex: true,
    }),
  pendingComponent: () => (
    <p className="p-16 text-center text-muted-foreground">A preparar a encomenda…</p>
  ),
  component: Checkout,
});

type Errors = Partial<Record<string, string>>;

const FIELDS = [
  { key: "name", label: "Nome completo", auto: "name", span: true },
  { key: "phone", label: "Telefone", auto: "tel", type: "tel" },
  { key: "nif", label: "NIF (opcional, para fatura)", auto: "off", inputMode: "numeric" },
  { key: "address", label: "Morada", auto: "street-address", span: true },
  { key: "postal_code", label: "Código postal", auto: "postal-code" },
  { key: "city", label: "Localidade", auto: "address-level2" },
] as const;

function Checkout() {
  const cart = useCart();
  const nav = useNavigate();
  const [session, setSession] = useState<"loading" | "in" | "out">("loading");
  const [form, setForm] = useState<Record<string, string>>({});
  const [country, setCountry] = useState(HOME_COUNTRY);
  const countries = useDeliveryCountries();
  const shippingCost = countries.find((c) => c.code === country)?.cost ?? SHIPPING_COST;
  const abroad = country !== HOME_COUNTRY;
  const [notes, setNotes] = useState("");
  const [accept, setAccept] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const payments = useQuery({ queryKey: ["payment-info"], queryFn: () => paymentInfo() });
  const online = !!payments.data?.enabled;
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSession(data.session ? "in" : "out"));
  }, []);
  // Chegou ao checkout com artigos no carrinho (uma vez por visita a esta página).
  const hasItems = cart.ready && cart.items.length > 0;
  useEffect(() => {
    if (hasItems) track("checkout", { value: cart.total });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao entrar
  }, [hasItems]);

  // Sem sessão, segue logo para a entrada e volta aqui depois. O carrinho fica guardado.
  const needsLogin = session === "out" && hasItems;
  useEffect(() => {
    if (needsLogin) void nav({ to: "/auth", search: { redirect: "/checkout" }, replace: true });
  }, [needsLogin, nav]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    const input = {
      items: cart.items.map((i) => ({
        product_id: i.id,
        quantity: i.qty,
        size: i.size,
        color: i.color,
      })),
      shipping: {
        name: "",
        phone: "",
        address: "",
        postal_code: "",
        city: "",
        ...form,
        state: country === "US" ? (form["state"] ?? "") : "",
        nif: abroad ? "" : (form["nif"] ?? ""),
        country,
      },
      notes,
      acceptTerms: accept,
    };
    const parsed = orderInputSchema.safeParse(input);
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) {
        const k = String(issue.path.at(-1) ?? "form");
        next[issue.path[0] === "items" ? "form" : k] ??= issue.message;
      }
      setErrors(next);
      if (next["form"]) setFormError(next["form"]);
      const first = Object.keys(next).find((k) => k !== "form");
      if (first) document.getElementById(`c-${first}`)?.focus();
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const { id } = await placeOrder({ data: input });
      track("order", { value: cart.total });
      if (online) {
        // Se a página de pagamento não abrir, a encomenda já existe: o cliente paga na página seguinte.
        const pay = await payOrder({ data: { orderId: id } }).catch(() => null);
        if (pay?.url) {
          setLeaving(true);
          cart.clear();
          window.location.assign(pay.url);
          return;
        }
      }
      cart.clear();
      await nav({ to: "/order-confirmation", search: { encomenda: id } });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Não foi possível registar a encomenda.");
    } finally {
      setBusy(false);
    }
  }

  if (session === "loading" || !cart.ready || leaving || needsLogin)
    return (
      <StoreLayout>
        <p className="p-16 text-center text-muted-foreground" aria-busy="true">
          {leaving ? "A abrir a página de pagamento…" : "A preparar a encomenda…"}
        </p>
      </StoreLayout>
    );

  if (cart.items.length === 0)
    return (
      <StoreLayout>
        <div className="mx-auto max-w-xl px-6 py-24 text-center">
          <h1 className="text-4xl">O carrinho está vazio</h1>
          <Button asChild className="mt-8">
            <Link to="/shop">Explorar a loja</Link>
          </Button>
        </div>
      </StoreLayout>
    );

  return (
    <StoreLayout>
      <div className="mx-auto grid max-w-6xl gap-12 px-6 py-12 lg:grid-cols-[1fr_360px]">
        <form onSubmit={submit} noValidate className="space-y-8">
          <div>
            <h1 className="text-4xl md:text-5xl">Concluir encomenda</h1>
            <p className="mt-2 text-muted-foreground">
              {online
                ? "Depois dos dados de entrega, segue para a página segura da Stripe para pagar."
                : "Sem pagamento online nesta fase. Depois de enviar, confirmamos a disponibilidade e combinamos consigo o pagamento e a entrega."}
            </p>
            {payments.data?.test && (
              <p role="status" className="mt-3 border p-3 text-sm">
                Modo de teste: nenhum pagamento é cobrado e os cartões reais não funcionam.
              </p>
            )}
          </div>

          {formError && (
            <div
              role="alert"
              className="border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive"
            >
              {formError}
            </div>
          )}

          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="mb-2 font-display text-2xl">Entrega</legend>
            {countries.length > 1 && (
              <div className="sm:col-span-2">
                <Label htmlFor="c-country">País</Label>
                <select
                  id="c-country"
                  autoComplete="country"
                  value={country}
                  onChange={(e) => {
                    const next = countries.find((c) => c.code === e.target.value);
                    if (next) setCountry(next.code);
                    setErrors({});
                  }}
                  className="mt-1 h-10 w-full border bg-card px-3"
                >
                  {countries.map((c) => (
                    <option key={c.code} value={c.code}>
                      {countryName(c.code)}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {FIELDS.filter((f) => f.key !== "nif" || !abroad).map((f) => (
              <div key={f.key} className={"span" in f && f.span ? "sm:col-span-2" : ""}>
                <Label htmlFor={`c-${f.key}`}>{f.label}</Label>
                <Input
                  id={`c-${f.key}`}
                  type={"type" in f ? f.type : "text"}
                  autoComplete={f.auto}
                  inputMode={"inputMode" in f ? f.inputMode : undefined}
                  placeholder={
                    f.key === "postal_code"
                      ? countryOf(country).example
                      : f.key === "phone" && abroad
                        ? `${countryOf(country).dial} …`
                        : undefined
                  }
                  value={form[f.key] ?? ""}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                  aria-invalid={!!errors[f.key]}
                  aria-describedby={errors[f.key] ? `e-${f.key}` : undefined}
                  className="mt-1 aria-[invalid=true]:border-destructive"
                />
                {errors[f.key] && (
                  <p id={`e-${f.key}`} className="mt-1 text-sm text-destructive">
                    {errors[f.key]}
                  </p>
                )}
              </div>
            ))}
            {country === "US" && (
              <div>
                <Label htmlFor="c-state">Estado</Label>
                <select
                  id="c-state"
                  autoComplete="address-level1"
                  value={form["state"] ?? ""}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  aria-invalid={!!errors["state"]}
                  aria-describedby={errors["state"] ? "e-state" : undefined}
                  className="mt-1 h-10 w-full border bg-card px-3 aria-[invalid=true]:border-destructive"
                >
                  <option value="">Escolha</option>
                  {Object.entries(US_STATES).map(([code, name]) => (
                    <option key={code} value={code}>
                      {name}
                    </option>
                  ))}
                </select>
                {errors["state"] && (
                  <p id="e-state" className="mt-1 text-sm text-destructive">
                    {errors["state"]}
                  </p>
                )}
              </div>
            )}
            {outsideEu(country) && (
              <p role="note" className="border p-3 text-sm sm:col-span-2">
                A encomenda é enviada do estrangeiro. Os direitos de importação e a taxa da
                transportadora não estão incluídos no preço e são pagos por si à entrega.
              </p>
            )}
            <div className="sm:col-span-2">
              <Label htmlFor="c-notes">Notas para a entrega (opcional)</Label>
              <Textarea
                id="c-notes"
                maxLength={1000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1"
              />
            </div>
          </fieldset>

          <div>
            <label className="flex items-start gap-3 text-sm">
              <input
                id="c-acceptTerms"
                type="checkbox"
                className="mt-1 accent-[var(--brand-accent)]"
                checked={accept}
                onChange={(e) => setAccept(e.target.checked)}
                aria-invalid={!!errors["acceptTerms"]}
              />
              <span>
                Li e aceito os{" "}
                <Link
                  to="/terms-and-conditions"
                  target="_blank"
                  className="underline underline-offset-4"
                >
                  termos e condições
                </Link>{" "}
                e a{" "}
                <Link to="/privacy-policy" target="_blank" className="underline underline-offset-4">
                  política de privacidade
                </Link>
                .
              </span>
            </label>
            {errors["acceptTerms"] && (
              <p className="mt-1 text-sm text-destructive">{errors["acceptTerms"]}</p>
            )}
          </div>

          <Button
            type="submit"
            size="lg"
            className="w-full sm:w-auto"
            disabled={busy || payments.isLoading}
          >
            {busy
              ? "A confirmar o stock e a enviar…"
              : online
                ? "Continuar para o pagamento"
                : "Enviar encomenda"}
          </Button>
        </form>

        <aside className="h-fit border bg-card p-6 lg:sticky lg:top-24">
          <h2 className="font-display text-2xl">Resumo</h2>
          <ul className="mt-4 divide-y text-sm">
            {cart.items.map((i) => (
              <li key={i.key} className="flex justify-between gap-3 py-2">
                <span>
                  {i.qty} × {i.title}
                  {i.color && <span className="text-muted-foreground"> · {i.color}</span>}
                  {i.size && <span className="text-muted-foreground"> · {i.size}</span>}
                </span>
                <span className="num">{euro(i.price * i.qty)}</span>
              </li>
            ))}
          </ul>
          <p className="flex justify-between border-t py-2 text-sm">
            <span>Portes de envio</span>
            <span className="num">{euro(shippingCost)}</span>
          </p>
          <p className="mt-2 flex justify-between border-t pt-4">
            <span>Total estimado</span>
            <span className="num font-display text-2xl">{euro(cart.total + shippingCost)}</span>
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            {outsideEu(country)
              ? "Sem IVA. Os direitos de importação são pagos à entrega."
              : "IVA incluído."}{" "}
            O total final é calculado com os preços em vigor no momento da encomenda.
          </p>
        </aside>
      </div>
    </StoreLayout>
  );
}
