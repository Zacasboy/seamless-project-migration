/* eslint-disable @typescript-eslint/no-explicit-any -- bi_settings e colunas novas de page_views fora dos tipos gerados */
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { BiChannel, BiCustomer, BiItem, BiProduct, BiView } from "@/lib/bi";

/** Dados da loja para o Business Intelligence (últimos 60 dias de tráfego). */
export function useBiData() {
  return useQuery({
    queryKey: ["admin", "bi"],
    queryFn: async () => {
      const since = new Date(Date.now() - 60 * 864e5).toISOString();
      const [products, items, views, customers, channels] = await Promise.all([
        supabase
          .from("products")
          .select("id,title,category,gender,price,cost,stock_status,published,is_demo"),
        (supabase.from("order_items") as any)
          .select("product_id,quantity,unit_price,orders(created_at,status)")
          .limit(20000),
        (supabase.from("page_views") as any)
          .select("product_id,created_at,event,channel,device,session_id")
          .gte("created_at", since)
          .limit(50000),
        (supabase.from("customers") as any).select(
          "segment,country,lifetime_value,marketing_consent,is_demo",
        ),
        (supabase.from("ad_channels") as any).select(
          "name,platform,spend,clicks,conversions,revenue,last_sync_status,is_demo",
        ),
      ]);
      if (products.error) throw new Error("Não foi possível ler os produtos.");
      return {
        products: (products.data ?? []) as BiProduct[],
        items: ((items.data ?? []) as any[]).map((r) => ({
          product_id: r.product_id,
          quantity: r.quantity,
          unit_price: r.unit_price,
          created_at: r.orders?.created_at ?? "",
          status: r.orders?.status ?? null,
        })) as BiItem[],
        views: (views.data ?? []) as BiView[],
        customers: (customers.data ?? []) as BiCustomer[],
        channels: (channels.data ?? []) as BiChannel[],
      };
    },
    staleTime: 60_000,
  });
}

export type BiSettings = {
  swotW?: Record<string, number>;
  swotOff?: Record<string, boolean>;
  pestel?: Record<string, { i?: number; p?: number }>;
  age?: Record<string, number>;
  pol?: Record<string, number>;
  bcgCut?: number;
};

const LSK = "pallessiani-bi";
const readLocal = (): BiSettings => {
  try {
    return JSON.parse(localStorage.getItem(LSK) ?? "{}") as BiSettings;
  } catch {
    return {};
  }
};

/** Ponderações: na tabela bi_settings se existir; senão neste navegador. */
export function useBiSettings() {
  const [s, setS] = useState<BiSettings>({});
  const [where, setWhere] = useState<"db" | "local" | "loading">("loading");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      const { data, error } = await (supabase.from("bi_settings" as any) as any)
        .select("value")
        .eq("key", "analysis")
        .maybeSingle();
      if (!live) return;
      if (error) {
        setS(readLocal());
        setWhere("local");
      } else {
        setS((data?.value as BiSettings) ?? readLocal());
        setWhere("db");
      }
    })();
    return () => {
      live = false;
    };
  }, []);
  const update = useCallback(
    (fn: (prev: BiSettings) => BiSettings) => {
      setS((prev) => {
        const next = fn(prev);
        try {
          localStorage.setItem(LSK, JSON.stringify(next));
        } catch {
          /* navegador sem armazenamento */
        }
        if (where === "db") {
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => {
            void (supabase.from("bi_settings" as any) as any).upsert({
              key: "analysis",
              value: next,
              updated_at: new Date().toISOString(),
            });
          }, 600);
        }
        return next;
      });
    },
    [where],
  );
  return { s, update, where };
}
