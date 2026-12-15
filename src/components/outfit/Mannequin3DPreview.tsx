import { Component, lazy, Suspense, useMemo, useState, type ReactNode } from "react";
import { ClientOnly } from "@tanstack/react-router";
import type { MannequinOutfit } from "@/lib/mannequin-outfit";
import { Button } from "@/components/ui/button";

// Three.js / React Three Fiber só correm no navegador: o módulo é carregado à parte
// e nunca durante a renderização no servidor.
const load = () => import("@/components/outfit/MannequinViewer");

const loading = <p className="text-sm text-muted-foreground">A carregar visualização…</p>;

/**
 * Falhas a descarregar o visualizador ou a criar o contexto WebGL ficam aqui,
 * em vez de subirem até à página e apagarem o rascunho do editor.
 */
class ViewerBoundary extends Component<
  { onRetry: () => void; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="space-y-2 border p-4 text-sm">
        <p>Não foi possível mostrar a vista 3D neste navegador (sem ligação ou sem WebGL).</p>
        <Button size="sm" variant="outline" onClick={this.props.onRetry}>
          Tentar de novo
        </Button>
      </div>
    );
  }
}

export function Mannequin3DPreview({
  outfit,
  compact,
}: {
  outfit?: MannequinOutfit | undefined;
  compact?: boolean | undefined;
}) {
  const [attempt, setAttempt] = useState(0);
  // Um import que falhou fica rejeitado em cache no lazy: cada tentativa cria um novo.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- attempt força um novo lazy
  const MannequinViewer = useMemo(() => lazy(load), [attempt]);
  return (
    <ClientOnly fallback={loading}>
      <ViewerBoundary key={attempt} onRetry={() => setAttempt((a) => a + 1)}>
        <Suspense fallback={loading}>
          <MannequinViewer outfit={outfit} compact={compact} />
        </Suspense>
      </ViewerBoundary>
    </ClientOnly>
  );
}
