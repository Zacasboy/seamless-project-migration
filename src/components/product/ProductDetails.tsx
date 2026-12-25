import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { euro } from "@/lib/cart";
import type { Product } from "@/lib/products.functions";
import { DELIVERY_MAX_DAYS } from "@/lib/shipping";
import { countryName } from "@/lib/countries";
import { useDeliveryCountries } from "@/lib/delivery-countries";
import { splitDescription } from "@/lib/variants";

function Row({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="group border-b" open={open}>
      <summary className="flex cursor-pointer list-none items-center justify-between py-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
        {title}
        <Plus
          aria-hidden
          className="size-4 transition-transform duration-200 group-open:rotate-45"
        />
      </summary>
      <div className="pb-5 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </details>
  );
}

function List({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-4 gap-y-2">
      {rows.map(([k, v], i) => (
        <div key={`${k}${i}`} className="contents">
          <dt>{k}</dt>
          <dd className="text-foreground">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Informação completa do artigo, só com o que está na ficha: secções sem dados não aparecem. */
export function ProductDetails({ product: p }: { product: Product }) {
  const countries = useDeliveryCountries();
  const { text, specs } = splitDescription(p.description);
  const about: [string, string][] = [
    ["Categoria", [p.category, p.garment_type].filter(Boolean).join(" · ")],
    ["Para", p.gender === "homem" ? "Homem" : p.gender === "mulher" ? "Mulher" : "Todos"],
    ...(p.sku ? [["Referência", p.sku] as [string, string]] : []),
  ];
  return (
    <div className="mt-10 border-t">
      {text && (
        <Row title="Descrição" open>
          <p className="whitespace-pre-line">{text}</p>
        </Row>
      )}
      <Row title="Materiais e características" open={!text}>
        <List rows={[...about, ...specs]} />
      </Row>
      <Row title="Entrega e devoluções">
        <List
          rows={[
            [
              "Entrega",
              `${countries.map((c) => countryName(c.code)).join(" e ")}, até ${DELIVERY_MAX_DAYS} dias após a encomenda`,
            ],
            [
              "Portes",
              countries.map((c) => `${euro(c.cost)} (${countryName(c.code)})`).join(" · ") +
                " por encomenda",
            ],
            ["Devolução", "14 dias após a receção"],
          ]}
        />
        <Link to="/terms-and-conditions" className="mt-3 inline-block underline underline-offset-4">
          Termos e condições
        </Link>
      </Row>
    </div>
  );
}
