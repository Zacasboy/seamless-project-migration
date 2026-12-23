import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { HOME_COUNTRY, countryName, isCountry, type CountryCode } from "@/lib/countries";
import { SHIPPING_COST } from "@/lib/shipping";

export type DeliveryCountry = { code: CountryCode; cost: number };

const ONLY_HOME: DeliveryCountry[] = [{ code: HOME_COUNTRY, cost: SHIPPING_COST }];

/** Países abertos e os portes de cada um, Portugal primeiro. Sem resposta, só Portugal. */
export function useDeliveryCountries(): DeliveryCountry[] {
  const q = useQuery({
    queryKey: ["delivery-countries"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("shipping_countries")
        .select("code, cost")
        .eq("active", true);
      if (error) throw new Error(error.message);
      const open = data.flatMap((c) =>
        isCountry(c.code) && c.cost !== null ? [{ code: c.code, cost: Number(c.cost) }] : [],
      );
      return open.sort(
        (a, b) =>
          Number(b.code === HOME_COUNTRY) - Number(a.code === HOME_COUNTRY) ||
          countryName(a.code).localeCompare(countryName(b.code), "pt"),
      );
    },
  });
  return q.data?.length ? q.data : ONLY_HOME;
}
