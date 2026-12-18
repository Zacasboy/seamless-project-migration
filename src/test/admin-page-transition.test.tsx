import { act, render, screen } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  useRouterState,
} from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { PageTransition } from "@/components/admin/glass/Glass";

// Ao mudar de secção no painel, cada página deve montar uma vez só. Com a chave da
// animação ligada ao destino pendente (location), a página antiga voltava a montar
// antes de a nova aparecer: o painel parecia carregar duas vezes.
type Select = (s: { matches: { pathname: string }[]; location: { pathname: string } }) => string;

function setup(select: Select) {
  const mounts: string[] = [];
  const Page = ({ name }: { name: string }) => {
    mounts.push(name);
    return <p>{name}</p>;
  };
  const Layout = () => {
    const path = useRouterState({ select: (s) => select(s) });
    return (
      <PageTransition id={path}>
        <Outlet />
      </PageTransition>
    );
  };
  const root = createRootRoute({ component: Layout });
  const slow = () => new Promise((r) => setTimeout(r, 30));
  const a = createRoute({
    getParentRoute: () => root,
    path: "/a",
    loader: slow,
    component: () => <Page name="a" />,
  });
  const b = createRoute({
    getParentRoute: () => root,
    path: "/b",
    loader: slow,
    component: () => <Page name="b" />,
  });
  const router = createRouter({
    routeTree: root.addChildren([a, b]),
    history: createMemoryHistory({ initialEntries: ["/a"] }),
  });
  return { router, mounts };
}

async function go(router: ReturnType<typeof setup>["router"]) {
  render(<RouterProvider router={router} />);
  await screen.findByText("a");
  await act(async () => {
    await router.navigate({ to: "/b" } as never);
  });
  await screen.findByText("b");
  await act(() => new Promise((r) => setTimeout(r, 50)));
}

describe("Transição de página do painel", () => {
  it("monta cada página uma vez ao mudar de secção", async () => {
    const { router, mounts } = setup((s) => s.matches.at(-1)?.pathname ?? "");
    await go(router);
    const counts = mounts.reduce<Record<string, number>>(
      (m, n) => ({ ...m, [n]: (m[n] ?? 0) + 1 }),
      {},
    );
    expect(counts).toEqual({ a: 1, b: 1 });
  });
});
