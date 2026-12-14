/* eslint-disable @typescript-eslint/no-explicit-any -- bi_settings e colunas novas de page_views fora dos tipos gerados */
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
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
      // Leituras falhadas ficam listadas para o painel não as mostrar como zero.
      const failed = [
        items.error && "encomendas",
        views.error && "visitas",
        customers.error && "clientes",
        channels.error && "canais",
      ].filter((x): x is string => !!x);
      const truncated = (items.data ?? []).length >= 20000 || (views.data ?? []).length >= 50000;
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
        truncated,
        failed,
      };
    },
    staleTime: 60_000,
    retry: 1,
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

const MISSING_TABLE = /PGRST205|42P01|does not exist|schema cache/i;

/**
 * Ponderações: na tabela bi_settings se existir; senão neste navegador.
 * Edições feitas antes de a leitura terminar ganham à versão da base de dados.
 * Cada escrita lê a versão atual e junta só os campos alterados, para não apagar edições de outro separador.
 */
export function useBiSettings() {
  const [s, setS] = useState<BiSettings>({});
  const [where, setWhere] = useState<"db" | "local" | "loading" | "error">("loading");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirty = useRef<BiSettings>({});
  useEffect(() => {
    let live = true;
    (async () => {
      const { data, error } = await (supabase.from("bi_settings" as any) as any)
        .select("value")
        .eq("key", "analysis")
        .maybeSingle();
      if (!live) return;
      if (error) {
        setS((prev) => ({ ...readLocal(), ...prev }));
        setWhere(MISSING_TABLE.test(`${error.code} ${error.message}`) ? "local" : "error");
        return;
      }
      setS((prev) => ({ ...((data?.value as BiSettings) ?? readLocal()), ...prev }));
      setWhere("db");
    })();
    return () => {
      live = false;
    };
  }, []);
  const flush = useCallback(async () => {
    const patch = dirty.current;
    dirty.current = {};
    const cur = await (supabase.from("bi_settings" as any) as any)
      .select("value")
      .eq("key", "analysis")
      .maybeSingle();
    const merged = { ...((cur.data?.value as BiSettings) ?? {}), ...patch };
    const { error } = await (supabase.from("bi_settings" as any) as any).upsert({
      key: "analysis",
      value: merged,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      dirty.current = { ...patch, ...dirty.current };
      toast.error(
        "Não foi possível guardar as ponderações. Ficaram neste navegador; tenta de novo.",
      );
    }
  }, []);
  // Uma escrita que falta fazer quando a leitura inicial termina.
  useEffect(() => {
    if (where === "db" && Object.keys(dirty.current).length) void flush();
  }, [where, flush]);
  const update = useCallback(
    (fn: (prev: BiSettings) => BiSettings) => {
      setS((prev) => {
        const next = fn(prev);
        for (const k of Object.keys(next) as (keyof BiSettings)[])
          if (next[k] !== prev[k]) (dirty.current as any)[k] = next[k];
        try {
          localStorage.setItem(LSK, JSON.stringify(next));
        } catch {
          /* navegador sem armazenamento */
        }
        if (where === "db") {
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => void flush(), 600);
        }
        return next;
      });
    },
    [where, flush],
  );
  return { s, update, where };
}
