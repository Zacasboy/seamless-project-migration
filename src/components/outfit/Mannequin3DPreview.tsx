import { lazy, Suspense } from "react";
import { ClientOnly } from "@tanstack/react-router";

// Three.js / React Three Fiber só correm no navegador: o módulo é carregado à parte
// e nunca durante a renderização no servidor.
const MannequinViewer = lazy(() => import("@/components/outfit/MannequinViewer"));

const loading = <p className="text-sm text-muted-foreground">A carregar visualização…</p>;

export function Mannequin3DPreview() {
  return (
    <ClientOnly fallback={loading}>
      <Suspense fallback={loading}>
        <MannequinViewer />
      </Suspense>
    </ClientOnly>
  );
}
