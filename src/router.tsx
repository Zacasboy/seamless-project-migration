import { QueryClient, dehydrate, hydrate, type DehydratedState } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    // O que o servidor já leu segue com a página; sem isto o navegador voltava a pedir tudo ao abrir.
    dehydrate: () => ({ queries: dehydrate(queryClient) as object }),
    hydrate: (d: { queries: object }) => hydrate(queryClient, d.queries as DehydratedState),
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    defaultPendingMs: 300,
    defaultPendingMinMs: 300,
  });

  return router;
};
