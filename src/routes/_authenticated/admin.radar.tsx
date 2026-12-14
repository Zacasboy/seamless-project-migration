import { createFileRoute, redirect } from "@tanstack/react-router";

// O Radar de oportunidades passou a fazer parte do Business Intelligence.
export const Route = createFileRoute("/_authenticated/admin/radar")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/bi", hash: "oportunidades", replace: true });
  },
});
