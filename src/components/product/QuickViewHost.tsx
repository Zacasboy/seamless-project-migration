import { Suspense, lazy, useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { loadQuickViewShell } from "./quick-view-state";

const QuickView = lazy(() => loadQuickViewShell().then((m) => ({ default: m.QuickView })));

/** A vista rápida só é descarregada quando se abre o primeiro artigo (ou se passa o rato por ele). */
export function QuickViewHost() {
  const target = useRouterState({ select: (s) => s.location.state.quickView });
  // Uma vez aberta, fica montada: é ela que anima o fecho.
  const [wanted, setWanted] = useState(false);
  useEffect(() => {
    if (target) setWanted(true);
  }, [target]);
  if (!wanted) return null;
  return (
    <Suspense fallback={null}>
      <QuickView />
    </Suspense>
  );
}
